-- ============================================================
-- Mục Địa điểm: hiện bản đồ của CẢ HAI bên trên mỗi thiệp
-- Ngày: 2026-12-03
-- ------------------------------------------------------------
-- true = thiệp nhà trai lẫn nhà gái đều hiện mọi địa điểm (lễ thành hôn, vu quy, tiệc
-- nhà trai, tiệc nhà gái — nơi trùng nhau gộp một) (render-helper.js → renderVenueMaps).
-- Mặc định false = nhà nào hiện bản đồ nhà đó như cũ, nên thiệp đã có không phải backfill.
--
-- Cách chạy: dán vào Supabase → SQL Editor → Run (idempotent, chạy lại an toàn).
--            Chạy trên CẢ HAI project: staging trước, rồi production, TRƯỚC khi
--            deploy wedding-admin (whitelist ghi cột này).
-- ============================================================

alter table public.weddings add column if not exists map_both_sides boolean default false;

comment on column public.weddings.map_both_sides is 'true = mỗi thiệp (nhà trai/nhà gái) hiện bản đồ địa điểm của cả hai bên';
