-- ============================================================
-- Thêm mẫu thiệp: duyen-lanh-go-cua (Duyên Lành Gõ Cửa)
-- Ngày: 2026-11-30
-- ------------------------------------------------------------
-- Cùng khuôn với file tab "Templates" của admin sinh ra. Mẫu thiệp là dữ liệu
-- phải có GIỐNG NHAU ở cả staging lẫn production nên đi bằng changelog, không
-- ghi thẳng vào một project.
--
-- Gồm cả giá bán (bảng template_pricing) — theo bảng giá mới của dqvinh_031:
-- 129.000đ (gói Cơ bản), giá gốc 159.000đ.
--
-- Cách chạy: dán vào Supabase → SQL Editor → Run (idempotent, chạy lại an toàn).
--            Chạy trên CẢ HAI project: staging trước, rồi production.
--            Production chạy xong phải purge cache ở admin.
--            Code web (public/themes/duyen-lanh-go-cua/) phải lên môi trường đó TRƯỚC,
--            không thì kho mẫu hiện một mẫu mở ra trang trắng.
-- ============================================================

insert into public.templates (template_id, template_name, display_name, description, thumbnail_url, preview_url, category, status, sort_order, is_active)
values
  ('duyen-lanh-go-cua', 'duyen-lanh-go-cua', 'Duyên Lành Gõ Cửa', 'Thiệp hỷ truyền thống đỏ son nhũ vàng: chạm chữ Hỷ để mở thiệp, bên trong treo đèn lồng và nút thắt đỏ, ảnh cưới bay vào từ hai bên. Có thư mời ghi tên khách, lịch treo tường đánh dấu ngày cưới, phong thư hồi âm đóng dấu sáp và bao lì xì đỏ mừng cưới.', null, '/public/themes/duyen-lanh-go-cua/?preview=true', 'traditional', 'active', 250, true)
on conflict (template_id) do update
   set
       template_name = excluded.template_name,
       display_name = excluded.display_name,
       description = excluded.description,
       thumbnail_url = excluded.thumbnail_url,
       preview_url = excluded.preview_url,
       category = excluded.category,
       status = excluded.status,
       sort_order = excluded.sort_order,
       is_active = excluded.is_active,
       updated_at = now();

-- Giá bán (bảng riêng, khớp theo template_name)
insert into public.template_pricing (template_name, price, original_price, description, is_active)
values
  ('duyen-lanh-go-cua', 129000, 159000, 'Duyên Lành Gõ Cửa — 129.000đ', true)
on conflict (template_name) do update
   set
       price          = excluded.price,
       original_price = excluded.original_price,
       description    = excluded.description,
       is_active      = true,
       updated_at     = now();
