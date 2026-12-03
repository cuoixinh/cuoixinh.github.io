// Trạng thái của thiệp (hết dùng thử, hết hạn gói, hết lượt xem, lý do khoá, trần khách mời) — nơi DUY NHẤT
// suy ra từ hàng `weddings` + số lượt xem. Dùng ở đường ?slug= / resource=view /
// my-weddings của wedding-admin, danh sách lời chúc của guest-handler và tool trạng thái của
// XuXi (docs/PLAN-xuxi-agent.md §5.3) — để thẻ ở trang Quản lý, màn khoá và XuXi nói cùng một điều.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import type { Logger } from './axiom.ts'
import type { ExtraGuests } from './guest-addons.ts'
import { addonSides, countsViews, currentPlan, FREE_PLAN, freeSide, isPlanExpired, openSide } from './plans.ts'

type StatusRow = {
  payment_status?: string | null
  expires_at?: string | null
  plan?: string | null
  plan_expires_at?: string | null
  free_side?: string | null
}

/** Chưa thanh toán (dùng thử hoặc gói Free) và đã quá `expires_at`. */
export function isTrialOver(row: StatusRow, now = Date.now()): boolean {
  return row.payment_status !== 'completed' && !!row.expires_at && new Date(row.expires_at).getTime() < now
}

/** Thiệp chưa thanh toán đã chạm trần lượt xem. `viewCount` null/undefined = chưa có hàng = 0. */
export function isViewLocked(row: StatusRow, viewCount: number | null | undefined): boolean {
  return countsViews(row) && (viewCount ?? 0) >= FREE_PLAN.views
}

export type LockReason = 'TRIAL_EXPIRED' | 'PLAN_EXPIRED' | 'VIEW_LIMIT'

/**
 * Vì sao khách mời mở link bị khoá (bỏ qua chuyện đã xuất bản chưa — nơi gọi tự xét). Mã
 * trùng `code` của màn khoá ở GET ?slug=; hết hạn đứng trước hết lượt xem.
 */
export function lockReason(row: StatusRow, viewCount: number | null | undefined, now = Date.now()): LockReason | null {
  if (isTrialOver(row, now)) return 'TRIAL_EXPIRED'
  if (isPlanExpired(row, now)) return 'PLAN_EXPIRED'
  if (isViewLocked(row, viewCount)) return 'VIEW_LIMIT'
  return null
}

/**
 * Thiệp của một chủ (mới nhất trước) kèm gói đang giữ + lượt xem — dữ liệu thẻ ở trang Quản lý.
 * Truy vấn thiệp hỏng → `null` (đã log). Chỉ phần lượt xem hỏng thì danh sách vẫn trả,
 * `view_count` null và `viewsFailed` = true — nơi cần con số đó (tool XuXi) phải tự dừng.
 */
export async function listOwnerWeddings(
  supabase: SupabaseClient,
  userId: string,
  log: Logger,
): Promise<{ rows: Record<string, unknown>[]; viewsFailed: boolean } | null> {
  // cover_image_url + gallery_images chỉ là TÊN FILE (vài chục byte/hàng) — trang "Quản lý
  // thiệp cưới" dựng thumbnail bằng ảnh thật của khách.
  const { data, error } = await supabase
    .from('weddings')
    .select('id, slug, groom_name, bride_name, theme, is_published, created_at, expires_at, payment_status, plan, plan_side, plan_expires_at, cover_image_url, gallery_images, free_side')
    .eq('user_id', userId)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) {
    log.error('wedding.my_list_failed', { user_id: userId, code: error.code, message: error.message })
    return null
  }

  // Gói của chính chủ thiệp là TRẠNG THÁI để vẽ nhãn hạn; payment_status chỉ lấy để suy ra
  // gói (thiệp mua trước khi có gói = vĩnh viễn) rồi bỏ.
  const rows = (data ?? []).map(({ payment_status, plan, plan_side, plan_expires_at, free_side, ...w }: Record<string, unknown>) => {
    const row = { payment_status: payment_status as string, plan: plan as string, plan_side: plan_side as string, free_side: free_side as string }
    const cur = currentPlan(row)
    return { ...w, plan: cur, plan_expires_at: cur ? plan_expires_at : null, free_side: freeSide(row), open_side: openSide(row) } as Record<string, unknown>
  })

  // Lượt xem chỉ thiệp chưa thanh toán có (view_limit = trần, countsViews); thiệp đã thanh
  // toán không đọc bảng này.
  const capped = new Set((data ?? []).filter((w) => countsViews(w)).map((w) => w.id as string))
  let views = new Map<string, number>()
  let viewsFailed = false
  if (capped.size) {
    const { data: st, error: stErr } = await supabase
      .from('wedding_stats').select('wedding_id, view_count').in('wedding_id', [...capped])
    if (stErr) {
      viewsFailed = true
      log.error('wedding.my_views_failed', { user_id: userId, code: stErr.code, message: stErr.message })
    } else views = new Map((st ?? []).map((x) => [x.wedding_id, x.view_count]))
  }
  for (const w of rows) {
    const c = capped.has(w.id as string)
    w.view_count = c && !viewsFailed ? views.get(w.id as string) ?? 0 : null
    w.view_limit = c ? FREE_PLAN.views : null
  }
  return { rows, viewsFailed }
}

// Trần khách mỗi bên: đã thanh toán 100 (gói 1 bên: 0 ở bên không mở); gói Free FREE_PLAN.guests
// ở bên đã chọn, 0 ở bên kia; chưa chọn gói (nháp, dùng thử) 5. Bản sao ở CONFIG.guestImport
// (maxPerSide / maxPerSideUnpaid) — đổi phải đổi cả hai. Bên mua thêm được (addonSides) cộng
// thêm số chỗ đã mua (extraGuests).
export const MAX_PER_SIDE = 100
export const MAX_PER_SIDE_UNPAID = 5
export type CapRow = { payment_status?: string | null; free_side?: string | null; plan?: string | null; plan_side?: string | null }

function baseCap(row: CapRow, side: string): number {
  const open = openSide(row)
  if (row.payment_status === 'completed') return !open || side === open ? MAX_PER_SIDE : 0
  if (!open) return MAX_PER_SIDE_UNPAID
  return side === open ? FREE_PLAN.guests : 0
}

export function sideCap(row: CapRow, side: string, extra: ExtraGuests): number {
  const base = baseCap(row, side)
  return addonSides(row).includes(side as 'groom' | 'bride') ? base + extra[side as 'groom' | 'bride'] : base
}
