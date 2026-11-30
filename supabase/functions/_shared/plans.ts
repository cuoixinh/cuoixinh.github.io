// Gói thời hạn của thiệp — nguồn sự thật DUY NHẤT về số tháng, số bên, phần cộng giá và
// luật nâng gói. Giá mẫu là template_pricing.price (= giá gói rẻ nhất), giá từng gói = giá
// mẫu + `add`; payment-handler báo giá + tạo đơn, payos-webhook áp hạn, wedding-admin khoá
// thiệp đều hỏi qua đây. Client không giữ bản sao: màn thanh toán xin báo giá qua /quote.

export type PlanId = 'basic' | '6m' | 'lifetime'

// Gói trả phí, khai theo thứ tự rẻ → đắt. `add`/`addOriginal` cộng vào price/original_price
// của mẫu; `sides` = số bên mở (1 = chỉ bên khách chọn lúc mua, lưu ở weddings.plan_side).
export const PLANS: Record<PlanId, {
  months: number | null; add: number; addOriginal: number; sides: 1 | 2; rank: number; label: string
}> = {
  basic: { months: 6, add: 0, addOriginal: 0, sides: 1, rank: 0, label: 'Cơ bản' },
  '6m': { months: 6, add: 30000, addOriginal: 40000, sides: 2, rank: 1, label: 'Premium' },
  lifetime: { months: null, add: 60000, addOriginal: 90000, sides: 2, rank: 2, label: 'Vĩnh viễn' },
}

export const PLAN_IDS = Object.keys(PLANS) as PlanId[]

// Gói Free: thiệp chưa thanh toán mà khách đã CHỌN Free ở bước thanh toán
// (weddings.free_side = bên được mở). Khác dùng thử (chưa thanh toán, chưa chọn gói —
// đủ tính năng trong 3 ngày). Giới hạn chỉ áp ở đường CÔNG KHAI (?slug=), ở bộ đếm lượt
// xem và ở guest-handler — trình chỉnh sửa (?id=) luôn nhận đủ dữ liệu, cắt ở đó là lần
// lưu sau ghi đè mất dữ liệu thật.
export const FREE_PLAN = {
  days: 90, // hạn tính từ lúc chọn gói Free; bản sao ở CONFIG.freePlanDays
  views: 120, // trần lượt xem của MỌI thiệp chưa thanh toán (xem countsViews); bản sao ở CONFIG.freePlanViews
  guests: 20, // chỉ ở bên đã chọn (free_side)
}

/**
 * Thiệp bị đếm lượt xem + khoá ở trần FREE_PLAN.views (VIEW_LIMIT): MỌI thiệp chưa thanh
 * toán — dùng thử lẫn gói Free, chung MỘT bộ đếm tính từ lần xuất bản đầu. Chỉ đếm gói Free
 * là dùng thử xem vô hạn rồi chọn Free lại được trọn trần mới.
 */
export const countsViews = (row: { payment_status?: string | null }) => row.payment_status !== 'completed'

type FreeRow = { payment_status?: string | null; free_side?: string | null }

const isSide = (v: unknown): v is 'groom' | 'bride' => v === 'groom' || v === 'bride'

export const isFreePlan = (row: FreeRow) => row.payment_status !== 'completed' && isSide(row.free_side)

/** Bên được mở của thiệp gói Miễn phí; null = cả hai (đã thanh toán hoặc đang dùng thử). */
export function freeSide(row: FreeRow): 'groom' | 'bride' | null {
  return isFreePlan(row) ? (row.free_side as 'groom' | 'bride') : null
}

type SideRow = FreeRow & { plan?: string | null; plan_side?: string | null }

/**
 * Bên DUY NHẤT được mở: gói Free (free_side) hoặc gói trả phí 1 bên (plan_side); null = cả
 * hai. Mọi luật "chỉ một bên" (cắt dữ liệu ?slug=, trần khách, mua thêm) đi qua đây.
 */
export function openSide(row: SideRow): 'groom' | 'bride' | null {
  if (row.payment_status !== 'completed') return freeSide(row)
  return isPlanId(row.plan) && PLANS[row.plan].sides === 1 && isSide(row.plan_side) ? row.plan_side : null
}

/** Gói chỉ mở một bên (Free hoặc Cơ bản): không có chia sẻ quyền quản lý. */
export const isOneSide = (row: SideRow) => openSide(row) != null

// Gói thêm khách mời (bảng guest_addons): mỗi gói +`guests` chỗ cho MỘT bên, giá cố định,
// không áp mã giảm giá. Bán ở trang Khách mời, ở màn thanh toán (kèm đơn gói) và Thanh toán hộ.
export const GUEST_ADDON = { guests: 50, price: 20000, maxPacks: 10 }

/** Bên được cộng chỗ đã mua: gói 1 bên / Free → bên đã mở; đã thanh toán 2 bên → cả hai; dùng thử → không. */
export function addonSides(row: SideRow): ('groom' | 'bride')[] {
  const open = openSide(row)
  if (open) return [open]
  return row.payment_status === 'completed' ? ['groom', 'bride'] : []
}

type AddonRow = SideRow & { plan_expires_at?: string | null; expires_at?: string | null; is_active?: boolean | null }

/**
 * Bên MUA thêm được lúc này: như addonSides nhưng thiệp đã xoá / hết hạn gói / hết hạn Free
 * thì không bán (thiệp đang khoá, trả tiền xong cũng không mời được). Chỗ đã mua vẫn giữ.
 */
export function addonBuyableSides(row: AddonRow, now = Date.now()): ('groom' | 'bride')[] {
  if (row.is_active === false || isPlanExpired(row, now)) return []
  if (row.payment_status !== 'completed' && row.expires_at && new Date(row.expires_at).getTime() < now) return []
  return addonSides(row)
}

// Phần CHỈ link của một bên mới thấy: tiệc của bên đó, lễ vu quy (nhà gái), mốc lịch trình.
const SIDE_ONLY = ['party_date', 'party_time', 'party_lunar', 'party_location', 'party_map_embed_url', 'party_use_embed']
const VU_QUY = ['vu_quy_date', 'vu_quy_time', 'vu_quy_lunar', 'vu_quy_location', 'vu_quy_map_embed_url', 'vu_quy_use_embed']
const TIMELINE_OF = { groom: ['party'], bride: ['bride-party', 'vu-quy'] }

/**
 * Cắt dữ liệu thiệp Free trước khi trả cho trang công khai: GỠ hẳn mọi phần chỉ link bên
 * bị khoá mới thấy (ngân hàng, tiệc, vu quy, mốc lịch trình). Trang chỉ chuyển hướng về bên
 * được mở bằng JS — chặn lệnh đó hay gọi thẳng API thì chỉ còn dữ liệu đã gỡ.
 */
export function applyFreeLimits(data: Record<string, unknown>, open: 'groom' | 'bride') {
  const closed = open === 'groom' ? 'bride' : 'groom'
  for (const k of ['bank_name', 'bank_number', 'bank_owner', 'qr_url', ...SIDE_ONLY]) data[`${closed}_${k}`] = null
  if (closed === 'bride') {
    for (const k of VU_QUY) data[k] = null
    data.vu_quy_enabled = false
  }
  let tl = data.timeline
  if (typeof tl === 'string') {
    try { tl = JSON.parse(tl) } catch { tl = null }
  }
  if (Array.isArray(tl)) {
    const drop = TIMELINE_OF[closed]
    data.timeline = tl.filter((i) => !drop.includes((i as { type?: string } | null)?.type ?? ''))
  }
}

export function isPlanId(v: unknown): v is PlanId {
  return typeof v === 'string' && v in PLANS
}

export function planPrice(base: number, plan: PlanId): number {
  return base + PLANS[plan].add
}

/** Giá gạch ngang của gói (từ template_pricing.original_price) — phần cộng riêng `addOriginal`. */
export function planOriginalPrice(original: number, plan: PlanId): number {
  return original + PLANS[plan].addOriginal
}

// Giá "từ" của một mẫu = giá gói rẻ nhất — số hiện ở danh mục mẫu (thẻ, XuXi). Hiện
// thẳng `base` (giá gốc, chưa nhân hệ số) là khách thấy một giá mà QR đòi giá khác.
export function startingPrice(base: number | null | undefined): number | null {
  if (base == null || !Number.isFinite(Number(base))) return null
  return Math.min(...PLAN_IDS.map((id) => planPrice(Number(base), id)))
}

type PlanRow = { payment_status?: string | null; plan?: string | null; plan_expires_at?: string | null }

/** Gói đang giữ. Chưa thanh toán → null; đã thanh toán mà chưa có cột plan → vĩnh viễn. */
export function currentPlan(row: PlanRow): PlanId | null {
  if (row.payment_status !== 'completed') return null
  return isPlanId(row.plan) ? row.plan : 'lifetime'
}

export function isPlanExpired(row: PlanRow, now = Date.now()): boolean {
  return row.payment_status === 'completed' &&
    !!row.plan_expires_at &&
    new Date(row.plan_expires_at).getTime() < now
}

function addMonths(d: Date, n: number): Date {
  const r = new Date(d)
  r.setUTCMonth(r.getUTCMonth() + n)
  return r
}

/**
 * Hạn mới sau khi trả xong đơn gói `to`. Mua mới: tính từ bây giờ. Nâng từ gói có
 * hạn: tính từ ngày BẮT ĐẦU gói cũ (hạn cũ + phần tháng chênh), vì khách chỉ trả
 * phần chênh giá chứ không mua lại từ đầu.
 */
export function planExpiry(from: PlanId | null, curExpires: string | null | undefined, to: PlanId, now = new Date()): string | null {
  const months = PLANS[to].months
  if (months == null) return null
  const fromMonths = from ? PLANS[from].months : null
  if (fromMonths != null && curExpires) {
    return addMonths(new Date(curExpires), months - fromMonths).toISOString()
  }
  return addMonths(now, months).toISOString()
}

export type PlanQuote = {
  id: PlanId
  label: string
  months: number | null
  sides: 1 | 2
  price: number
  original_price: number | null
  /** Số phải trả cho lượt này: giá gói khi mua mới, phần chênh khi nâng gói. */
  amount: number
  /** Thiệp mở tới khi nào nếu trả gói này bây giờ (null = vĩnh viễn) — màn thanh toán hiện ra. */
  expires_at: string | null
  available: boolean
  reason?: 'current' | 'lower' | 'too_late'
}

/**
 * Báo giá các gói đang bán cho một thiệp. `from` = gói đang giữ (null = mua mới). Chỉ được
 * NÂNG lên gói cao hơn; nâng lên gói có hạn mà hạn mới vẫn ở quá khứ thì chặn
 * (trả tiền xong thiệp vẫn khoá) — khi đó chỉ còn gói vĩnh viễn.
 */
export function quotePlans(
  base: number,
  original: number | null,
  from: PlanId | null,
  curExpires: string | null | undefined,
  now = new Date(),
): PlanQuote[] {
  return PLAN_IDS.map((id) => {
    const p = PLANS[id]
    const price = planPrice(base, id)
    const original_price = original && original > base ? planOriginalPrice(original, id) : null
    const q: PlanQuote = {
      id, label: p.label, months: p.months, sides: p.sides, price, original_price, amount: price,
      expires_at: planExpiry(null, null, id, now), available: true,
    }
    if (!from) return q
    q.original_price = null
    q.amount = price - planPrice(base, from)
    if (id === from) return { ...q, expires_at: curExpires ?? null, available: false, reason: 'current' }
    q.expires_at = planExpiry(from, curExpires, id, now)
    if (p.rank < PLANS[from].rank) return { ...q, available: false, reason: 'lower' }
    if (q.expires_at && new Date(q.expires_at).getTime() <= now.getTime()) return { ...q, available: false, reason: 'too_late' }
    return q
  })
}
