-- ============================================================
-- Bảng giá mới: Cơ bản 129.000đ · Premium 159.000đ · Vĩnh viễn 189.000đ (giá gốc 159/199/249)
-- Ngày: 2026-11-30
-- ------------------------------------------------------------
-- template_pricing giữ giá của gói RẺ NHẤT (Cơ bản); Premium/Vĩnh viễn = giá này + phần cộng
-- của gói (`add`/`addOriginal` ở supabase/functions/_shared/plans.ts) — deploy Edge Function
-- cùng đợt. Đi kèm: assets/data/pricing.json. Production chạy xong phải purge ở admin.
-- Chạy SAU dqvinh_030_plan_basic_one_side.sql.
--
-- Cách chạy: dán vào Supabase → SQL Editor → Run (idempotent, chạy lại an toàn).
--            Chạy trên CẢ HAI project: staging trước, rồi production.
-- ============================================================

update public.template_pricing
   set price          = 129000,
       original_price = 159000,
       updated_at     = now()
 where price is distinct from 129000
    or original_price is distinct from 159000;
