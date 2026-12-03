// Danh mục mẫu thiệp + giá cho XuXi — vào prompt (catalogText) và cho tool tra giá
// (get_template_price, list_templates). Ba tầng, tầng sau chỉ chạy khi tầng trước hỏng:
//   1. bộ nhớ instance (CATALOG_TTL_MS) — khỏi đi mạng giữa các câu hỏi liền nhau
//   2. Worker templates-cache            — nguồn chính, cache ở CDN
//   3. truy vấn thẳng DB                 — đường lui khi Worker chết

import type { createDbClient } from '../_shared/db-client.ts'
import type { Logger } from '../_shared/axiom.ts'
import { errMsg, withTimeout } from '../_shared/ai-provider.ts'
import { PLAN_IDS, PLANS, planOriginalPrice, planPrice } from '../_shared/plans.ts'

// Tầng 1 vẫn giữ dù đã có CDN: chặn một lượt đi mạng cho MỖI tin nhắn; bấy nhiêu phút cũng là
// mức lệch tối đa sau khi admin purge CDN.
const CATALOG_TTL_MS = 5 * 60 * 1000
const CATALOG_TIMEOUT_MS = 4000 // Worker treo thì bỏ, đừng bắt khách chờ theo

// Danh mục mẫu lấy qua Cloudflare Worker `templates-cache` — CÙNG nguồn trang
// chủ dùng để vẽ thẻ mẫu, nên chatbot không bao giờ báo một giá khác với giá
// khách đang nhìn thấy. Worker cache 7 NGÀY và chỉ mới lại khi có người bấm
// purge ở admin → sửa giá trong Supabase mà quên purge thì cả trang chủ lẫn
// chatbot đều còn giá cũ.
//
// KHÔNG có giá trị mặc định: cùng mã này chạy trên CẢ HAI project, mà worker
// cache chỉ có ở production (CONFIG.cloudflare = null ở staging). Viết cứng URL
// worker vào đây là chatbot staging đi đọc bảng giá production. Thiếu biến thì
// bỏ qua worker, đọc thẳng DB của CHÍNH project — chậm hơn, nhưng đúng giá.
const TEMPLATES_CACHE_URL = Deno.env.get('TEMPLATES_CACHE_URL') ?? ''

export interface CatalogItem {
  name: string
  // Tên thư mục mẫu (weddings.theme) — để đổi mẫu của một thiệp ra tên hiển thị.
  theme: string
  price: number | null
  originalPrice: number | null
  description: string
}

export interface Catalog {
  text: string
  items: CatalogItem[]
}

let _catalog: Catalog & { at: number } = { at: 0, text: '', items: [] }

// Giá của một mẫu theo từng gói. `price` là giá mẫu chưa cộng phần của gói — báo theo
// từng gói, không thì XuXi nói một giá mà màn thanh toán đòi giá khác.
export function priceText(it: CatalogItem): string {
  const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`
  const base = Number(it.price)
  if (!it.price || !Number.isFinite(base)) return 'liên hệ'
  const price = PLAN_IDS.map((id) => `${PLANS[id].label} ${vnd(planPrice(base, id))}`).join(', ')
  const original = it.originalPrice && it.originalPrice > base
    ? ` (giá gốc ${PLAN_IDS.map((id) => vnd(planOriginalPrice(Number(it.originalPrice), id))).join(' / ')})`
    : ''
  return price + original
}

// Đa số mẫu cùng một bảng giá → ghi bảng đó MỘT lần, mẫu nào khác giá mới mang giá riêng
// ngay trên dòng của nó (ghi lặp từng dòng là ~1/2 khối này, vào mọi prompt qa/collect/edit).
// Bảng giá chung = bảng giá nhiều mẫu dùng nhất.
export function commonPrice(items: CatalogItem[]): string {
  const freq = new Map<string, number>()
  for (const p of items.map(priceText)) freq.set(p, (freq.get(p) ?? 0) + 1)
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'liên hệ'
}

function catalogText(items: CatalogItem[]): string {
  if (!items.length) return ''
  const prices = items.map(priceText)
  const common = commonPrice(items)
  const lines = items.map((it, i) => {
    const own = prices[i] === common ? '' : ` [GIÁ RIÊNG: ${prices[i]}]`
    const desc = it.description ? ` — ${it.description.slice(0, 120)}` : ''
    return `- ${it.name}${own}${desc}`
  })
  return `# Các mẫu thiệp đang bán và giá (cập nhật từ hệ thống)
Giá CHUNG cho mọi mẫu, trừ mẫu có ghi [GIÁ RIÊNG]: ${common}.
${lines.join('\n')}`
}

// Worker trả sẵn mảng đã ghép giá — cùng payload trang chủ dùng để vẽ thẻ mẫu.
async function catalogFromCdn(): Promise<CatalogItem[]> {
  const t = withTimeout(CATALOG_TIMEOUT_MS)
  try {
    const res = await fetch(TEMPLATES_CACHE_URL, { signal: t.signal })
    if (!res.ok) throw new Error(`templates-cache ${res.status}`)
    const data = await res.json()
    if (!Array.isArray(data)) throw new Error('templates-cache shape')
    return data.map((t: any) => ({
      name: String(t?.name ?? t?.theme ?? ''),
      theme: String(t?.theme ?? ''),
      price: t?.price ?? null,
      originalPrice: t?.originalPrice ?? null,
      description: String(t?.description ?? ''),
    })).filter((it) => it.name)
  } finally {
    t.clear()
  }
}

async function catalogFromDb(admin: ReturnType<typeof createDbClient>): Promise<CatalogItem[]> {
  const [tRes, pRes] = await Promise.all([
    admin.from('templates').select('template_name, display_name, description')
      .eq('is_active', true).order('sort_order', { ascending: true }),
    admin.from('template_pricing').select('template_name, price, original_price')
      .eq('is_active', true),
  ])
  // Ném ra để buildCatalog rơi vào nhánh catch (có log) và GIỮ bản danh mục cũ.
  // Bỏ qua lỗi ở đây thì danh mục vẫn dựng được nhưng mọi mẫu mất giá, và
  // chatbot đi báo giá theo bản thiếu đó.
  if (tRes.error || pRes.error) {
    throw new Error(`catalog: ${(tRes.error ?? pRes.error)?.message}`)
  }

  const priceOf = Object.fromEntries(
    (pRes.data ?? []).map((p: any) => [p.template_name, p]),
  )
  return (tRes.data ?? []).map((t: any) => ({
    name: String(t.display_name || t.template_name),
    theme: String(t.template_name ?? ''),
    price: priceOf[t.template_name]?.price ?? null,
    originalPrice: priceOf[t.template_name]?.original_price ?? null,
    description: String(t.description ?? ''),
  }))
}

// Không ném lỗi: hỏng cả hai nguồn thì trả bản cũ trong bộ nhớ (có thể rỗng).
export async function buildCatalog(
  admin: ReturnType<typeof createDbClient>,
  log: Logger,
): Promise<Catalog> {
  if (_catalog.text && Date.now() - _catalog.at < CATALOG_TTL_MS) return _catalog

  let items: CatalogItem[] = []
  try {
    if (!TEMPLATES_CACHE_URL) throw new Error('TEMPLATES_CACHE_URL chua khai')
    items = await catalogFromCdn()
  } catch (e) {
    log.warn('chat.catalog_cdn_failed', { error: errMsg(e) })
    try {
      items = await catalogFromDb(admin)
    } catch (e2) {
      log.warn('chat.catalog_db_failed', { error: errMsg(e2) })
    }
  }

  const text = catalogText(items)
  // Rỗng thì GIỮ bản cũ: thà báo giá của mấy phút trước còn hơn bỏ trắng phần
  // giá và để model tự bịa.
  if (text) _catalog = { at: Date.now(), text, items }
  return _catalog
}
