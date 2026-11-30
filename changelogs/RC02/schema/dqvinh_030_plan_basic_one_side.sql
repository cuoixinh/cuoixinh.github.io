-- ============================================================
-- Gói Cơ bản ('basic'): trả phí nhưng chỉ mở MỘT bên (nhà trai hoặc nhà gái), 6 tháng
-- Ngày: 2026-11-30
-- ------------------------------------------------------------
-- plan/pending_plan nhận thêm 'basic'. Bên được mở lưu ở plan_side (giống free_side của gói
-- Free, nhưng tách cột: phép kiểm "1 thiệp Free / tài khoản" đếm theo free_side). pending_side
-- là bên của đơn PayOS đang chờ — payos-webhook chuyển sang plan_side khi trả xong; nâng lên
-- gói 2 bên thì plan_side về null. Số bên mỗi gói khai ở supabase/functions/_shared/plans.ts.
-- Thiệp '6m'/'lifetime' đã mua giữ nguyên (plan_side null = cả hai bên).
--
-- Cách chạy: dán vào Supabase → SQL Editor → Run (idempotent, chạy lại an toàn).
--            Chạy trên CẢ HAI project, TRƯỚC khi deploy Edge Function (payment-handler,
--            payos-webhook, wedding-admin, guest-handler đều đọc/ghi hai cột mới).
-- ============================================================

alter table public.weddings add column if not exists plan_side text;
alter table public.weddings add column if not exists pending_side text;

alter table public.weddings drop constraint if exists weddings_plan_check;
alter table public.weddings
  add constraint weddings_plan_check
  check (plan is null or plan in ('basic', '6m', 'lifetime'));

alter table public.weddings drop constraint if exists weddings_pending_plan_check;
alter table public.weddings
  add constraint weddings_pending_plan_check
  check (pending_plan is null or pending_plan in ('basic', '6m', 'lifetime'));

alter table public.weddings drop constraint if exists weddings_plan_side_check;
alter table public.weddings
  add constraint weddings_plan_side_check
  check (plan_side is null or plan_side in ('groom', 'bride'));

alter table public.weddings drop constraint if exists weddings_pending_side_check;
alter table public.weddings
  add constraint weddings_pending_side_check
  check (pending_side is null or pending_side in ('groom', 'bride'));

comment on column public.weddings.plan is 'Gói đã thanh toán: basic (1 bên, 6 tháng) | 6m | lifetime. Null + payment_status completed = mua trước khi có gói = vĩnh viễn';
comment on column public.weddings.pending_plan is 'Gói của đơn PayOS đang chờ (payment_order_id). Webhook áp xong thì xoá về null';
comment on column public.weddings.plan_side is 'Gói 1 bên (basic): bên được mở (groom | bride). null = cả hai bên';
comment on column public.weddings.pending_side is 'Bên của đơn PayOS gói 1 bên đang chờ — webhook chuyển sang plan_side rồi xoá về null';
