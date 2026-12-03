# Checklist bảo mật — trạng thái từng hạng mục

**Mục đích:** lần rà sau (người hay AI) đọc file này TRƯỚC, để khỏi dò lại những chỗ đã
kiểm. Mỗi dòng ghi **chốt nằm ở đâu**, nên xác minh lại một hạng mục là một lệnh grep chứ
không phải đọc cả repo.

**Cách dùng:**

- Dòng `[x]` = đã kiểm, đang đúng → **đừng rà lại** trừ khi file ghi ở cuối dòng có thay đổi
  trong git log kể từ ngày rà.
- Dòng `[ ]` = đang hở. Đây là việc phải LÀM, không phải việc phải đi TÌM.
- Vá xong một dòng → đổi `[ ]` thành `[x]`, ghi chốt mới + ngày, **giữ nguyên dòng đó**. Xoá
  đi là lần sau có người dò lại từ đầu.
- Thêm tính năng mới → chạy phần "Bất biến" (mục C), đó mới là thứ sinh ra lỗ hổng mới.

**Các đợt rà trước:** [security-audit-plan.md](security-audit-plan.md) (2026-07, vòng vá lớn
đầu tiên) · [security-audit-2026-09.md](security-audit-2026-09.md) (2026-09-10, rà bản `dist/`
và API production bằng curl — có sẵn lệnh đo, chạy lại được).

---

## ⚠️ Trạng thái: đã vá trong MÃ NGUỒN, CHƯA deploy

Đợt vá 2026-09-16 sửa A1–A21. **Mã trên máy đã sạch nhưng production vẫn đang chạy bản
cũ** cho tới khi làm xong mục F. Đừng đọc bảng `[x]` bên dưới thành "production đã an toàn".

---

## A. Kết quả đợt rà 2026-09-15 và vá 2026-09-16

### 🔴 Nhóm chặn phát hành

- [x] **A1. Webhook PayOS bỏ qua chữ ký → thanh toán giả được.**
      Trước: `PAYOS_ENFORCE_SIGNATURE` không bật thì chữ ký sai VẪN xử lý đơn → tự POST một
      đơn "đã trả tiền" là có thiệp miễn phí vĩnh viễn.
      **Đã vá** `supabase/functions/payos-webhook/index.ts`, ba việc:
      1. `payosValue()` — chuẩn hoá giá trị đúng quy ước PayOS (`null`/`undefined` → chuỗi
         RỖNG, mảng → `JSON.stringify`). Bản cũ nối thẳng `${value}` nên ra `"null"`, chữ ký
         LUÔN lệch — đó là lý do phải để shadow mode mãi.
      2. Bỏ hẳn shadow mode. Chữ ký không khớp → `confirmWithPayOS()` hỏi thẳng
         `GET /v2/payment-requests/{orderCode}`; chỉ `status === "PAID"` mới đi tiếp.
      3. Không lớp nào qua → 401, không đụng DB.
      Hai lớp này fail-closed với kẻ giả mạo mà không rủi ro chặn nhầm giao dịch thật nếu
      quy ước ký của PayOS lại đổi. Biến `PAYOS_ENFORCE_SIGNATURE` **không còn được đọc**.
      Theo dõi `payos.signature_mismatch` trên Axiom: còn nổ nghĩa là lớp 1 vẫn lệch.

- [x] **A2. `create-payment` không kiểm quyền với `manage_id`.**
      Trước: `upsert` theo id client gửi lên, không cần đăng nhập → lấy `id` từ `?slug=` công
      khai rồi ghi đè slug/theme/trạng thái thanh toán thiệp người khác.
      **Đã vá** `supabase/functions/payment-handler/index.ts`: thêm `resolveAuthUserId()`,
      bắt buộc JWT (401 `AUTH_REQUIRED`), đối chiếu `weddings.user_id` (403 `FORBIDDEN`),
      thiệp vô chủ thì người thanh toán nhận làm chủ, và `existingSlug` giữ nguyên slug cũ
      thay vì đặt lại theo `customer_name`. Hai `upsert` đều ghi `user_id: buyerId`.
      Truy vấn đối chiếu chủ thiệp lỗi thì DỪNG (500 `payment.owner_check_failed`) — coi như
      "chưa có hàng" là upsert gán chủ đè lên thiệp người khác.

- [x] **A3. Stored XSS trên trang thiệp (dữ liệu vào thuộc tính HTML không escape).**
      **Đã vá cả hai đầu:**
      - *Client:* thêm `cxImgSrc()` và `cxFocal()` ở `core/utils.js` — `cxImgSrc` chặn scheme
        lạ rồi `escapeHtml`, `cxFocal` ép toạ độ về số. Thay vào **9/9 theme**,
        `core/helpers/render-helper.js`, và ba file của trang Thiết lập
        (`10-images.js`, `14-timeline-story.js`, `18-theme-picker.js`).
      - *Server:* `isSafeImageRef` đổi sang ALLOWLIST `^[A-Za-z0-9._-]{1,120}$` (bản cũ chỉ
        chặn `:` `//` `..` `/` `\` nên `a" onerror="…` lọt); thêm `cleanLoveStory()`,
        `cleanTimeline()`, `cleanFocal()` làm sạch JSONB trong `wedding-admin` PATCH;
        `image_focal_points` ép về số.
      - `ALLOWED_IMAGE_HOSTS` bổ sung host staging — thiếu nó thì bộ lọc mới loại sạch ảnh
        trên staging.

- [x] **A4. `*_map_embed_url` → `iframe.src` / `a.href` không kiểm host.**
      **Đã vá** `extractMapEmbedUrl` (`core/utils.js`): parse bằng `new URL`, bắt buộc
      `https:` và host thuộc `CX_MAP_HOSTS` (google.com / www / maps), không hợp lệ trả `""`.
      `renderMap` coi `""` là "chưa có bản đồ" nên `javascript:` và iframe lạ không vào được.

### 🟠 Cao

- [x] **A5. Dò mã giảm giá bằng ký tự đại diện.**
      **Đã vá** `wedding-admin`: `.ilike()` → `.eq(code.toUpperCase())` kèm allowlist
      `^[A-Za-z0-9-]{1,40}$`. Mọi mã trong DB đều viết hoa (cả `mode=single` lẫn
      `randomPart`) nên gõ thường vẫn nhận.

- [x] **A6. Đổi `theme` sau khi đã thanh toán.**
      **Đã vá** `wedding-admin` PATCH: `payment_status === 'completed'` thì MỌI lượt đổi
      `theme` đều bị chặn → 409 `THEME_LOCKED`. Một thiệp mua đúng một mẫu; không có
      ngoại lệ cho mẫu rẻ hơn hay bằng giá (ngang giá hôm nay, sửa bảng giá là thành
      đường lách; rẻ hơn thì đẻ ra câu hỏi hoàn tiền). So với `existing.theme` chứ không
      chỉ xét `!== undefined` — client gửi nguyên form mỗi lần lưu.
      Trình chỉnh sửa nhận cờ `theme_locked` (suy từ `payment_status`, KHÔNG lộ dữ liệu
      thanh toán) rồi khoá ở BA lớp: `_syncThemeLock()` làm `#header-theme-btn` trông như
      đã khoá (`aria-disabled`, KHÔNG phải `disabled` — nút disabled nuốt luôn cú bấm nên
      khách không biết vì sao); `openThemePicker()` bung `#theme-lock-pop` giải thích thay
      vì mở bảng chọn; `_applyThemeChange` chặn ngay dòng đầu. Lớp cuối không thừa
      — hàm đó gọi `resetThemeSetting()` TRƯỚC khi lưu, để chạy tiếp là khách mất tuỳ chỉnh
      giao diện rồi mới nhận lỗi từ server.

### 🟡 Trung bình

- [x] **A7. Worker cache phá vỡ kiểm chủ sở hữu.**
      **Đã vá** `cloudflare-worker/wedding-cache-proxy.js`: `isCacheable` bỏ `id` (chỉ còn
      `slug`), và thêm `isPrivileged` — request mang `x-admin-token` nhận bản `SELECT *` nên
      tuyệt đối không được cache.

- [x] **A8. postMessage không kiểm origin.**
      **Đã vá** ba listener: `core/utils.js:~1006` giờ đòi `e.source` đúng
      `iframe.cx-pshell-view` **và** url phải bắt đầu bằng `/`; hai listener ở
      `core/helpers/theme-setting-helper.js` thêm `ev.source !== window.parent`.

- [x] **A9. Không có header bảo mật nào.**
      **Đã thêm** file `_headers` ở gốc repo + khai vào `INCLUDE` của
      `scripts/deploy-public.mjs`: CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`,
      `Permissions-Policy`, HSTS.
      ⚠️ CSP còn `'unsafe-inline'` cho `script-src` vì mã hiện tại còn `onclick` trong markup
      và `<script>` nội tuyến (`router.html`, `404.html`, `x-button`…). Nó vẫn chặn nạp
      script từ miền lạ / gửi dữ liệu ra miền lạ / nhúng iframe lạ, nhưng **chưa chặn được
      XSS nội tuyến** — gỡ hết inline rồi đổi sang nonce mới là chặn thật.
      ⚠️ Cloudflare TỰ chèn beacon Web Analytics (`static.cloudflareinsights.com`) vào mọi
      phản hồi HTML dù mã nguồn không có — hai miền `static.cloudflareinsights.com` và
      `cloudflareinsights.com` phải nằm trong `script-src`/`connect-src`, thiếu là mọi trang
      báo lỗi CSP ở Console. Thêm dịch vụ nào của Cloudflare cũng kiểm lại điểm này.
      ⚠️ `font-src` chỉ có `'self'` + Google Fonts: thêm thư viện CDN nào kéo FONT theo
      CSS (icon font kiểu Font Awesome) thì miền đó phải vào `font-src`, không chỉ
      `style-src` — thiếu là CSS nạp được mà icon rỗng. Icon dùng lucide (SVG) thì khỏi.
      ⚠️ `script-src` KHÔNG có `'unsafe-eval'` → `new Function`/`eval`/`setTimeout("chuỗi")`
      ném `EvalError` trên web (đã dính ở `<x-check>`: tick lật mà handler không chạy).
      `npm run dev` gửi đúng khối `/*` của `_headers` (`scripts/dev-server.mjs`, bỏ HSTS +
      `upgrade-insecure-requests`) nên local báo lỗi CSP y như web; `--no-csp` để tắt.
      ⚠️ Trang do worker TỰ DỰNG (link `/<slug>`, 404 — `worker/index.js`) không nhận
      header của `_headers` (nó chỉ áp cho file tĩnh) → thiệp khách mở bằng link `/<slug>`
      hiện chạy KHÔNG có CSP/`X-Frame-Options`. Chưa vá.

- [x] **A10. Rate limit AI bypass bằng header.**
      **Đã vá** `clientIp()` ở cả `ai-invitation` và `ai-chat`: ưu tiên `cf-connecting-ip`,
      với `x-forwarded-for` lấy phần tử **CUỐI** (do proxy của mình nối vào) thay vì phần tử
      đầu (giá trị client tự gửi).
      *(Race check-rồi-upsert vẫn còn — trần bị vượt chút ít khi gọi song song, chấp nhận được.)*
      ⚠️ Nhánh **chưa đăng nhập của cả hai function AI** vẫn bypass được bằng script (random
      mã thiết bị + pool proxy): hiện đếm hai chiều `ip:` + `dev:` nên chặn được người đổi
      VPN, chưa chặn được bot. Phép đếm dùng chung ở `_shared/ai-rate-limit.ts` — sửa cách
      đếm thì sửa một chỗ. Lớp vá thật (Turnstile + trần ngân sách toàn cục) và các đường
      spam còn lại ở `docs/PLAN-ai-chat-abuse.md`.

- [x] **A11. Slug không validate ở server.**
      **Đã vá**: `isValidSlug()` (`^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$`) áp ở cả POST và
      PATCH của `wedding-admin` → 400 `INVALID_SLUG`. `router.html` encode `slug`, và lọc
      `theme` theo `^[a-z0-9][a-z0-9-]*$` trước khi ghép vào đường dẫn.

- [x] **A12a. `guest-handler` so token bằng `===`.**
      **Đã vá**: thêm `timingSafeEqual` cùng dạng với `wedding-admin`/`cleanup-weddings`.
- [x] **A12b. `wishes-list` trả `full_name`.** → **Theo thiết kế, giữ nguyên.** Chỉ trả về
      khách CÓ lời chúc, và đúng cái tên vẫn chạy trên dải lời chúc của thiệp — tức thông tin
      này vốn đã công khai. Đổi sang chỉ `display_name` làm mọi khách nhập bằng Excel (chỉ có
      `full_name`) hiện thành "Khách mời". Khớp audit 2026-09-10 #4.
- [x] **A12d. `wishes-list` trả lời chúc của thiệp đã khoá.** **Đã vá**: trả `[]` khi thiệp
      chưa xuất bản / `is_active = false` / tắt Lời chúc / hết dùng thử / hết gói / gói Free
      hết lượt xem — cùng luật khoá với GET `?slug=` của `wedding-admin`, đổi bên đó thì đổi
      cả bên này.
- [ ] **A12e. Giả link khách mời.** Link CŨ (`name=`/`relationship=` mã hoá, khoá nằm trong
      bundle) ai biết tên khách là tự dựng được → RSVP/gửi lời chúc thay người đó. Link mới
      `?g=<guests.code>` (8 ký tự ngẫu nhiên, `dqvinh_018`, `findPublicGuest` ở
      `guest-handler`) không giả được, **nhưng lỗ CHƯA đóng**: nhánh tên + xưng hô vẫn khớp
      MỌI khách, kể cả khách đã có mã — dựng link dạng cũ cho khách mới vẫn qua. Đóng được
      khi `findGuestByLink` chỉ xét hàng có link dạng cũ (link cũ đã gửi phải sống mãi).
- [ ] **A12c. `rsvp`/`wish` không rate limit.** Chưa vá. Trình duyệt gọi THẲNG
      `*.supabase.co/functions/v1/` nên Cloudflare Rate Limiting Rules của zone mình không
      đứng trước được. Đếm theo IP trong function chỉ giữ được dữ liệu, KHÔNG giữ được quota
      gói Free: request bị từ chối vẫn tính một Invocation. Tương tự, URL Storage gốc (bucket
      public) cho tải ảnh lặp mà không đi qua cache của `image-proxy` → đốt Egress.
      Giữ quota thật phải có lớp đứng trước (API qua worker ở miền mình, bucket private chỉ
      worker đọc).

- [x] **A13. `returnUrl`/`cancelUrl` lấy từ header `origin`.**
      **Đã vá**: `allowedBaseUrl()` trong `payment-handler` — allowlist ba miền của hệ thống,
      cộng localhost cho trang admin; Origin lạ rơi về `https://cuoixinh.com`.

- [x] **A14. SRI thiếu ở một nửa script bên thứ ba.**
      **Đã vá**: tính `sha384` thật rồi thêm `integrity` + `crossorigin` cho `crypto-js`,
      `cropperjs`, `xlsx`, `xlsx-js-style`, `coloris`, `leaflet` trên **14 file HTML**. Đo
      lại bằng lệnh ở mục D — hiện ra rỗng.

### ⚪ Siết thêm

- [x] **A15.** `cloudflare-worker/image-proxy.js`: `decodeURIComponent` rồi ép allowlist
      `^[A-Za-z0-9._-]{1,120}$`, sai → 400. Chặn `%2e%2e%2f` đi ra khỏi thư mục bucket.
- [x] **A16.** Bucket `wedding-images` đã giới hạn MIME/kích thước ở phía Supabase → mục E.
- [x] **A17.** `core/bl/image-bl.js`: thêm `safeExt()` (đuôi suy từ **kiểu MIME**, không từ
      `file.name` do client đặt) và `safeField()`. Tên file sinh ra giờ khớp đúng allowlist mà
      `isSafeImageRef` và `image-proxy` cùng dùng.
- [x] **A18.** `Math.random` → `cxUUID()` (`crypto.randomUUID` → `getRandomValues` → mới lùi
      về Math.random) ở `core/utils.js`, dùng lại ở `core/bl/image-bl.js` và
      `invitation-setup/js/10-images.js`. `core/helpers/draft-start.js` — nơi sinh **id quản
      lý thiệp** — tự dựng bản riêng vì nạp ở trang không chắc có `core/utils.js`.
- [x] **A19. `payment_logs` lưu email/SĐT thô.** → **Chấp nhận.** Đây là sổ sách đối soát đơn
      hàng, cần đọc được; bảng chỉ `service_role` chạm tới (`anon`/`authenticated` không có
      quyền — `dqvinh_008_grants.sql`). Che đi là mất khả năng tra cứu mà không bớt rủi ro.
- [x] **A20.** `cleanup-weddings` đọc `CLEANUP_SECRET_TOKEN`, **lùi về** `ADMIN_SECRET_TOKEN`
      nếu chưa đặt (không gãy cron đang chạy). Đặt token riêng → mục E.
- [x] **A21. CORS cho phép mọi cổng localhost ở production.** → **Cố ý, giữ nguyên.** Trang
      `admin/` chỉ chạy local nhưng CÓ trỏ vào production (dải chọn môi trường,
      `localStorage.admin_env`) nên production buộc phải nhận Origin localhost. Không phải
      lỗ hổng tự nó: mọi nhánh admin vẫn đòi `x-admin-token`, và website khác không đặt được
      Origin thành localhost.
- [x] **Phụ.** `payos-webhook` bỏ `console.log` dump cả payload (mang chữ ký) và bỏ in chữ ký
      kỳ vọng/nhận được ra log.
- [x] **A22. Giữ link thiệp chạy mãi mà không thanh toán (vá 2026-10-02, chưa deploy).** Bốn
      đường, cùng một đích là lách hạn dùng thử 3 ngày:
      (1) xoá thiệp hết hạn rồi tạo thiệp mới lấy lại slug → trigger
      `cx_hold_deleted_wedding_slug` ghi slug + hạn cũ vào `wedding_slug_holds`
      (`dqvinh_001_weddings.sql`); `wedding-admin` chỉ cho chủ cũ lấy lại trong
      `SLUG_HOLD_DAYS` ngày, mọi thiệp xuất bản lại với slug đó kế thừa hạn cũ. Luật slug chỉ
      ở `_shared/slug-holds.ts`, dùng chung cho `wedding-admin` lẫn `payment-handler` (đường
      tạo hàng lúc thanh toán — trước đó không đọc sổ nên trả tiền là chiếm được link đang giữ);
      (2) PATCH gỡ xuất bản rồi xuất bản lại → hạn chỉ đặt khi `existing.expires_at` còn null;
      (3) POST kèm `is_published: true` (ra `expires_at = null` = kích hoạt vĩnh viễn) → POST
      của người dùng thường luôn tạo nháp;
      (4) gửi luôn link nháp → GET `?slug=` trả 403 `NOT_PUBLISHED` khi chưa xuất bản.
      Còn lại theo thiết kế: tạo thiệp mới với slug KHÁC vẫn được 3 ngày mới (phải gửi lại
      link, bị trần `MAX_WEDDINGS_PER_USER`).

### Đợt rà 2026-10-15 — "Nhập khẩu với AI" (trang Khách mời, chưa deploy)

Luồng: `invitation-setup/guests/` → `ai-invitation` (`mode=guests`, chỉ ĐỌC, gửi chữ +
≤ 5 ảnh/PDF cho Gemini) → người dùng sửa → `guest-handler?action=import` (ghi, kiểm chủ thiệp).

- [x] **A23. Danh sách khách (họ tên, SĐT, ảnh viết tay) gửi sang Gemini bản MIỄN PHÍ.** →
      **Chấp nhận (quyết định 2026-10-15):** giữ free tier, không thêm cảnh báo trong popup.
      Rủi ro đã biết: điều khoản free tier cho Google dùng nội dung để cải tiến sản phẩm (có
      thể có người đọc) — dữ liệu cá nhân của bên thứ ba, liên quan Nghị định 13/2023; prompt
      bảo AI bỏ SĐT khi xuất nhưng dữ liệu vẫn đã gửi đi. Áp cho cả `ai-chat`. Đổi ý thì chỉ
      cần chuyển `GEMINI_API_KEYS` sang key của project có bật thanh toán — mã không đổi.
- [x] **A24. Một tài khoản đốt hết quota Gemini của mọi tính năng AI bằng PDF nhiều trang.**
      **Đã vá:** luật tệp chung ở `_shared/ai-files.ts` (`readAttachments`), dùng cho cả
      `ai-invitation` (mode=guests) lẫn `ai-chat`: đếm trang PDF (`/Type /Page` thô), tổng
      ≤ `MAX_PDF_PAGES` (10) mỗi lượt; PDF không đếm được trang (nén object stream) chỉ
      nhận ≤ ~2MB. Mỗi ảnh/PDF tính 1 lượt AI (`cost` của `enforceRateLimit`,
      `_shared/ai-rate-limit.ts`). Client kiểm cùng luật ở `core/helpers/ai-files.js`
      (`CONFIG.aiFiles`). ⚠️ `ai-chat` nhận tệp cả khi CHƯA đăng nhập (mode=guests thì bắt
      đăng nhập) — vẫn qua hạn mức ẩn danh, nên điểm hở của A10 áp cho lượt có tệp, đắt hơn.
- [x] **A25. `ai-invitation` đọc trọn body trước khi kiểm đăng nhập.** Ai cũng POST được body
      hàng chục MB. **Đã vá:** kiểm `Content-Length` đầu handler — > `MAX_BODY_FILES` (12MB,
      `_shared/ai-files.ts`; `ai-chat` chặn cùng ngưỡng) là 413; mode khác `guests` mà > `MAX_BODY_TEXT` (100KB) cũng 413. Request không khai
      `Content-Length` (chunked) vẫn lọt — trần cứng còn lại là giới hạn body của Supabase.
- [x] **A26. Tệp gửi AI chỉ tin `mime` client khai.** **Đã vá:** `fileMagicOk` kiểm byte đầu
      (JPEG `/9j/`, PNG `iVBORw0KGgo`, WebP `RIFF…WEBP`, PDF `JVBERi0`) trước khi trừ lượt AI.
- [x] **A27. `showToast` gán `innerHTML`** (`core/helpers/alert.js`) — thông báo lỗi nhập khách
      ghép `err.message` từ server. **Đã vá** chỗ mới bằng `escapeHtml`. Chỗ CŨ trên trang
      Khách mời (`"Nhập khẩu thất bại: " + err.message`…) chưa rà hết → xem bất biến ở mục C.
- [x] **Đã kiểm, đúng:** `ai-invitation mode=guests` bắt buộc JWT (401 trước mọi thứ khác);
      validate chữ ≤ 8.000, ≤ 5 tệp, mỗi tệp ≤ 4MB, tổng ≤ 8MB, MIME allowlist, base64 hợp lệ
      — tất cả TRƯỚC khi trừ lượt; output ép schema + cắt độ dài + ≤ 200 khách; tệp không lưu
      Storage, log chỉ có số lượng (không tên khách); ghi khách vẫn qua `authorize` của
      `guest-handler`; mọi dữ liệu AI/người dùng chèn vào popup qua `escapeHtml`/`textContent`;
      mammoth.js nạp lười từ cdnjs có SRI.
- [ ] **A28. Rủi ro thấp, chấp nhận tạm:** (1) `xlsx-js-style@1.2.0` bọc SheetJS 0.18.x —
      prototype pollution khi đọc file Excel độc (CVE-2023-30533), chỉ hại người tự mở file;
      cả luồng "Nhập từ Excel" cũ cũng dính → nâng khi có bản dựa trên SheetJS ≥ 0.19.3.
      (2) Người đăng nhập nhồi prompt để dùng XuXi như LLM chùa — đầu ra bị ép mảng chuỗi
      ≤ 200 ký tự, 15 lượt/ngày, giá trị lạm dụng thấp. (3) `guest-handler` đếm rồi mới chèn,
      không atomic — hai lần nhập song song có thể vượt trần 100 vài khách.
- [x] **A29. Tạo đơn mẫu rẻ, đổi sang mẫu đắt rồi mới trả (rà 2026-10-16).** Đơn PayOS chốt
      tiền theo mẫu LÚC TẠO ĐƠN, nhưng thiệp chưa thanh toán vẫn PATCH đổi `theme` được (khoá
      A6 chỉ chặn sau khi `completed`) → quét QR cũ trả giá mẫu rẻ, thiệp giữ mẫu đắt.
      **Đã vá:** `payment-handler` ghi mẫu đã báo giá vào `weddings.pending_theme`
      (`changelogs/RC02/schema/dqvinh_003_wedding_pending_theme.sql`); `payos-webhook` trả xong
      thì đặt lại `theme = pending_theme` (log `payos.theme_restored`). Trả giá mẫu nào nhận
      mẫu đó, không ai mất tiền oan. Đơn nâng gói lấy mẫu từ DB nên vốn không dính.
- [x] **A30. Đường webhook cũ `payment-handler/webhook` còn chạy song song.** Chốt `completed`
      mà không biết gói (thiếu `plan` = vĩnh viễn) lẫn đơn nâng gói. **Đã gỡ:** chỉ còn
      `payos-webhook` (qua `cloudflare-worker/payos-webhook-proxy.js`); path cũ trả 404
      (API-WH-13).
- [x] **A31. Lớp xác minh dự phòng của `payos-webhook` không so số tiền.** Chữ ký lệch thì
      `confirmWithPayOS` hỏi PayOS đơn đã `PAID` chưa, nhưng số tiền vẫn lấy từ payload KHÔNG
      ký. **Đã vá:** đòi thêm `data.amount` PayOS trả về khớp số trong payload (lệch → log
      `payos.confirm_amount_mismatch`, 401).
- [x] **Đã kiểm, đúng (gói thời hạn, 2026-10-16):** `create-payment` bỏ qua mọi số tiền client
      gửi, giá = `template_pricing` × hệ số gói (`_shared/plans.ts`); `plan` lạ → 400
      `PLAN_REQUIRED`; nâng gói lấy mẫu từ DB, không hạ gói / nâng quá hạn (`quotePlans`);
      mã giảm tính trong `cx_promo_reserve` trên giá gốc lấy từ DB, mã kém hơn ưu đãi ra mắt
      bị từ chối + nhả lượt (`no_benefit`); webhook lặp không cộng hạn hai lần (update khoá
      theo `payment_order_id` + `pending_plan`); đơn nâng gói không hạ `payment_status`.
- [x] **A32. Bộ đếm lượt xem công khai đốt được lượt của thiệp Free (2026-10-20) — CHẤP
      NHẬN, cố ý không vá.** `wedding-admin?resource=view` (POST, anon) không cần quyền: ai có
      link thiệp chưa thanh toán (dùng thử hoặc Free) gọi lặp 200 lần là thiệp bị khoá `VIEW_LIMIT`.
      Không gộp lượt ở đâu cả (mỗi lần tải trang là một lượt, kể cả F5), server chỉ lọc User-Agent
      bot. Chủ sản phẩm chốt
      KHÔNG giới hạn theo IP: ai có link mở là tính, kể cả chủ thiệp. Hệ quả giới hạn ở thiệp
      chưa thanh toán (gói trả phí không có trần) và chỉ là khoá chứ không lộ dữ liệu. Đừng thêm tham số
      URL kiểu "không đếm": chủ thiệp gắn nó vào link gửi khách là vượt trần.

### Đợt 2026-10-31 — Tài khoản Cưới Xinh (tên đăng nhập + mật khẩu, chưa deploy)

Luồng: nhân viên vào trang công khai `/admin-support/` bằng Google → `wedding-admin?resource=accounts`
(`auth.admin.createUser`) → khách đăng nhập `signInWithPassword` bằng email giả
`<tên>@account.cuoixinh.com` (`core/auth-ui.js`). Tài khoản này KHÔNG có quyền gì hơn khách thường.

- [x] **A36. Ai vào được `/admin-support`.** Trang ra web nên mọi chốt nằm ở server:
      `supportStaffEmail` (`_shared/support-staff.ts`) đòi phiên HIỆN TẠI là OAuth (claim `amr`
      của JWT đã qua `auth.getUser`) VÀ identity Google có email trong `SUPPORT_EMAILS`. Đăng nhập
      OTP/mật khẩu cùng email không qua. `amr` không nói nhà cung cấp nên user có thêm danh
      tính OAuth khác (Facebook — Supabase tự gộp theo email đã xác minh) bị từ chối luôn.
      Danh sách rỗng = không ai vào (fail-closed). Mã admin KHÔNG mở được resource này.
- [ ] **A37. Tài khoản Google trong `SUPPORT_EMAILS` là chìa khoá chung** — mất một cái là
      đặt lại được mật khẩu mọi khách, và (A41) bật gói trả phí cho thiệp bất kỳ mà không thu
      tiền, (A42) phát mã giảm 100%, (A44) đăng nhập lặng lẽ vào mọi tài khoản Cưới Xinh. Phải bật
      xác minh 2 bước cho từng tài khoản (ngoài repo).
- [x] **A41. Thanh toán hộ (`wedding-admin?resource=support-pay`, 2026-11-02, chưa deploy).**
      Nhân viên xác nhận "đã nhận tiền" → thiệp `completed` + gói, KHÔNG qua PayOS. Chốt quyền
      dùng chung với `accounts` (cùng nhánh ở `index.ts`, mã admin không mở được). Client chỉ gửi
      `id` + `plan` + số tiền thực nhận; gói được phép và hạn gói tính lại ở server bằng
      `quotePlans`/`planExpiry` (chỉ NÂNG, không mua lại gói đang có). Lệnh ghi khoá theo trạng thái
      vừa đọc nên bấm hai lần/hai người cùng lúc không áp hai lần. Mỗi lượt ghi `payment_logs`
      (`event_type completed`, `payload.by` = email nhân viên, `manual: true`) + Axiom
      `support_pay.confirmed` — đó là sổ duy nhất để đối soát, vì tiền không qua cổng nào.
- [x] **A42. Mã giảm giá ở `/admin-support` (`wedding-admin?resource=promo-codes`, 2026-11-11, chưa
      deploy).** Đi qua CÙNG nhánh chốt quyền với `accounts`/`support-pay` ở `index.ts` cho mọi method
      (GET/POST/PATCH/DELETE); mã admin (`x-admin-token`) KHÔNG mở được (tab cũ ở `/admin` đã gỡ).
      Xử lý ở `promo-codes.ts`: PATCH chỉ nhận `is_active`/`max_uses`/`expires_at`/
      `note` (không sửa mã, giá trị giảm, `used_count`), id/lô kiểm định dạng trước khi truy vấn, xoá vẫn
      fail-closed khi không đọc được lượt đã dùng. Mọi lượt ghi log Axiom `promo.generated/updated/
      deleted` kèm `by` = email nhân viên. `GET ?view=report&month=` (thống kê tháng để trả hoa hồng
      giới thiệu) chỉ đọc, tháng kiểm định dạng, đọc lượt dùng hỏng là trả 500 chứ không trả nửa
      danh sách (căn cứ trả tiền). Kéo theo A37: mất một tài khoản trong `SUPPORT_EMAILS` là
      phát được mã giảm 100%.
- [x] **A44. "Đăng nhập thay" ở `/admin-support` (`resource=accounts`, POST `action: signin`,
      2026-11-20).** Cùng nhánh chốt quyền nhân viên ở `index.ts` (JWT qua `auth.getUser` + phiên
      Google + `SUPPORT_EMAILS`) — gọi thẳng API không có phiên nhân viên là 401/403; `accounts.ts`
      kiểm lại `staffEmail`. Chỉ tài khoản đuôi `@account.cuoixinh.com` CÓ cờ `cx_account` (không bao
      giờ tài khoản Google/email thật, không hàng giữ chỗ). Server trả `hashed_token` của magic link
      (`auth.admin.generateLink`, dùng một lần, hết hạn theo OTP expiry), trang dựng link
      `/my-invitations/#cx_signin=` — ở hash nên không vào log server; `auth-ui.js` gỡ khỏi URL rồi
      `verifyOtp`. Token không ghi log; mỗi lượt log Axiom `account.signin_as` (`user_id`, `by`).
      Kéo theo A37: mất tài khoản nhân viên = vào LẶNG LẼ mọi tài khoản Cưới Xinh (khác đặt lại mật
      khẩu, khách còn thấy). Khách đăng nhập bằng Google/email thì KHÔNG có lối này.
- [x] **A43. Số liệu thiệp ở `/admin-support` (`wedding-admin?resource=support-weddings`, 2026-11-11,
      chưa deploy).** Chỉ GET, cùng nhánh chốt quyền nhân viên ở `index.ts`. Trả về mọi thiệp nhưng chỉ
      các cột phân tích (tên cô dâu chú rể, slug, mẫu, trạng thái, lượt xem, số tiền, hạn, ngày tạo) +
      email chủ thiệp — KHÔNG có thông tin ngân hàng/QR/địa chỉ/khách mời. Đọc auth users hỏng thì vẫn
      trả danh sách, thiếu cột email, có `log.error`. Mất tài khoản nhân viên (A37) = lộ danh sách email khách.
- [x] **A38. Toast chạy mã chèn qua link (có từ trước luồng này).** `showToast` (`alert.js`)
      gán `innerHTML`, `auth-ui.js` đổ thẳng `?error_description=` của URL và tên khách
      (`full_name`, khách tự sửa được) vào toast; CSP có `'unsafe-inline'` nên `onerror=` chạy →
      đọc token trong `localStorage`, ở `/admin-support` là lấy phiên nhân viên. **Đã vá:**
      `showToast` dùng `textContent` (không chỗ nào trong 230 lời gọi cố ý truyền HTML).
- [x] **A39. Nhân viên biết mật khẩu khách mãi mãi.** Khách tài khoản Cưới Xinh tự đổi được ở
      "Thông tin cá nhân" (`profile-modal.js`, chỉ hiện với `CXAuth.isAccount`); lời nhắn gửi
      khách ở `/admin-support` KHÔNG còn nhắc đổi (cố ý, cho gọn) nên phần lớn khách sẽ giữ mật khẩu
      nhân viên đặt. Nhân viên vẫn đặt lại được khi khách quên.
- [x] **A40. Thư dội ngược khi gửi OTP tới `@account.cuoixinh.com`** — gọi thẳng API là tạo
      bounce, hại uy tín gửi thư. Chấp nhận: cùng loại với mọi tên miền giả từ trước; giao diện
      đã tự chuyển sang bước tài khoản thay vì gửi mã. Chặn hẳn phải dùng Auth Hook.
- [x] **A41. Gói Free xem được thiệp bên bị khoá bằng cách đổi `?isGroom=`.** Trang chỉ chuyển
      hướng về bên được mở bằng JS (`loadWeddingData`), còn `?slug=` trả trọn dữ liệu hai bên →
      chặn lệnh chuyển hướng hay gọi thẳng API là đọc được tiệc/vu quy/lịch trình bên kia. **Đã
      vá:** `applyFreeLimits` (`_shared/plans.ts`) gỡ hẳn ngân hàng, `<bên>_party_*`, `vu_quy_*`
      (khi khoá nhà gái) và mốc lịch trình của bên bị khoá. Tên, gia đình, địa chỉ nhà giữ vì
      link nào cũng hiện. Thêm cột chỉ một bên thấy thì khai vào đó. Gói trả phí 1 bên (Cơ bản,
      `plan_side`) đi cùng đường: `wedding-admin` cắt theo `openSide()`, không theo `isFreePlan`.
- [x] **A33. Khách tự tạo tài khoản Cưới Xinh hàng loạt.** Khách không có đường tạo:
      nút chỉ ĐĂNG NHẬP. Endpoint công khai `/auth/v1/signup` vẫn mở (OTP cần
      `shouldCreateUser`), nên ai cũng gọi được với email đuôi `@account.cuoixinh.com` — nhưng
      đó cũng là thứ họ làm được với email bất kỳ từ trước, không thêm quyền. Chỉ còn rủi ro
      GIỮ CHỖ tên đăng nhập: hàng không mang `app_metadata.cx_account` (chỉ service_role ghi
      được) mà chưa xác nhận email thì lần tạo của nhân viên tự gỡ rồi tạo lại (`accounts.ts`); bảng
      ở `/admin-support` đánh dấu "(tự đăng ký, giữ chỗ)". Đặt lại mật khẩu chỉ nhận hàng có cờ.
- [ ] **A34. Tên miền `account.cuoixinh.com` phải KHÔNG nhận thư** (không MX, không
      catch-all ở Cloudflare Email Routing). Nhận được thư thì ai gõ `<tên>@account…` vào ô
      OTP là lấy được mã đăng nhập vào tài khoản của khách. Kèm: Dashboard → Auth → Email bật
      **Confirm email**, không thì hàng giữ chỗ ở A33 đăng nhập được ngay và nhân viên phải đổi tên khác.
- [x] **A35. Dò mật khẩu.** Mật khẩu tự sinh 8 ký tự trên bảng 31 chữ (~2^39); cổng
      `/auth/v1/token` có rate limit theo IP của Supabase. Nhân viên tự gõ mật khẩu yếu là việc của nhân viên.

---

## B. ĐÃ ĐÓNG từ trước — đừng dò lại

Rà bằng cách đọc mã ngày **2026-09-15**, trừ dòng ghi rõ nguồn khác.

### Phân quyền & truy cập dữ liệu

- [x] Trình duyệt **không** gọi thẳng PostgREST — `grep -rn "/rest/v1/"` ra **rỗng**.
- [x] `anon`/`authenticated` không còn quyền trên bảng nào —
      `changelogs/RC01/schema/dqvinh_008_grants.sql`; đo bằng curl ở audit 2026-09-10.
- [x] PATCH thiệp: bắt buộc đăng nhập + `user_id` khớp — `wedding-admin/index.ts`, khối
      "Phân quyền sửa thiệp".
- [x] DELETE thiệp: chủ thiệp hoặc admin; thiệp vô chủ chỉ admin xoá được.
- [x] GET `?id=` phải là chủ thiệp; `?slug=` là đường công khai DUY NHẤT trả trọn thiệp.
      Đường công khai LIỆT KÊ thiệp duy nhất là `resource=public-showcase` (mục "Thiệp của
      khách" ở trang chủ): chỉ thiệp khách ĐỒNG Ý (`showcase_consent`, chốt ở màn thanh toán,
      sau đó chỉ admin-support đổi; trang ĐẦU cache 1 ngày ở KV của `wedding-cache-proxy`, key
      `showcase:page0` — khách rút đồng ý thì phải xoá tay key đó, không thì thẻ còn tới hết
      hạn) + đã thanh toán + đang xuất bản + chưa hết hạn gói, và chỉ
      slug, tên cô dâu chú rể, mẫu, ngày cưới, ảnh bìa — thêm cột vào `select` đó là lộ ra web.
      Thẻ mở `/<slug>` (bản nhà trai) nên người xem thấy TRỌN thiệp: lời giải thích cho khách
      ở màn thanh toán/admin-support phải nói đúng điều đó.
- [x] Allowlist field khách được sửa — `CUSTOMER_EDITABLE_FIELDS`.
- [x] GET công khai không trả field thanh toán (`expires_at`/`payment_status` lấy để XÉT rồi
      `delete` khỏi response).
- [x] Quản lý khách mời: JWT + kiểm quyền ở mọi nhánh — `authorize` /
      `denyIfNotAllowedGuests` của `guest-handler`. Được vào: chủ thiệp, hoặc THÀNH VIÊN
      (`wedding_members`, RC02/schema/dqvinh_006) khớp email ĐÃ XÁC MINH (`email_confirmed_at`
      — khớp email chưa xác minh là ai đăng ký trước bằng email cô dâu cũng vào được), không
      áp cho gói Miễn phí, và chỉ trong `side` được giao (`denySide`, kể cả thao tác theo id
      khách). Mời/gỡ/xem thành viên chỉ chủ thiệp. Đọc quyền hỏng là 500, không đoán.
- [x] `deleted_images` chỉ xoá được ảnh THUỘC thiệp đó, đối chiếu qua
      `_shared/wedding-images.ts`.
- [x] Admin token so bằng `timingSafeEqual`, chỉ đọc từ header (không còn `?token=`) — cả ba
      function (`guest-handler` bổ sung ở A12a).
- [x] `admin/` không lọt vào bản publish — chốt là `assets.directory = "./dist"`.
- [x] `CONFIG.cloudflare.purgeSecret` bị REDACT thành `null` trong `dist/core/config.js`.
- [x] Không có file secret nào bị commit.

### Kho ảnh (Storage)

- [x] Tên file **không** chứa `wedding_id` — thư mục là `w/<storage_key>/`, mã ngẫu nhiên riêng
      (`core/bl/image-bl.js`). Audit 2026-09-10 #2.
- [x] PATCH `wedding-admin` chỉ nhận ảnh MỚI nằm trong thư mục của chính thiệp, `deleted_images`
      chỉ xoá ảnh hàng đang trỏ tới trong thư mục đó — trước đây chép tên file thiệp khác (thấy
      công khai) vào album rồi gửi `deleted_images` là xoá được ảnh của người ta.
- [x] Tab "Dọn dữ liệu" (`wedding-admin` `resource=cleanup`) cần mã admin; mọi lệnh xoá quét lại
      ở server, truy vấn kiểm hỏng là dừng (fail-closed). Bảng tiền chỉ báo cáo, không xoá.
- [x] Policy `storage.objects`: chỉ `insert` + `select` bó theo `owner_id` cho
      `authenticated`; không cấp `delete`/`update` cho ai —
      `changelogs/RC01/manual/dqvinh_001_storage_policies.sql`. Giữ `select` là BẮT BUỘC
      (`insert … returning`), đừng "dọn" nó đi.
- [x] Client không có hàm xoá file — `core/dal/storage-dal.js` cố ý không có `deleteFile`.
- [x] Upload dùng `upsert: false` → không ghi đè file người khác.
- [x] Chưa đăng nhập thì không upload — `invitation-setup/js/12-uploads.js`.

### Thanh toán

- [x] Giá lấy từ bảng `template_pricing` trong DB, KHÔNG từ client.
- [x] Webhook đối chiếu số tiền với `payment_amount` do backend ghi.
- [x] Mã giảm 100% (đơn 0đ) bắt buộc `uid:` từ JWT, không nhận email gõ tay.
- [x] `used_count` và `code` không sửa tay được qua PATCH admin.
- [x] Mã đã có đơn chốt thì chỉ TẮT được, không xoá.
- [x] Đơn mua thêm khách (`payment-handler/create-guest-addon`): chỉ CHỦ thiệp (JWT), bên phải nằm
  trong `addonSides`, tiền = số gói × `GUEST_ADDON.price` tính ở server; webhook đối chiếu
  `guest_addons.amount` và chỉ chuyển từ `pending` (gửi lặp không cộng chỗ hai lần).

### XSS đã chặn đúng từ trước

- [x] Lời chúc khách mời (tên + nội dung) đi qua `escapeHtml` —
      `core/helpers/wishes-helper.js`.
- [x] `setText()` dùng `textContent`, không phải `innerHTML` — `core/utils.js`.
- [x] Khối văn bản / preset / thành phần trong `theme_setting` dựng bằng `createElement` +
      `textContent` — `core/helpers/theme-setting-helper.js`.
- [x] Vị trí/kích thước thành phần gán qua CSSOM (`node.style.left = …`).
- [x] Gradient chữ tuỳ chỉnh đi qua `_cxSafeColor()` trước khi vào chuỗi style.
- [x] `extractMapEmbedUrl` giải mã HTML entity bằng `textarea.innerHTML` — đúng, đó là ngữ
      cảnh RCDATA nên script không chạy.
- [x] `05-theme-panel.js` kiểm `ev.source !== iframe.contentWindow`; `gift-box-helper.js` và
      `preview-focus-helper.js` kiểm `ev.source !== window.parent`.

### Khác

- [x] Rate limit AI theo user/ngày, và theo IP + mã thiết bị với khách chưa đăng nhập
      (cách lấy IP vá ở A10; phép đếm dùng chung ở `_shared/ai-rate-limit.ts`).
- [x] API key Gemini chỉ đọc từ secret, không bao giờ log URL.
- [x] Axiom rút gọn `id` còn 8 ký tự trong log.
- [x] Version CDN đã pin hết, không còn `@latest` (SRI bổ sung ở A14).
- [x] Giới hạn số lượng: 10 ảnh album / 10 mốc lịch trình / 10 mốc chuyện tình; 100 khách mỗi
      bên, 3 lời chúc mỗi khách.
- [x] `?id=` không còn được coi là bí mật — nguyên tắc rút ra ở audit 2026-09-10.

---

## C. Bất biến — kiểm mỗi khi viết code mới

Đây là những luật mà VI PHẠM là sinh ra đúng các lỗ hổng ở mục A. Thêm tính năng thì chạy qua
danh sách này, đừng chờ đợt rà sau.

- [ ] **Ghép chuỗi vào `innerHTML`** → giá trị từ DB/người dùng phải qua `escapeHtml()`,
      **kể cả trong `src=""`, `style=""`, `href=""`**. Ảnh dùng `cxImgSrc()`, điểm lấy nét
      dùng `cxFocal()` (cả hai ở `core/utils.js`). Đây là chỗ đã thủng 4 lần (A3).
- [ ] **Gán `el.src` / `el.href` / `iframe.src`** từ dữ liệu người dùng → allowlist host.
      `javascript:` là XSS, `https://` lạ là phishing (A4).
- [ ] **Worker/Edge Function trỏ về một project Supabase** → đích (URL, khoá) phải lấy từ
      biến môi trường và **không được có giá trị mặc định**, kể cả worker hiện chỉ có MỘT bản.
      Mặc định trỏ vào một môi trường cụ thể thì bản kia quên khai `[vars]` sẽ im lặng đọc/ghi
      nhầm DB — với `payos-webhook-proxy` là webhook tiền của kênh này rơi vào project kia,
      không gì báo. Thiếu cấu hình thì phải hỏng TO (500 + log), đừng lùi về mặc định.
      Đã rà: `payos-webhook-proxy` (SUPABASE_FUNCTION_URL), `wedding-image-proxy`
      (STORAGE_BASE_URL), `wedding-cache-proxy` (SUPABASE_EDGE_URL), `templates-cache`
      (EDGE_URL, secret), `ai-chat` (TEMPLATES_CACHE_URL — thiếu thì đọc thẳng DB project mình).
- [ ] **Worker cache của hai môi trường phải có KV / cache namespace RIÊNG.** Cache key chỉ gồm
      slug (`buildCacheKey` ở `wedding-cache-proxy.js`), nên dùng chung namespace là thiệp staging
      và thiệp thật đè lên nhau — khách production nhận về dữ liệu test, không gì báo.
- [ ] **Thêm `addEventListener("message")`** → kiểm `ev.source` NGAY dòng đầu, trước khi đọc
      `ev.data` (A8).
- [ ] **Thêm endpoint Edge Function nhận `id`/`manage_id`** → kiểm JWT + `user_id`. `id` là
      ĐỊNH DANH, không phải quyền (A2).
- [ ] **Thêm cột `weddings` khách sửa được** → khai vào `CUSTOMER_EDITABLE_FIELDS`; nếu là
      cột ảnh thì khai thêm ở `_shared/wedding-images.ts` (thiếu là file nằm lại bucket vĩnh
      viễn) và ở `IMAGE_FIELDS` (thiếu là tráo được QR ngân hàng).
- [ ] **Thêm cột JSONB khách sửa được** → viết hàm `clean*()` cùng kiểu `cleanLoveStory`.
      Kiểm ĐỘ DÀI mảng là không đủ (A3).
- [ ] **Thêm tham số người dùng vào truy vấn Supabase** → `.eq()` chứ không `.ilike()`; buộc
      dùng `ilike` thì escape `%` và `_` (A5).
- [ ] **Thêm cache (Worker/KV)** → key phải gồm MỌI thứ ảnh hưởng tới quyền xem. Response chỉ
      chủ sở hữu đọc được thì **không cache** (A7).
- [ ] **Thêm script từ CDN** → pin version + `integrity` + `crossorigin` (A14).
- [ ] **Gọi `showToast(...)`** → nó gán `innerHTML`: mọi chuỗi từ server/người dùng/tên tệp
      ghép vào phải qua `escapeHtml()` (A27).
- [ ] **Gửi dữ liệu người dùng cho AI** → kiểm ở server TRƯỚC khi trừ lượt: kích thước, loại
      (byte đầu, không tin `mime`), và thứ quyết định số token (số trang, số tệp) — tính hạn mức
      theo đúng chi phí (`cost`), không theo số request (A24–A26).
- [ ] **Thêm tool cho XuXi đọc dữ liệu của khách** (`supabase/functions/ai-chat/tools.ts`) →
      quyền phải nằm TRONG truy vấn (chủ: `user_id`; thành viên: `wedding_members` theo email,
      chỉ bên được giao — qua `access()`), không nhận id/slug tuỳ ý từ model (chỉ mã `w1`… hoặc
      `current` đã kiểm), lọc theo vai trò ở SERVER trước khi tới model. Chữ do khách mời viết
      (tên, lời nhắn, lời chúc) là đường prompt injection: CHỈ `get_guest_list` trả nó, chỉ khai ở
      node `qa` (không có tool ghi), đã gỡ ký tự điều khiển + cắt ngắn + gắn nhãn "DỮ LIỆU", và lượt
      đã đọc nó không chuyển node được (`chat.switch_after_guest_list`). Đừng khai tool này cho
      collect/edit — ở đó `reply` ghi thẳng vào thiệp. Đã rà 2026-12-02: `list_my_weddings`,
      `get_wedding_status`, `get_upgrade_quote`, `get_guest_list`. 2026-12-03: `get_wedding_info`
      (chỉ chủ, số tài khoản chỉ 4 số cuối) + tool HÀNH ĐỘNG không ghi DB, chỉ để lại `env.out`
      cho client: `show_button` (đường dẫn dựng ở server, client lọc lại bằng `safeHref` — chỉ
      đường dẫn trong site, cấm `//` và `/\`), `propose_guests` (thẻ nháp; ghi CHỈ khi khách bấm
      Xác nhận, qua `guest-handler` import nên quyền + trần + bỏ trùng giữ nguyên), `set_palette`
      (chỉ trang Thiết lập, bị chặn trong lượt đã đọc `get_guest_list`). Trong chat KHÔNG có sửa /
      xoá khách hay xoá gì khác — đừng thêm tool đó.
- [ ] **Thêm host/miền mới** → khai vào `ALLOWED_ORIGINS` của **ba** function
      (`_shared/ai-provider.ts`, `wedding-admin`, `guest-handler`), `ALLOWED_BASE_URLS` của
      `payment-handler`, `ALLOWED_IMAGE_HOSTS` của `wedding-admin`, và `connect-src` của CSP
      trong `_headers`.
- [ ] **Sửa Edge Function** → deploy CẢ HAI project (`npm run deploy:functions:all`).
- [ ] **Thêm file/thư mục ở gốc repo** → khai vào `INCLUDE` của `scripts/deploy-public.mjs`,
      không thì không ra web mà chẳng có gì báo.

---

## D. Lệnh dò nhanh

Chạy lại được, dùng để kiểm một LỚP thay vì đọc từng file. Tính tới 2026-09-16 cả bốn lệnh
đầu đều ra rỗng.

```bash
# Có ai gọi thẳng PostgREST từ trình duyệt không
grep -rn "/rest/v1/" --include=*.js core/ js/ invitation-setup/ my-invitations/ checkout/ public/ admin/

# Nội suy vào thuộc tính HTML mà không escape (nguồn của A3)
grep -rn 'src="\${\|style="\${\|href="\${' --include=*.js core/ public/themes/ js/ invitation-setup/ my-invitations/ \
  | grep -v 'cxImgSrc\|cxFocal\|escapeHtml\|esc(\|escAttr\|_escHtml'

# Listener postMessage thiếu kiểm nguồn (nguồn của A8)
grep -rn -A3 'addEventListener("message"' --include=*.js core/ js/ invitation-setup/ public/

# Script bên thứ ba thiếu SRI (nguồn của A14)
for f in $(git ls-files '*.html' | grep -v dist/); do
  grep -o '<script[^>]*src="https://[^"]*"[^>]*>' "$f" | grep -v cuoixinh.com | grep -v integrity | sed "s|^|$f  |"
done

# Cú pháp toàn bộ Edge Function (không cần cài Deno)
node -e "const{transform}=require('sucrase'),fs=require('fs');for(const f of process.argv.slice(1)){try{transform(fs.readFileSync(f,'utf8'),{transforms:['typescript'],filePath:f})}catch(e){console.log('LỖI',f,e.message.split('\n')[0])}}" supabase/functions/*/index.ts supabase/functions/_shared/*.ts

# Secret lọt vào bản publish (script deploy tự chặn, đây là kiểm chéo)
grep -rniE "service_role|sbp_[0-9a-f]{40}|sb_secret_" dist/ | head
```

Đo trên **API production** (không phải repo): xem các lệnh curl trong
[security-audit-2026-09.md](security-audit-2026-09.md).

---

## E. Chỉ làm được ngoài repo (Dashboard)

- [x] **A16.** Bucket `wedding-images`: đặt `allowed_mime_types` (jpeg/png/webp/gif/avif) và
      `file_size_limit`. Client đã chặn nhưng gọi API trực tiếp thì bỏ qua được.
- [ ] **A12c.** Rate limit cho `guest-handler` (`action=rsvp|wish`), `?resource=promo`,
      `?resource=youtube-search` và `wedding-admin` — Rules của Cloudflare chỉ có tác dụng khi
      API đã đi qua worker/miền của mình (xem A12c ở mục A).
- [ ] **A20.** Đặt `CLEANUP_SECRET_TOKEN` (khác `ADMIN_SECRET_TOKEN`) ở cả hai project, rồi
      cập nhật Vault `cleanup_token` mà pg_cron dùng. Chưa đặt thì vẫn chạy bằng mã admin.
- [ ] Job `cx-cleanup-weddings` đã schedule trên **cả hai** project:
      `select * from cron.job where jobname = 'cx-cleanup-weddings';`
- [ ] Bảng Storage → Policies đúng như `dqvinh_001_storage_policies.sql` mô tả. Đọc kỹ cột
      **APPLIED TO**: `public` trong Postgres nghĩa là MỌI role, gồm cả `anon` — chỗ này từng
      bị đọc nhầm một lần, xem audit 2026-09-10.
- [x] ~~`PAYOS_ENFORCE_SIGNATURE`~~ — **không còn dùng.** A1 bỏ hẳn cờ này; xoá khỏi secret
      của cả hai project cho gọn (để lại cũng vô hại, mã không đọc tới).

---

## F. Việc phải làm để bản vá có hiệu lực

Mã đã sạch nhưng **production vẫn chạy bản cũ**. Thứ tự bắt buộc: SQL → Edge Function → web,
làm trọn trên staging trước rồi lặp lại y hệt trên production.

- [ ] **1. Edge Function, CẢ HAI project.** `npm run deploy:functions:all`
      Đợt này đụng: `payos-webhook`, `payment-handler`, `wedding-admin`, `guest-handler`,
      `cleanup-weddings`, `ai-invitation`, `ai-chat`. (Không có thay đổi SQL.)
- [ ] **2. Cloudflare Worker** (deploy tay từ `cloudflare-worker/`):
      `wedding-cache-proxy` và `image-proxy`.
- [ ] **3. Web.** `CX_VERSION` đã bump sang `2026.09.16-1` → `npm run production`.
- [ ] **4. Kiểm sau deploy:**
      - Thanh toán thật một đơn trên staging → thiệp mở khoá; xem Axiom có
        `payos.signature_mismatch` không (có = lớp 1 vẫn lệch, lúc đó đang sống nhờ lớp 2).
      - Thử POST webhook giả (orderCode thật, chữ ký sai) → phải ăn **401**.
      - Lưu thiệp có ảnh + mốc chuyện tình + bản đồ → không mất dữ liệu, ảnh vẫn hiện.
      - Mở thiệp công khai bằng trình duyệt ẩn danh → chạy bình thường, Console không báo CSP
        chặn nhầm thứ gì.
      - `curl -sI https://cuoixinh.com | grep -i "content-security\|x-frame"` → phải thấy
        header. Không thấy = Workers Assets không đọc `_headers`, khi đó phải chuyển sang đặt
        header bằng Transform Rules trên Cloudflare.
