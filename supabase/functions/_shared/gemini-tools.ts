// Vòng lặp function calling của Gemini (stream): gọi model kèm danh sách tool → model đòi
// tool → server chạy → gửi kết quả lại → … tới khi model trả lời chữ hoặc gọi một tool KẾT
// THÚC (exec trả `stop`). Chỉ có kỹ thuật ở đây; tool + luật nằm ở function dùng nó (ai-chat).
// Chữ model nói ra ở MỌI vòng đều đẩy qua onText — nơi gọi phải tự thay bằng bản sạch cuối cùng.

import type { Logger } from './axiom.ts'
import {
  GEMINI_BASE,
  GEMINI_MODEL,
  ProviderError,
  errFields,
  geminiGenConfig,
  isQuotaError,
  markKeyExhausted,
  orderKeysByQuota,
  readErrorDetail,
  readUsage,
  withTimeout,
  type GeminiPart,
  type GeminiUsage,
} from './ai-provider.ts'

export interface ToolDecl {
  name: string
  description: string
  parameters?: Record<string, unknown>
}

export interface ToolCall {
  name: string
  args: Record<string, unknown>
}

// Kết quả một tool: `response` gửi lại cho model; `stop` = kết thúc vòng lặp ngay (tool trả
// lời cuối / chuyển node), khi đó không gọi model thêm lần nào nữa.
export interface ToolResult {
  response: Record<string, unknown>
  stop?: boolean
}

export interface ToolLoopOpts {
  parts: GeminiPart[]
  tools: ToolDecl[]
  // AUTO = model tự chọn trả lời chữ hay gọi tool; ANY = lượt nào cũng PHẢI gọi tool (vòng
  // lặp chỉ dừng nhờ tool `stop`).
  mode: 'AUTO' | 'ANY'
  genCfg: Record<string, unknown>
  keys: string[]
  log: Logger
  tag: string
  maxRounds: number
  // Mốc epoch ms phải xong trước đó (giới hạn thời gian của cả request Edge Function).
  deadline: number
  roundTimeoutMs: number
  onText?: (delta: string) => void
  exec: (call: ToolCall, round: number) => Promise<ToolResult>
}

export interface ToolLoopOut {
  // Chữ model nói ở VÒNG CUỐI (vòng không gọi tool). Rỗng khi dừng bằng tool `stop`.
  text: string
  stoppedBy: ToolCall | null
  rounds: number
  calls: string[]
  usage: GeminiUsage
  finishReason: string
  // Hỏng hẳn: mọi key lỗi, quá trần vòng, hết giờ — nơi gọi lùi về đường cũ.
  failed: boolean
}

// Trần số lần gọi tool trong MỘT lượt model — chặn model đòi hàng chục tool một lúc.
const MAX_CALLS_PER_ROUND = 5

type Content = { role: 'user' | 'model'; parts: Record<string, unknown>[] }

interface RoundOut {
  text: string
  textSig: string
  calls: Record<string, unknown>[]
  finishReason: string
  sent: boolean
}

// Một lượt gọi model (stream) bằng một key, ghi dần vào `out`. Ném lỗi khi HTTP/stream hỏng —
// `out.sent` cho biết lúc đó đã đẩy chữ ra client chưa.
async function streamRound(
  contents: Content[],
  o: ToolLoopOpts,
  key: string,
  usage: GeminiUsage,
  out: RoundOut,
): Promise<void> {
  const ms = Math.max(1000, Math.min(o.roundTimeoutMs, o.deadline - Date.now()))
  const t = withTimeout(ms)
  try {
    const res = await fetch(`${GEMINI_BASE}/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: t.signal,
      body: JSON.stringify({
        contents,
        tools: [{ functionDeclarations: o.tools }],
        toolConfig: { functionCallingConfig: { mode: o.mode } },
        generationConfig: geminiGenConfig(o.genCfg),
      }),
    })
    if (!res.ok) throw new ProviderError('gemini', res.status, await readErrorDetail(res))
    if (!res.body) throw new ProviderError('gemini', res.status, 'stream không có body')

    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let sse = ''
    const take = (line: string) => {
      if (!line.startsWith('data:')) return
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') return
      let j: any
      try {
        j = JSON.parse(payload)
      } catch {
        return
      }
      // usageMetadata của stream là số LUỸ KẾ của lượt → giữ bản mới nhất.
      if (j?.usageMetadata) Object.assign(usage, readUsage(j.usageMetadata))
      const cand = j?.candidates?.[0]
      if (cand?.finishReason) out.finishReason = String(cand.finishReason)
      for (const p of cand?.content?.parts ?? []) {
        if (p?.functionCall) {
          // Giữ NGUYÊN part (kèm thoughtSignature nếu có) — gửi lại đúng như nhận.
          out.calls.push(p)
          continue
        }
        if (p?.thoughtSignature && !out.textSig) out.textSig = String(p.thoughtSignature)
        if (p?.thought || typeof p?.text !== 'string' || !p.text) continue
        out.text += p.text
        out.sent = true
        o.onText?.(p.text)
      }
    }
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      sse += dec.decode(value, { stream: true })
      let nl: number
      while ((nl = sse.indexOf('\n')) !== -1) {
        const line = sse.slice(0, nl).trim()
        sse = sse.slice(nl + 1)
        take(line)
      }
    }
    sse += dec.decode()
    if (sse.trim()) take(sse.trim())
  } finally {
    t.clear()
  }
}

function addUsage(a: GeminiUsage, b: GeminiUsage): GeminiUsage {
  const n = (x?: number, y?: number) => (x ?? 0) + (y ?? 0)
  return { prompt: n(a.prompt, b.prompt), cached: n(a.cached, b.cached), output: n(a.output, b.output), thoughts: n(a.thoughts, b.thoughts) }
}

export async function runToolLoop(o: ToolLoopOpts): Promise<ToolLoopOut> {
  const contents: Content[] = [{ role: 'user', parts: o.parts as Record<string, unknown>[] }]
  const out: ToolLoopOut = { text: '', stoppedBy: null, rounds: 0, calls: [], usage: {}, finishReason: '', failed: false }
  const known = new Set(o.tools.map((t) => t.name))
  const seen = new Map<string, number>()

  for (let round = 0; round < o.maxRounds; round++) {
    if (Date.now() >= o.deadline) {
      o.log.error(`${o.tag}.tool_deadline`, { rounds: round, calls: out.calls })
      out.failed = true
      return out
    }
    out.rounds = round + 1

    // Xoay key như streamStage: hỏng thì sang key kế, đã đẩy chữ thì thôi (tránh nói hai lần).
    const { order, cooling } = orderKeysByQuota(o.keys)
    let r: RoundOut | null = null
    for (let n = 0; n < order.length && !r; n++) {
      const idx = order[n]
      const usage: GeminiUsage = {}
      const cur: RoundOut = { text: '', textSig: '', calls: [], finishReason: '', sent: false }
      try {
        await streamRound(contents, o, o.keys[idx], usage, cur)
        r = cur
      } catch (e) {
        const quota = isQuotaError(e)
        if (quota) markKeyExhausted(o.keys[idx])
        o.log.warn(`${o.tag}.tool_round_failed`, {
          round, key_index: idx, keys_total: o.keys.length, keys_cooling: cooling,
          quota_cooldown: quota || undefined, chars_so_far: cur.text.length, ...errFields(e),
        })
        if (cur.sent) break
      } finally {
        out.usage = addUsage(out.usage, usage)
      }
    }
    if (!r) {
      o.log.error(`${o.tag}.tool_round_exhausted`, { round, keys_total: o.keys.length, calls: out.calls })
      out.failed = true
      return out
    }
    out.finishReason = r.finishReason

    if (!r.calls.length) {
      if (!r.text.trim()) {
        o.log.warn(`${o.tag}.tool_empty`, { round, finish_reason: r.finishReason || undefined })
        out.failed = true
        return out
      }
      out.text = r.text
      return out
    }

    const modelParts: Record<string, unknown>[] = []
    if (r.text) modelParts.push(r.textSig ? { text: r.text, thoughtSignature: r.textSig } : { text: r.text })
    const calls = r.calls.slice(0, MAX_CALLS_PER_ROUND)
    modelParts.push(...calls)
    contents.push({ role: 'model', parts: modelParts })

    const replies: Record<string, unknown>[] = []
    for (const part of calls) {
      const fc = (part as { functionCall: { name?: string; args?: Record<string, unknown> } }).functionCall
      const call: ToolCall = { name: String(fc?.name ?? ''), args: fc?.args && typeof fc.args === 'object' ? fc.args : {} }
      out.calls.push(call.name)
      let res: ToolResult
      if (!known.has(call.name)) {
        o.log.warn(`${o.tag}.tool_unknown`, { round, tool: call.name })
        res = { response: { ok: false, error: `Không có tool "${call.name}".` } }
      } else {
        // Cùng tool + cùng tham số lần thứ hai: trả lời ngay, không chạy lại (model kẹt vòng).
        const sig = call.name + JSON.stringify(call.args)
        const times = (seen.get(sig) ?? 0) + 1
        seen.set(sig, times)
        res = times > 1
          ? { response: { ok: false, error: 'Đã gọi tool này với đúng tham số này rồi — dùng kết quả trước.' } }
          : await o.exec(call, round)
      }
      if (res.stop) {
        out.stoppedBy = call
        return out
      }
      replies.push({ functionResponse: { name: call.name, response: res.response } })
    }
    contents.push({ role: 'user', parts: replies })
  }

  o.log.error(`${o.tag}.tool_loop_capped`, { rounds: o.maxRounds, calls: out.calls })
  out.failed = true
  return out
}
