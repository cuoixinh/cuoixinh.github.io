# CuoiXinh — Wedding Invitation Platform

Website tạo thiệp cưới online. Vanilla JS (không framework), kiến trúc 3-layer.
Ngôn ngữ làm việc: **tiếng Việt**.

> **Phạm vi file này:** tóm tắt luồng project + các ràng buộc mà làm sai là hỏng/mất
> dữ liệu. KHÔNG phải lịch sử thay đổi, không chép lại chi tiết triển khai (thứ đó
> để ở comment cạnh code). Thay đổi thường chỉ sửa câu đang sai, không thêm mục mới.

**Stack:** Vanilla JS + Tailwind (build CLI) · Supabase (Postgres/Storage/Edge Functions) ·
PayOS · Cloudflare Pages + Workers.

**Đụng tới bảo mật thì đọc `docs/security-checklist.md` TRƯỚC** — file đó ghi hạng mục nào đã
rà và đang đúng (kèm chốt nằm ở đâu), hạng mục nào còn hở, nên không phải dò lại từ đầu. Vá
hay phát hiện thêm thì cập nhật đúng dòng ở đó.

## Chạy local

```bash
npm install
npm run build                  # build 2 file CSS
npm run dev                    # http://localhost:5500 — dữ liệu STAGING
```

Sửa CSS thì `npm run watch:css` (ứng dụng) hoặc `npm run watch:themes` (thiệp).

`npm run dev` (`scripts/dev-server.mjs`) nối `core/config.staging.js` vào cuối
`core/config.js` lúc trả file — đúng cách build dựng bản staging, nên **mã vẫn không có
chỗ nào rẽ nhánh theo môi trường**. Muốn đụng dữ liệu thật thì `npm run dev --
--env=production`. **Mở bằng Live Server / `python -m http.server` là KHÔNG qua server
này → rơi về production**; cổng in ra lúc khởi động mới là cổng chạy staging.
Server tự tải lại trang khi file đổi (`-- --no-reload` để tắt) và dựng link thiệp `/<slug>`
giống worker production (lùi về `404.html` khi không dựng được); còn lại local vẫn dùng full
URL (`/admin/index.html`).

## Cấu trúc

```
index.html               Landing page
router.html, 404.html    Clean URL routing (production)
admin/                   Trang admin (cần ADMIN_SECRET_TOKEN)
my-invitations/          "Quản lý thiệp cưới" — lưới thẻ thiệp của khách + menu tài khoản
guest-list/              "Khách mời" — chọn thiệp đã xuất bản rồi sang invitation-setup/guests/
invitation-setup/        Trình tạo/chỉnh thiệp — index.html (vỏ) + loader.js + partials/ + js/
public/themes/           Các theme thiệp (romantic-gold, vintage-forest, basic-gold…)
core/                    Dùng chung: dal/ · bl/ · components/ · helpers/ · x-*.js (web components)
styles/                  Nguồn `_*.css` + 2 bản build (xem mục CSS)
assets/background/       Ảnh nền WebP do tab "Ảnh nền" của admin chụp ra
supabase/functions/      Edge Functions
changelogs/              Lịch sử thay đổi DB
cloudflare-worker/       Workers proxy/cache
hinh-nen-led/            "Nền sân khấu" — mẫu màn chờ chiếu lặp lên LED sân khấu, tải video/ảnh (vẽ bằng bộ vẽ của tao-slide/)
tao-slide/               "Tạo Slide" — công cụ NỘI BỘ dựng slide trình chiếu cho khách (mẫu ở templates/, bộ vẽ canvas ở engine/)
mau-slide/               "Mẫu Slide" — trang quảng cáo: video YouTube khung ngang từng mẫu slide (mã ở `youtube` của tao-slide/templates.js) + nút "Đặt làm ngay" (mở Messenger)
poster/                  "Ảnh TikTok" — loạt ảnh ghép lời lên ảnh cưới để đăng bài nhiều ảnh (canvas riêng, không dùng bộ vẽ slide)
cloudflare-media/        Kho nhạc thư viện của Tạo Slide (Worker file tĩnh ở tài khoản Cloudflare phụ, cuoixinh-media.cx-music.workers.dev) — file nhạc KHÔNG vào git
worker/                  Worker của site chính — trả trang thiệp tại /<slug> + thẻ og:*
```

**3-layer:** UI (render + events) → **BL** (validate, transform, rules) → **DAL** (query DB, API).
Không gọi thẳng UI → DAL khi có logic nghiệp vụ.

## Quy tắc bắt buộc

### Comment

- Nói **chức năng** (khối này làm gì, dùng ở đâu, ràng buộc khi dùng). **Không viết nhật ký
  thay đổi** ("trước đây…", "sửa X thành Y") — đó là việc của git log.
- Ngắn: đầu file ≤ 5 dòng, trước hàm 1–3 dòng. Không kẻ khung `====`, không lặp lại điều
  tên hàm/biến đã nói. Bỏ JSDoc chỉ liệt kê tham số hiển nhiên.
- Ràng buộc dễ vấp (thứ tự nạp, phải gọi cleanup, purge Tailwind…) ghi **một câu** tại chỗ.

### CSS

- Mặc định dùng **Tailwind utility class**. Không còn Play CDN →
  **sửa CSS xong phải `npm run build` và commit cả file build**.
- **Hai bản build riêng, không gộp được** (cùng tên màu nhưng khác giá trị):

  | Build    | Config                      | Nguồn → Kết quả                  | Trang dùng                                                                   |
  | -------- | --------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
  | Ứng dụng | `tailwind.config.js`        | `tailwind-src.css` → `build.css` | `index`, `admin/`, `invitation-setup/`, `my-invitations/`, `guest-list/`, `theme-template/`, `tao-slide/` |
  | Thiệp    | `tailwind.themes.config.js` | `themes-src.css` → `themes.css`  | `public/themes/*`, `tao-slide/templates/*`                                  |

- Thêm thư mục/trang mới → **thêm vào `content`** của config tương ứng, không thì bị purge.
- **Không ghép tên class từ chuỗi** (`` `bg-${c}` ``) — purge quét văn bản thô.
- CSS thủ công để ở `styles/_*.css` **top-level, không bọc `@layer`** (bị purge). `@import`
  chỉ chạy khi nằm đầu file. `@keyframes` đặt tên có tiền tố `cx-`.
- **Font tự host khai TẬP TRUNG ở `styles/_fonts.css`** (vào cả hai bản build) — thêm font
  chỉ bỏ file vào `assets/fonts/` rồi thêm một khối `@font-face`, tên họ = tên file viết hoa
  đầu từ (`moon-light.woff2` → `MoonLight`). Khai thừa không tốn gì: trình duyệt chỉ tải font
  được dùng tới.
- **Tránh `:not()` và `@apply hidden`** trong CSS thủ công: cssnano gộp/tráo đối số `:not()`
  thành rule rác LUÔN KHỚP (bản build khác hẳn bản nguồn, soi `styles/build.css` mới thấy).
  Cần loại trừ thì cho JS đặt một cờ class rồi nhắm theo cờ đó.
- Giá trị tuỳ chỉnh: dùng **`px`**, bội số của **4**.

### Database (Supabase)

- **Trình duyệt KHÔNG bao giờ gọi thẳng PostgREST (`/rest/v1/`).** Mọi đọc/ghi dữ liệu
  đi qua Edge Function; role `anon` và `authenticated` không còn quyền trên bảng nào
  (xem `changelogs/RC01/schema/dqvinh_008_grants.sql`), nên thêm một lệnh gọi thẳng là nhận mảng rỗng chứ không phải lỗi —
  im lặng, rất khó thấy. Ngoại lệ đúng hai chỗ, đều KHÔNG phải SQL: `/auth/v1/` (đăng
  nhập, qua `core/auth.js`) và upload ảnh lên Storage (`core/dal/storage-dal.js`).
  Worker ở `cloudflare-worker/` cũng theo luật này — chúng cache lại phản hồi của Edge
  Function, không tự truy vấn bảng.
- **MCP chỉ để ĐỌC** (project STAGING `gmtnoxdwoumbtdmqmisk`). Dùng `list_tables`/`execute_sql` để
  biết schema thật — changelogs là lịch sử, không phải nguồn sự thật.
- **Không sửa DB qua MCP.** Mọi thay đổi schema → script SQL **idempotent** trong
  `changelogs/RC<NN>/{schema,data,manual}/dqvinh_<số 3 chữ số>_<tên>.sql` (số để sort chữ
  ra đúng thứ tự chạy), người dùng tự chạy ở Dashboard trên cả hai project.
- **Luôn ghi vào thư mục `RC<NN>/` có SỐ LỚN NHẤT** — đừng chọn theo tên cứng. Mở một
  thư mục RC mới là việc của người dùng, và lúc đó tức là chốt BASELINE: mọi RC nhỏ hơn
  ĐÓNG BĂNG, không sửa file nào trong đó nữa. Trong RC đang mở, mỗi thay đổi là file MỚI
  chỉ chứa phần chênh, không sửa ngược file đã chạy trên production.
- **Đã phát hành — production có dữ liệu khách thật.** Không bao giờ chạy
  `dqvinh_000_reset.sql` trên production. Thay đổi phải giữ dữ liệu cũ: thêm
  cột có default/backfill thay vì drop-tạo lại, đổi tên/xoá cột là breaking (Edge Function
  cũ vẫn đọc tên cũ cho tới khi deploy xong) — và thiệp đã xuất bản phải vẫn mở được.
- **Deploy Edge Function — môi trường chọn bằng CỜ:** `npm run deploy:functions:staging`,
  `npm run deploy:functions` (production), `npm run deploy:functions:all` (cả hai, staging
  trước). Thêm `-- <tên>` để chỉ đẩy vài function. Đừng bày cú pháp `VAR=x npm run …`: nó
  chỉ chạy ở bash, gõ trên PowerShell là lỗi cú pháp mà rất dễ tưởng đã đẩy lên staging.
  Đừng bày `npx supabase functions deploy` trần: repo không có `supabase/config.toml`
  nên cờ `verify_jwt` phải truyền tay, mà nguồn sự thật của cờ đó là hai danh sách trong
  `scripts/deploy-functions.sh` — thiếu `--no-verify-jwt` là gateway chặn function trước
  khi vào code. Thêm function mới thì thêm tên vào đúng một danh sách.
- **Deploy Cloudflare Worker — cũng chọn bằng CỜ:** `npm run deploy:workers:staging`,
  `npm run deploy:workers` (production), `npm run deploy:workers:all`. Thêm `-- <tên>`
  (`webhook` · `image` · `templates` · `cache`) để đẩy vài cái, `-- --dry-run` để build thử.
  Danh sách worker ↔ file `.toml` của từng môi trường là ba dãy ở `scripts/deploy-workers.sh`,
  thêm worker mới phải thêm vào cả ba. Hai điều dễ mất dữ liệu: `[vars]` trong `.toml` **ghi đè**
  biến đặt tay trên Dashboard mỗi lần deploy (secret thì không), và wrangler đọc **file trên máy**
  chứ không qua git. Lùi lại: `wrangler rollback --config <file>`.

### Log Edge Function (Axiom)

**Mọi nhánh lỗi trong `supabase/functions/` phải gọi `log.*`** (`_shared/axiom.ts`, lấy qua
`withAxiom('<tên function>', async (req, log) => …)`). Logger in ra console luôn nên
`log.error` thay được `console.error` chứ không phải thêm việc — **đừng dùng `console.error`
nữa**, nó chỉ nằm trong log Supabase và không ai đi soi.

- **Không bao giờ để một `error` của truy vấn trôi qua.** Mọi `const { data, error } = await
  supabase…` phải xử lý `error` ngay dòng sau; nhiều truy vấn chạy `Promise.all` thì kiểm
  **TẤT CẢ**, không chỉ cái đầu. Bỏ sót không ra lỗi: hàm vẫn trả 200 với dữ liệu thiếu
  (giá `null`, danh sách rỗng, số đếm 0) — kiểu hỏng khó thấy nhất, và Cloudflare còn cache
  lại bản thiếu đó.
- **Truy vấn phục vụ một phép kiểm thì hỏng là DỪNG (fail-closed)**, đừng chạy tiếp với giá
  trị mặc định: đếm khách mời hỏng mà coi như 0 là mất trần, đọc "mã đã dùng" hỏng mà coi
  như rỗng là xoá nhầm. Chỗ nào cố ý fail-open (hạn mức AI) thì phải `log.error` — mở giới
  hạn mà im lặng thì nhìn từ ngoài mọi thứ vẫn bình thường.
- Hàm nhỏ tách riêng thì **nhận `log` làm tham số** (xem `confirmWithPayOS`,
  `enforceRateLimit`); đừng để nguyên một nhánh không có logger rồi bỏ qua.
- Tên sự kiện `miền.việc_thất_bại` (`payment.upsert_failed`, `guest.db_failed`), kèm id tra
  ngược được (`order_id`, `manage_id`, `slug`) + `code`/`message` của Postgres. **Không log
  dữ liệu nhạy cảm** (token thanh toán, chữ ký webhook, key AI).
- 4xx do người gọi sai (thiếu trường, sai quyền) thì `log.warn` hoặc không log — chỉ 5xx và
  các ca "âm thầm sai" mới `log.error`, để Axiom còn đọc được.

### `invitation-setup` — trang nạp DOM động

`loader.js` fetch `partials/*.html` rồi mới chèn script trong `js/`. Hệ quả:

- Thêm file JS → đăng ký vào `SCRIPTS` **đúng thứ tự**; thêm màn → partial + thẻ mount +
  mục trong `PARTIALS`. Chỉ tham chiếu được thứ khai ở file nạp trước hoặc cùng file.
- **Không dùng `DOMContentLoaded`** — dùng `window.__cxOnReady(fn)`. File trong `core/` cần
  nhánh dự phòng: `__cxOnReady` → `readyState` → gọi thẳng.

**Form đi theo BƯỚC** (`js/20-steps.js`): mỗi group là một bước, chỉ bước đang mở bỏ
`.hidden` — ô của bước khác vẫn trong DOM nên `FormData`/autosave không đổi. Chỉ ô
`[required]` mới CHẶN "Tiếp theo". **Thêm một bước phải sửa 3 chỗ**: file trong `steps/`,
`STEP_PARTIALS` + thẻ mount, và `CX_STEPS` (`id` trùng `data-step`). Mẫu thiệp bỏ hẳn
một mục thì khai `CX_THEME.skipSteps` (vd `["family"]`) — `js/25-theme-decl.js` nạp
`index.js` của mẫu trong iframe rỗng để đọc bản khai rồi phát `cx-theme-decl`, thanh bước
tự vẽ lại; **đừng dựng danh sách tên mẫu trong trang Thiết lập**. `#step-head` (bước
đang mở + vạch tiến độ) và `#step-nav` (Lùi/Tiếp) là hai thanh DÍNH (`sticky`) đầu/đáy
`#setup-scroll`, ngoài `<form>` — đừng trả `#step-nav` về nút nổi `fixed`: nó đè lên ô nhập.
Chip các bước nằm trong ngăn THU của `#step-head` (bấm dòng bước mới mở, `cxStepBarToggle`).

**Vỏ trang** (`js/21-shell.js`) là **app shell: trang KHÔNG cuộn**. Ba thẻ nổi cùng khổ
(`max-w-4xl`) xếp dọc màn: thanh trên `#setup-topcard` · vùng nội dung `#setup-scroll` ·
navbar `#nav-card` — vỏ ngoài của cả ba chỉ trong suốt, đừng trả nền về cho nó. Chỉ
`#setup-scroll` cuộn, chiều cao = `--vh × 100 − --cx-top-h − --nav-h − 32px` (khoá px bằng `vh-lock.js`, đừng trả về `dvh`: bàn phím ảo bung là đẩy navbar lên) (hai biến do
`_cxSyncTopHeight` và `_syncNavHeight` đo, 32px là `my-4` của chính thẻ — đổi lề phải đổi
cả công thức). Muốn đưa phần tử vào tầm nhìn thì
`scrollIntoView` (tự tìm khung cuộn gần nhất) — **đừng dùng `window.scrollTo` /
`documentElement.scrollTop`**, trang không cuộn nên vô tác dụng. Phần tử trong khung cuộn
LỒNG (chip ở dải cuộn ngang của thanh bước…) thì tự đặt `scrollLeft/scrollTop` cho đúng khung:
`scrollIntoView` cuộn lây cả khung cha, kéo cả khung nội dung đi theo.

Navbar dưới **fill động** (`cxNavReflow`): các mục khai ở `CX_NAV_ITEMS` đứng thẳng ở
`#nav-slots` khi còn chỗ, hết chỗ mới lùi dần vào popover `#nav-more-pop` (mục cuối lùi
trước); popover rỗng thì ẩn luôn nút "Tùy chọn" (`#nav-more-wrap`). Cấu hình `pin: true` nên
không bao giờ lùi. Cùng MỘT phần tử dùng cho hai chỗ, **hình dạng do cha quyết định** (xem
`.cx-navitem`) — đừng đổi class theo vị trí ở JS. Mục khuất trong popover thì trạng thái đang
mở + dấu * dội lên `#nav-more` (`_syncNavItemState` ở `js/04-nav-tabs.js`); popover neo và
kẹp theo `#nav-card` chứ không theo bề ngang màn hình.

Từ `sm` trở lên **mọi tab trong navbar đều khổ CỐ ĐỊNH** (riêng "Lưu nháp"/"Xuất bản" ôm theo
chữ — đổi nhãn là phải `cxNavReflow()`), chỗ thừa dồn hết vào `ml-auto` của
`#nav-actions` → dãy tab sát trái, hai nút hành động sát phải; cho một ô `flex-1` là cả
hàng lệch. Phép đo chỗ trống dựa vào bề ngang tối thiểu của hàng, nên nhãn phải
`whitespace-nowrap` và ô nào cũng phải có khổ khai sẵn. Ẩn/hiện một nút trong navbar là đổi
chỗ trống → gọi lại `cxNavReflow()`.

**Tab Giao diện là một PHIÊN** (`js/27-theme-session.js`): chỉ "Hoàn tất" mới chốt, rời
tab mà còn thay đổi thì hỏi Lưu lại / Huỷ (Huỷ trả `_themeSetting` về bản đã chốt). Dưới
`md` phiên giấu navbar và đẩy một mốc lịch sử để nút Back là lối thoát tab. Nên mọi đường
đổi tab phải qua `switchTab()`/`openGuestsPage()` (chỗ gác), và khung thiệp của tab nạp
bằng `_cxFrameLoad` — gán thẳng `iframe.src` là thêm mốc, Back lùi trang con thay vì thoát. Nút
Lịch sử (`js/28-theme-history.js`) dựng từ chính `theme_setting` (mẫu gốc = rỗng) cộng thay
đổi của lần chỉnh này, theo từng mục khai ở `_thItems` — thêm khoá mới vào `theme_setting`
phải khai ở đó, không thì lịch sử không thấy và không hoàn tác được. Khung của tab bỏ qua
màn bìa (`_cxSkipCover`); tab "Ảnh bìa" nhờ `cxCoverEdit(on)` (`wedding-helper.js`) hiện bìa
ĐỨNG YÊN để chỉnh bằng chính `text_overrides` — mẫu phải đặt bìa ở `#cover-screen`, không có thì tab tự ẩn.

**Xem trực tiếp** (`js/22-live-preview.js`): từ **820px** trở lên (iPad dựng đứng cũng có),
`#live-dock` là **dải cố định sát mép phải, NGOÀI vùng ứng dụng** — `<body>` chừa
`--cx-rail-w` nên thứ trong luồng tự hẹp lại, còn thứ `fixed` (navbar, `#step-nav`, các panel
toàn màn, `.ai-fab`) phải tự khai `right: var(--cx-rail-w)`, thiếu là tràn đè lên thiệp. Phần
dựng dải — và cả app shell ở trên — **khoá trong cờ `.cx-setup`** trên `<html>` của riêng
trang này: `build.css` dùng chung cho mọi trang, thiếu cờ là landing với my-invitations cũng
bị chừa lề phải và cấm cuộn. Dải CHỈ đi cùng tab Chỉnh sửa: tab khác đặt cờ `.cx-rail-off` (`_syncRail`) ép `--cx-rail-w` về 0
để panel chiếm trọn màn. Từ ngưỡng này cũng **không còn tab Xem trước** (nút ẩn,
`switchTab("preview")` tự về `edit`). Cập nhật bằng cách **tải lại iframe**, hẹn giờ từ
`_setDirty(true)` — mọi thay đổi đã đi qua đó nên đừng rải thêm listener, trừ ảnh (nằm ở
`pendingUploads`, ngoài `<form>`) phải tự gọi `cxLiveTouch()`. Thiệp dựng ở **khổ 390px như
máy thật** rồi thu bằng `--cx-scr-scale`. Cuộn tới phần đang chỉnh: gửi `{type:"cx-focus", key, field, text}`
(key = `data-step`; field/text = ô sửa GẦN NHẤT trong bước đang mở, thiệp dò đúng chuỗi đó
rồi mới lùi về đoán id, về đầu mục), `core/helpers/preview-focus-helper.js` trong thiệp lo phần còn lại.

**Khung điện thoại `.cx-phone`** dùng ở BA chỗ: dải xem trực tiếp, tab Xem trước
(`#cx-preview-stage`) và tab Giao diện (`#theme-preview-stage`) — mọi khổ màn, kể cả đang
xem trên điện thoại thật. Vì các khung cùng
nằm trong DOM, `--cx-ph-w`/`--cx-scr-scale` đặt **trên từng `.cx-phone`**, đừng đẩy lên
`:root`. Bề rộng dải là thuần CSS; còn hai tab kia phải đo bằng JS (`cxPreviewFit` /
`cxThemeFit`) theo
**ô nội dung** của khung chứa — `clientWidth/Height` tính cả padding, lấy thẳng là máy dính
sát mép. Khung CÒN vỏ máy có trần `CX_PHONE_MAX_W`: quá đó ô màn rộng hơn 390px, tức thiệp bị
phóng to hơn máy thật. Khung KHÔNG vỏ (tab Giao diện dưới `md`) thì ngược lại — ô màn
chính là màn điện thoại đang cầm nên không có trần, và thiệp dựng thẳng ở bề ngang đó với
tỉ lệ 1 (`native` của `_cxPhoneScreen`); ép về 390px là máy rộng hơn (16 Pro Max 440px)
thừa hai bên. Panel đang ẩn thì khổ bằng 0 nên `switchTab()` phải gọi lại phép đo **sau khi**
bỏ `.hidden`. **Máy giữ ĐÚNG TỈ LỆ ở mọi khổ màn** (thu cả hai chiều kiểu `contain`), trừ ĐÚNG một
ngoại lệ: **tab Giao diện dưới `md`** fit theo CHIỀU CAO — bề ngang lấy trọn chỗ trống (chỉ
chặn bởi `CX_PHONE_MAX_W`), cao lấy trọn khung (cờ `squashH` của `_cxPhoneFit`; từ `md` trở lên
thanh chỉnh là cột phải nên hết lý do méo). Tab Xem trước KHÔNG bao giờ méo — ở đó khung máy
chính là thứ cho thấy thiệp trông ra sao trên điện thoại. Chỗ méo đó cần ảnh
`iphone_mockup.svg` giữ `preserveAspectRatio="none"`, bỏ đi là SVG tự canh giữa theo tỉ lệ
gốc trong khi ô màn tính bằng % nên thiệp tràn ra ngoài viền. Dưới `md` thanh chỉnh của tab
Giao diện là tấm **nổi `absolute` đè đáy khung, cao theo nội dung, KHÔNG cuộn dọc** (chỉ thu
gọn/mở), mọi danh sách trong đó là **dải vuốt NGANG** — đừng trả nó về trong luồng: thu/mở sẽ
làm thiệp co giãn. Vào tab (kể cả F5) là mở sẵn tab đầu của dải (`CTRL_TABS[0]`), mọi khổ màn. Từ `md` nó nằm trong luồng, nên lúc kéo thẻ nhạc/khối văn bản trên thiệp chỉ được làm nó MỜ chứ
không dịch đi — bỏ chỗ của nó là máy đổi khổ giữa lúc kéo, toạ độ thả sẽ lệch. Cũng ở tab đó, thiệp bị THU NHỎ
trong khung → toạ độ thả thành phần
phải chia lại theo tỉ lệ (`_framePoint` ở `js/05-theme-panel.js`), lấy thẳng hiệu toạ độ màn
là rơi lệch.

**Chrome giả lập điện thoại (`core/helpers/phone-chrome.js`)** — thanh trạng thái + thanh
tiêu đề (quay lại · tên · menu ba chấm) — dùng chung cho CẢ khung ở đây lẫn khung xem thử
mẫu trên máy tính (`theme-boot.js`), mỗi nơi tự khai `title`/`back`/`items`; không khai
`back`/`items` thì nút đó thành ô chỉ để nhìn. Ô màn phải là **flex-column**: chrome ·
`.cx-pviewport` (khung thiệp) · `.cx-ppad` (dải trắng đáy, chừa thiệp khỏi vùng bo góc) —
chiều cao iframe đo theo `.cx-pviewport` chứ không theo cả ô màn.

### Phiên bản & cache

Host tĩnh sau Cloudflare, HTML cache 10 phút. Chống bản cũ bằng **`CX_VERSION` trong
`core/config.js`**: hai `loader.js` nối `?v=<version>` vào mọi URL partial/script chúng nạp.
(`_headers` chỉ có tác dụng sau khi đã chuyển hẳn sang Cloudflare Pages — xem
`docs/deploy-cloudflare-pages.md` §13.)

- **Deploy là đổi `CX_VERSION`**, nếu không người dùng có thể nhận bản TRỘN — partial mới
  đi với script cũ là trang vỡ, không phải chỉ trông cũ.
- `config.js` nạp ở **bước mồi** đầu `boot()`, không mang `?v=`; đừng thêm vào `SCRIPTS`
  (thành nạp hai lần). Cloudflare **phải** bypass cache `/core/config.js`.
- `CONFIG` khai bằng `const` → binding lexical toàn cục, **không phải `window.CONFIG`**.
- `<link rel=stylesheet>` cùng origin được `config.js` nạp lại kèm `?v=` (bản có dấu tải
  xong mới gỡ thẻ cũ) → đổi `CX_VERSION` là CSS cũng đi theo. Riêng `<script>` viết cứng
  trong HTML thì không cứu được (đã chạy trước rồi) — sửa xong phải Ctrl+F5.
- Ảnh chụp mẫu `assets/images/templates/*.jpg` cache 3 ngày (`_headers`) → chỗ nào dựng URL
  ảnh đó bằng JS phải nối `?v=<CX_VERSION>`, không thì chụp lại ảnh xong khách vẫn thấy ảnh cũ.

### Môi trường

**Hai môi trường, cùng một mã nguồn:** `cuoixinh.com` (production) và
`staging.cuoixinh.com` (staging, có Cloudflare Access chắn trước). Mỗi bên một project
Supabase riêng và một kênh thanh toán PayOS riêng. Đụng tới staging thì đọc
`docs/staging-environment.md` trước.

- **Trong mã KHÔNG có chỗ nào rẽ nhánh theo môi trường.** `core/config.js` chỉ chứa giá trị
  production; bản staging do BUILD dựng ra bằng cách nối `core/config.staging.js` vào cuối
  (`--env=staging`), file đó chỉ khai những khoá KHÁC đi. Lúc chạy vẫn đúng MỘT file
  `core/config.js`, nên 13 trang HTML và hai loader không phải khai thêm thẻ `<script>` —
  mẫu thiệp mới chép từ `base-theme` tự đúng. Ngoại lệ DUY NHẤT là `admin/loader.js`:
  trang admin không đi qua build nên tự nối file override lúc chạy theo dải chọn môi
  trường ở header (lưu ở `localStorage.admin_env`, đổi là tải lại trang). Được phép vì
  `admin/` chỉ chạy local — đừng bê cách đó sang trang ra web.
- Thêm môi trường nữa thì thêm `core/config.<tên>.js` **và** khai vào `EXCLUDE` của
  `scripts/deploy-public.mjs` — không khai là file đó ra web thành file riêng, chẳng ai nạp
  mà lại lộ URL môi trường khác — **và** thêm một mục vào `ENVS` của `admin/loader.js`.
  Mỗi môi trường một `ADMIN_SECRET_TOKEN` riêng nên mã quản trị cất theo key
  `admin_token:<env>`.
- **File override gán ĐÈ TRỌN object** (`CONFIG.supabase = {…}`), nên thêm một khoá vào
  block đã bị đè ở `core/config.js` thì phải khai lại khoá đó ở `config.<env>.js` — không
  thì production chạy ngon còn staging nhận `undefined`, hỏng đúng một tính năng mà không
  có gì báo. Cố ý không dùng spread: với `cloudflare` nó sẽ kéo URL worker production vào
  staging. Chốt là **`npm run check:config`**, `npm run production` cũng tự chạy trên nhánh
  staging trước khi merge (thiếu khoá, hoặc còn trỏ vào project/worker production → DỪNG).
- **Cache: hai cờ RIÊNG, cố ý** — `USE_CACHE` (`core/config.js`, production, đang BẬT) và
  `STAGING_USE_CACHE` (`core/config.staging.js`, đang TẮT). Staging là nơi sửa giá/mẫu liên
  tục nên đi thẳng Supabase cho thấy ngay; production đọc qua worker nên **đổi dữ liệu xong
  phải purge ở admin**. Đừng "dọn" thành một cờ chung: gộp lại là mất đúng sự khác biệt này.
  Cờ nào cũng chỉ được điều khiển worker của chính môi trường mình.
- **Sửa Edge Function xong phải deploy CẢ HAI project** (`npm run deploy:functions:all`),
  không thì hai môi trường chạy hai bản khác nhau mà không có gì báo.
- **Thứ tự khi một thay đổi đụng nhiều tầng:** SQL → Edge Function → web, làm trọn trên
  staging trước, rồi lặp lại y hệt trên production. Sai thứ tự là khách gặp lỗi thật.
- Thêm miền mới phải khai vào **BA** danh sách `ALLOWED_ORIGINS` (`_shared/ai-provider.ts`,
  `wedding-admin`, `guest-handler`) — sót một chỗ thì lỗi hiện ra dưới dạng CORS ở đúng
  một tính năng.
- Staging dựng GIỐNG HỆT production, kể cả **bộ 4 worker cache riêng** (`wrangler-*-staging.toml`)
  và cron `cleanup-weddings`. Khác ĐÚNG một điểm, cố ý: **staging không đọc qua cache**
  (`STAGING_USE_CACHE = false`, xem mục Môi trường) nên sửa giá/danh mục mẫu là thấy ngay,
  khỏi purge; bật lại khi cần diễn đúng đường đi của production. Thiệp test chưa thanh
  toán/nháp bỏ quên vẫn bị cron xoá vĩnh viễn.
  Worker staging phải có KV và secret RIÊNG — dùng chung với production là hai môi trường đè cache
  lên nhau, khách thật nhận dữ liệu test.

### Triển khai (repo private → Cloudflare Pages)

Cloudflare Workers Builds build từ repo private và **chỉ publish thư mục `dist/`** (khai ở
`wrangler.jsonc` gốc), do `scripts/deploy-public.mjs --dist --minify` dựng ra. Đụng tới
deploy thì đọc `docs/deploy-cloudflare-pages.md` trước.

- **Link thiệp `/<slug>` do `worker/index.js` trả**, khai ở `main` của `wrangler.jsonc`:
  hỏi Edge Function `?slug=` rồi trả THẲNG trang mẫu tại URL đó (rewrite, không chuyển
  hướng) kèm thẻ og:* — crawler Messenger/Zalo/Facebook KHÔNG chạy JS nên trang thiệp
  không tự khai meta được. Luật đổi đường dẫn + chèn `window.__CX_ROUTE` ở
  `worker/route-html.mjs`, dùng chung với `scripts/dev-server.mjs` — sửa cách áp ở một bên
  thì sửa cả bên kia. Thiệp có bộ màu (`theme_setting.palette`) thì `routeHead` chèn sẵn
  `<style id="cx-palette-boot">` (màu đã tính) để khung hình đầu không nháy màu gốc của mẫu;
  `loadWeddingData` gỡ nó khi dữ liệu về. Phép tính lấy thẳng từ `theme-setting-helper.js`
  (route-html nạp bằng `import()` có bắt lỗi) → file này **không được chạm DOM ở cấp ngoài
  cùng** nếu không kiểm `typeof window`: vỡ lúc nạp thì trang thiệp vẫn chạy nhưng mọi thiệp
  lặng lẽ mất màu dựng sẵn, nháy lại màu gốc. Không dựng được thì lùi về đúng đoạn chuyển hướng của `404.html` →
  `router.html` — sửa `404.html` thì sửa cả bản sao trong đó.
  Ảnh của thẻ phát lại qua `/__og/<tên file>`, mã hoá lại bằng Cloudflare Images
  Transformations (phải BẬT cho zone, nếu không worker lùi về file gốc): trỏ og:image
  thẳng vào bucket thì Facebook bỏ ô ảnh với file còn EXIF của máy chụp — ảnh chụp bằng
  điện thoại hay dính, ảnh nào bị nén lại lúc upload thì không — trong khi Zalo và trình
  duyệt vẫn hiện, rất dễ tưởng đã xong.
  Link xem thử MẪU (`/public/themes/<mẫu>/?preview=true`) cũng có thẻ og:* — dựng y như
  thiệp thật từ `assets/data-template/<mẫu>/data.json` — nhờ `run_worker_first` ở CẢ HAI
  `wrangler*.jsonc` (file tĩnh vốn không tới worker); bỏ đi là link gửi Zalo mất thẻ.
  File này KHÔNG nằm trong `dist/` nên đừng khai vào `INCLUDE`. `vars` (EDGE_URL, ANON_KEY,
  STORAGE_URL, ENCRYPTION_KEY) khai thẳng ở hai `wrangler*.jsonc` vì chúng không đi qua
  build — lệch với `core/config*.js` là thẻ đọc nhầm project, `npm run check:config` gác.

- **Đưa staging lên production: `npm run production`** (merge nhánh staging vào nhánh
  production rồi push, xong quay về nhánh cũ). Nó CHẶN khi cây làm việc bẩn, khi nhánh
  local lệch remote, hoặc khi `CX_VERSION` chưa đổi; và liệt kê SQL/Edge Function trong
  đợt để nhắc làm hai tầng đó trên production TRƯỚC. Production lệch staging (sửa tay, gỡ
  đụng độ sai) thì **`npm run sync-production`**: chép trọn source staging sang nhánh
  production thành thay đổi đã stage, KHÔNG commit/push — staging là bản chuẩn.

- `INCLUDE` trong script là **danh sách CHO PHÉP**: thứ gì không khai thì KHÔNG ra web.
  **Thêm thư mục/trang mới ở gốc phải khai vào `INCLUDE`**, nếu không production thiếu file.
  Thư mục đã khai (`core/`, `js/`, `public/`, `assets/`…) thì file mới bên trong tự theo.
- Cái giữ `changelogs/`, `supabase/`, `admin/` khỏi web là **`assets.directory = "./dist"`**,
  KHÔNG phải quyền private của repo. Trỏ nó về gốc repo là lộ sạch.
- Hai `wrangler*.jsonc` phải giữ **`not_found_handling: "none"`** (LINT-10 gác): path không
  khớp file nào mới tới được worker, và worker tự trả `404.html` cho path lạ. Để `"404-page"`
  thì lượt bấm link của người thật (`Sec-Fetch-Mode: navigate`) nhận thẳng `404.html`, worker
  không được gọi — chỉ bot tới được, nên curl thử vẫn thấy đúng.
- **`admin/` chỉ chạy local** (`localhost` — Edge Function đã cho phép mọi cổng localhost).
  Kéo theo: `CONFIG.cloudflare.purgeSecret` bị `REDACT` thay bằng `null` trong bản publish.
  Chức năng nào của trang public cần một giá trị trong `REDACT` thì phải gỡ mục đó ra.
- Rút gọn (JS qua terser + gỡ comment HTML) đổi tên biến **trong phạm vi hàm**, nhưng hai cờ
  `toplevel` của `compress`/`mangle` **không bao giờ được bật**: classic script chia sẻ biến
  toàn cục giữa các file, tên còn bị gọi từ chuỗi HTML và xuyên iframe — terser chỉ nhìn được
  một file mỗi lần nên đổi tên top-level là gãy ở chỗ khác, build vẫn xanh. Muốn giấu cả tên
  hàm thì phải gộp file vào MỘT scope trước (bundle), xem `docs/deploy-cloudflare-pages.md` §7.
- Script CHẶN build khi quét thấy secret (service_role, `sbp_`, JWT role khác `anon`…), khi
  `REDACT` không khớp, hoặc khi thiếu TTY mà không có `--yes` (nếu không sẽ publish thư mục
  rỗng). CẢNH BÁO khi CSS build cũ hơn nguồn hay HTML trỏ tới file ngoài bản publish.
- Bỏ `--dist` thì script quay về chế độ copy sang một repo khác trên máy (`npm run
deploy:public` / `deploy.bat`) — giữ làm đường lùi về GitHub Pages.

### Kho ảnh (Supabase Storage)

Mọi ảnh khách tải lên nằm CHUNG một bucket **`wedding-images`** (`core/dal/storage-dal.js`),
bucket để **public** — thiệp hiển thị ảnh qua `/object/public/...`, đường này KHÔNG đi qua
RLS nên khách mời không đăng nhập vẫn xem được.

- **Mỗi thiệp một thư mục `w/<storage_key>/`** — `weddings.storage_key` là mã ngẫu nhiên do
  DB sinh, **không phải `wedding_id`**: đường dẫn ảnh là công khai, mà `id` vẫn còn dùng để
  nhận chủ thiệp chưa có chủ. Thiệp phải có hàng DB (tức có mã) rồi mới upload được, nên
  trang Thiết lập tạo hàng TRƯỚC khi đẩy ảnh. PATCH chỉ nhận ảnh MỚI nằm trong thư mục của
  chính thiệp, `deleted_images` chỉ xoá được ảnh hàng đang trỏ tới trong thư mục đó — bỏ một
  trong hai là chép tên file thiệp khác vào rồi xoá được ảnh của người ta. Xoá thiệp = xoá
  cả thư mục. **`supabase/functions/_shared/wedding-images.ts` là nơi DUY NHẤT liệt kê cột
  ảnh + luật đường dẫn** (`STORAGE_PATH_RE`, bản sao ở image-proxy và `worker/index.js`),
  dùng chung cho `wedding-admin`, cron `cleanup-weddings` và tab "Dọn dữ liệu" của admin.
  Thêm cột ảnh mới mà quên khai ở đó thì tab dọn coi ảnh đang dùng là rác.
- **Policy trên `storage.objects` chỉ cấp `insert` cho `authenticated`, còn `select` bó vào
  `owner_id = auth.uid()`.** Cho `select` chỉ theo `bucket_id` là mọi tài khoản đăng nhập
  liệt kê được toàn bộ kho (`/object/list/`) — Security Advisor báo đúng chỗ đó. Mà bỏ hẳn
  `select` cũng không được: upload chạy `insert ... returning`, Postgres đòi policy `select`
  cho mệnh đề RETURNING. Không cấp `delete`/`update` cho ai: xoá ảnh là việc của Edge
  Function bằng service_role (bỏ qua RLS), và nó kiểm ảnh có thuộc đúng thiệp không trước
  khi xoá. Thêm policy cho `anon` là mở lại đường liệt kê toàn bộ kho.
- Kéo theo: **chưa đăng nhập thì KHÔNG upload** (`invitation-setup/js/12-uploads.js` chặn
  sẵn). Nháp của khách chưa đăng nhập — kể cả ảnh — nằm trong IndexedDB, đẩy lên ở lần lưu
  đầu tiên sau khi đăng nhập. Ảnh trong IndexedDB cất dạng BYTE (`CXImagePick.toStored`/
  `fromStored`), **đừng cất File/Blob**: WebKit trên một số iPhone trả Blob đọc lại ở trang
  khác thành rỗng → ảnh chọn ở khung chat trang chủ lên tới trang Thiết lập thì upload 0 byte.
- **Tra thiệp theo `?id=` phải là chủ thiệp** (`getWeddingById` gửi token người dùng). `id`
  là ĐỊNH DANH, không phải quyền; đường công khai duy nhất là `?slug=`.

### Auth

- **`core/auth.js` (`window.CXAuth`) là nguồn sự thật DUY NHẤT.** Không tự parse
  `localStorage`, không tạo supabase client riêng.
  - `isLoggedIn()`/`getUserSync()` — trả lời ngay, dùng để **vẽ UI**.
  - `await getUser()`/`accessToken()` — **bắt buộc trước mọi thao tác GHI**.
  - `onChange(cb)` — theo dõi phiên đổi.
- Trang nào GHI dữ liệu phải nạp `core/auth.js` (kể cả iframe `guests/`), thiếu là 401.
  Trang thiệp public chỉ đọc nên không cần.
- `invitation-setup` hỏi qua cờ **`IS_LOGIN`**, đổi bằng `_syncLoginState()` — đừng gán thẳng.
- `IS_PUBLISHED` là **cờ dữ liệu, không phải quyền** — chức năng cần đăng nhập xét
  `IS_PUBLISHED && IS_LOGIN`.

### Theme thiệp mới (`public/themes/*`)

**Một mẫu = ĐÚNG 3 file trong `public/themes/<tên>/` + một hàng `templates` trong DB.**
Hàng đó KHÔNG ghi thẳng vào DB: tab "Templates" của admin sinh một file changelog
`.sql` (Thêm/Sửa/Xoá đều vậy) rồi mình tự chạy trên cả hai project — dữ liệu mẫu phải
giống nhau ở staging lẫn production, mà một lần ghi qua Edge Function chỉ trúng một bên.
Không sửa file dùng chung nào khác — chèn tên theme vào helper là làm hỏng quy ước này.

**Bắt đầu bằng cách chép `public/themes/base-theme/`** — mẫu nền có ĐỦ mọi mục, không bán
(không có hàng `templates`), mỗi mục là một khối gỡ rời được. Chức năng MỚI của sản phẩm
(bình luận, sổ lưu bút…) thêm vào mẫu nền + helper dùng chung; mẫu đã phát hành không phải
sửa gì vì không phải thiệp nào cũng cần. Tên thư mục **không được bắt đầu bằng `_`**:
GitHub Pages chạy Jekyll nên đường dẫn kiểu đó không được publish.
Xem thử/chụp màn hình mẫu thì mở `?preview=true&shell=0&nosug=1` — `nosug=1` tắt bảng đề xuất
mẫu khác (không thì nó trượt lên che thiệp lúc cuộn), `shell=0` bỏ khung máy trên màn rộng.

**Đặt tên mẫu mới bằng tiếng Việt:** `display_name` là cụm 2–4 chữ có dấu, mang ý nghĩa
tình yêu/hôn nhân, KHÔNG tả phong cách thiệp và không trùng tên bài hát (vd "Trọn Đời Bên
Nhau"); tên thư mục = đúng cụm đó viết thường, bỏ dấu, nối bằng `-` (`tron-doi-ben-nhau`).
16 mẫu phát hành trước quy ước này giữ tên thư mục tiếng Anh (chỉ đổi `display_name`):
tên thư mục là `weddings.theme` + khoá của `template_pricing`, đổi là thiệp khách chết.

| File         | Vai trò                                                                   |
| ------------ | ------------------------------------------------------------------------- |
| `index.html` | Markup + thứ tự nạp script (`index.js` rồi `theme-boot.js` ở CUỐI)        |
| `index.js`   | **Chỉ khai báo**: `window.CX_THEME` + `renderWedding` + phần đặc thù      |
| `theme.css`  | Bảng màu `--cx-*` + CSS riêng. **CSS thuần**, nạp sau `styles/themes.css` |

- **`window.CX_THEME`** là bản khai — nguồn sự thật duy nhất về mẫu:
  `swatches` (màu gợi ý trong bộ chọn màu), `giftBox` (hộp mừng cưới mặc định — id trong
  `CX_GIFT_BOXES` hoặc `"none"`), `reveal`, `focus` (id mục, chỉ khai cái khác
  mặc định), `suggest` (selector mục mà bảng đề xuất mẫu khác bung ra ở bản xem thử —
  mặc định `#section-footer`), `skipSteps` (bước mà trang Thiết lập KHÔNG hiện vì mẫu không
  vẽ mục đó — id trùng `CX_STEPS`), `revealItems` (selector ảnh bay vào RIÊNG từng tấm khi cuộn
  tới — không khai thì chỉ cả mục hiện dần), `wishesMode` (dạng lời chúc khi
  `theme_setting.wishes_mode` trống), `wishesFixed` (`true` = dạng đó là một phần của mẫu:
  helper bỏ qua `wishes_mode` đã lưu, trang Thiết lập ẩn tab Lời chúc),
  `music` (`{variant, chrome}` của `CXMusicPlayer.build`, `theme-boot.js` dựng vào
  `#cx-music-mount`; `art` = ảnh trên nút khi khách chưa chọn, mọi mẫu đang để
  `"couple"` = ảnh bìa thiệp), `loveStory` (`short`/`medium`/`long` — độ dài mốc chuyện tình XuXi
  viết khi khách chọn mẫu này, `LOVE_LEN` ở `ai-chat/knowledge.ts`), `onOpen`, `deck`
  (`{slides(), show(el)}` — mẫu slide không cuộn trang khai để bộ quay video quảng cáo lật màn).
  Chỗ nào cần đọc bản khai từ ngoài thiệp thì qua `cxReadThemeDecl` (`core/helpers/theme-decl.js`).
  Trang Thiết lập đọc `swatches` và `palette` **qua iframe xem trước** của tab Giao diện.
- **`CX_THEME.palette`** khai đúng những giá trị `:root` của `theme.css` dưới dạng hex —
  bản khai máy đọc được để trang Thiết lập hiện mục "Mặc định". Hai nơi lệch nhau thì
  bảng chọn hiện sai màu mà trang vẫn chạy, rất khó thấy → **`npm run check:palette`**
  đối chiếu, `-- --write` sinh lại. Sửa màu mẫu thì sửa `theme.css` rồi chạy lệnh này.
- `index.js` **bọc trong IIFE**, chỉ lộ `CX_THEME` + `renderWedding`: `const` cấp cao nhất của
  script cổ điển là biến toàn cục. Không tự chạy gì — `core/helpers/theme-boot.js` (nạp SAU)
  lo nạp dữ liệu, mở thiệp, hiệu ứng cuộn, viewport iOS; nó cũng cấp `cxEnabled`/`cxToggle`.
- **MỌI màu đi qua bộ token `--cx-*-rgb`** (mặc định ở `styles/_common.css`, mẫu ghi đè
  trong `theme.css`). Chữ: `heading` · `body` · `accent` · `accent-soft` · `on-accent` ·
  `on-image` · `on-lightbox`. Nền: `card-bg` · `page-bg` · `surface` · `band` · `panel` ·
  `panel-warm` · `cover` · `cover-mid` · `cover-veil` · `lightbox-bg`. Đường/bóng: `line` · `shadow` ·
  `scrim`. Trang trí: `deco` · `deco-soft` · `deco-2` · `deco-2-soft` ·
  `shine-from/mid/to`. Markup dùng lớp ngữ nghĩa tương ứng (`.cx-h` `.cx-t` `.cx-a`
  `.cx-a-soft` `.cx-border` `.cx-bg-line/surface/band/panel` `.cx-on-image` `.cx-lightbox`…).
  **Hard-code một mã màu = chỗ đó nằm ngoài bộ màu**, khách đổi tông sẽ thấy một mảng lạc
  lõng. Ngoại lệ: `mask-image` giữ `#000` (chỉ dùng kênh alpha) và `--cx-qr-bg-rgb` (máy
  quét cần nền sáng).
- Trong `_common.css`, **`.cx-a` phải đứng SAU `.cx-h`/`.cx-t`**: mẫu gắn cả `cx-h cx-a`
  lên một thẻ (tiêu đề tô màu nhấn), cùng độ đặc hiệu nên rule dưới thắng. `theme.css`
  của mẫu **chỉ khai `font-family`** cho `.cx-h`/`.cx-t`, khai thêm `color` là đè mất.
- `.hidden` của bản build thiệp là `.hidden[class]` (`styles/themes-src.css`) nên lớp mục
  của mẫu khai `display` không đè được — đừng viết thêm `.x.hidden` ở `theme.css`. Kéo
  theo: markup thiệp không dùng được `hidden md:block`, viết `max-md:hidden`.
- **Helper không được nhắc token của một theme cụ thể.**
- Có **`#main-card`**; container các mục là **flex-column** (để chèn khối văn bản xen giữa).
- Bind dữ liệu qua **`setText(id, value)`** (`core/utils.js`) — `el.textContent =` sẽ không
  khoá được sửa text trực tiếp.
- Luồng: `applyThemeSetting` → `renderWedding` → `applyTextOverrides` → `applyCustomBlocks`
  → `applyElements` (theme chỉ cần cung cấp `renderWedding`). Chuỗi này nằm DUY NHẤT ở
  `loadWeddingData`, bản xem (`?preview=true`) cũng đi qua đó — `preview-data.js` chỉ trả
  dữ liệu (`cxPreviewWedding`), đừng cho nó tự dựng thiệp kẻo xem thử lệch thiệp thật.
- Chữ trang trí (chữ ký, chữ lồng) nên dùng **font tự host** khai ở `styles/_fonts.css`.
  Font là nét nhận dạng của mẫu nên KHÔNG có control nào đổi font toàn thiệp — khách muốn
  khác thì bấm thẳng vào dòng chữ đó trên thiệp mà chỉnh riêng.
- Muốn dùng **utility Tailwind mới** (font/màu chưa có) thì mới phải đụng
  `tailwind.themes.config.js` + `styles/_colors.css` — cách tránh: viết CSS thuần trong
  `theme.css`.
- Nên có: text thuần (không lồng icon) ở phần cho phép sửa.
- **Mẫu mới phải thêm một `<url>` vào `sitemap.xml`** — bản mẫu (URL không có
  `?slug=`) là hàng đang bán nên cần lên tìm kiếm. Ngược lại, thiệp THẬT dùng chung URL
  đó nhưng có `?slug=`: đoạn script nhỏ đầu `<head>` của mẫu tự gắn
  `<meta name="robots" content="noindex">` khi thấy tham số này (link `/<slug>` thì worker
  viết sẵn thẻ đó). Chép `base-theme` là có sẵn đoạn đó — đừng gỡ, gỡ là thiệp khách (tên,
  địa chỉ, SĐT, QR ngân hàng) lên Google.
- **JS của mẫu và helper không dùng đường dẫn tương đối** (`"../../../x"`, `"theme.css"`):
  link `/<slug>` chạy trang mẫu ở gốc site, worker chỉ đổi được đường dẫn trong markup.
  Viết tuyệt đối (`/assets/...`).
- Mục Địa điểm: `#map-location-name` + `#map-link` phải đứng CUỐI `#section-map`, vẽ bằng
  `renderVenueMaps(w, side)` (`render-helper.js`) — lễ và tiệc ở hai nơi thì nó nhân cặp
  đó thành bản đồ thứ hai (id đuôi `-2`, cờ `.cx-map-dual` trên mục); chủ thiệp bật
  `weddings.map_both_sides` thì mỗi thiệp hiện nơi của CẢ HAI nhà, tới 4 bản đồ (`-2`…`-4`).
  `theme.css` nhắm theo id thì khai luôn id `-2`…`-4`, không thì bản đồ thêm lệch kiểu.
  Mẫu TỰ VẼ địa điểm (không qua hàm này) phải tự vẽ thêm `cxOtherSideSpots(w, side)`,
  không thì bật tuỳ chọn đó vẫn chỉ thấy một bên.
- Mục Lịch trình: mốc có thể mang ngày riêng (kiểu NGÀY, `cxTimelineForSide` ở
  `wedding-helper.js` gắn `cx_day`/`cx_date`) — mẫu tự vẽ phải gom nhóm qua
  `cxSortTimelineGroups` hoặc đọc `it.cx_date` trước ngày lễ/tiệc, không thì mọi mốc dồn về ngày lễ.
- Mục Hộp mừng cưới: khối chứa mã QR đánh dấu `data-cx-gift="qr"`, hộp chọn ở
  `CX_THEME.giftBox` — **mẫu không tự vẽ hộp/phong bao**, xem mục "Hộp mừng cưới" ở dưới.

**Thứ tự tải ảnh — mọi thẻ `<img>` phải khai rõ.** Ảnh thiệp chỉ nhận src SAU khi API trả dữ
liệu, nên trình duyệt không thấy chúng lúc quét HTML và không đoán được tấm nào quan trọng:
không khai thì ảnh dưới đáy trang tranh băng thông với ảnh đang hiện trên màn. Quy ước:

| Ảnh                                     | Khai                        |
| --------------------------------------- | --------------------------- |
| Ảnh của màn ĐẦU TIÊN khách thấy         | `fetchpriority="high"`      |
| Ảnh trong `#main-card` của theme CÓ bìa | (không gì) — **KHÔNG lazy** |
| Mọi ảnh còn lại                         | `loading="lazy"`            |

- "Màn đầu tiên" tuỳ mẫu: theme có bìa thì là `#cover-bg-img`, theme không bìa (`#main-card`
  không `display:none`) thì là `#main-photo`. Chỉ MỘT tấm được `high`.
- Ảnh trong `#main-card` của theme có bìa **không được lazy**: `#main-card` là `display:none`
  nên ảnh lazy chưa tải gì cả, bấm mở bìa mới bắt đầu tải → trống ảnh đúng lúc thiệp mở ra.
  Ảnh eager vẫn tải bình thường dù cha `display:none`, đó là điều mình cần.
- Ảnh lightbox (`#lb-img`) để yên: nó chỉ nhận src khi khách bấm.
- **Không bao giờ để `src=""`.** Chuỗi rỗng phân giải thành URL TRANG HIỆN TẠI → trình duyệt
  tải file HTML về, hiểu không nổi, vẽ icon vỡ kèm `alt` trong suốt lúc chờ dữ liệu. Đặt sẵn
  ảnh 1x1 trong suốt (`data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7`)
  làm src ban đầu. `<iframe src="">` của bản đồ thì để yên — nó có `#map-placeholder` lo phần
  chờ.
- **`renderCover`/`renderHero` phải gọi TRƯỚC `setupMusic`** trong `renderWedding`:
  `setupMusic` kéo YouTube iframe API (script bên thứ ba) về ngay khi chạy, để nó đi trước là
  ảnh màn đầu xếp hàng sau.

Quy ước này nhắm vào MỘT thứ: bớt số request tranh nhau ở cửa sổ tới hạn. Thứ chỉ đổi _thứ
tự_ mà không bớt request (`preconnect`, `decoding`) đã thử rồi bỏ — chưa đo được lợi ích, mà
`preconnect` còn dễ phản tác dụng vì socket nhàn rỗi bị đóng trước lúc dùng. Muốn thêm lại
thì đo waterfall trước.

`base-theme` đã dựng sẵn đúng bộ này — chép nó thì khỏi phải nhớ.

### Ảnh nền (tab "Ảnh nền" ở admin)

Admin **chọn ảnh từ máy** (hoặc kéo thả) → nén thành WebP → đặt **điểm nhìn** → ghi xuống
đĩa. Nền là **file tĩnh trong repo**, không phải dữ liệu DB → ghi xong **phải commit &
push**.

- Một nền = **một BỘ** nhiều biến thể khổ màn hình; web lấy bộ mới nhất rồi mới chọn biến
  thể, nên không bao giờ lệch desktop một nền mobile một nền.
- `manifest.json` là **nơi duy nhất** web đọc được danh sách nền → mọi thao tác ghi/xoá phải
  gọi `bgSyncManifest()`. Thêm chỗ dùng nền mới: thêm một mục vào `BG_SLOTS`.
- **Điểm nhìn** nằm ở khoá `focal` của mỗi bộ trong manifest, tách theo biến thể
  (`{desktop:{x,y}}`, đơn vị % của ẢNH); `js/hero-background.js` đọc ra rồi đặt thẳng vào
  `background-position`. Không khai thì giữ `center top` của `.hero-bg`. Danh sách file dựng
  lại từ thư mục mỗi lần sync, còn điểm nhìn CHỈ có trong manifest → `bgSyncManifest()` ghi
  theo `bgItems[].focal` (nạp lúc quét thư mục), đừng dựng lại `bgItems` mà bỏ trường đó.
- Ảnh **giữ nguyên tỉ lệ gốc**, chỉ thu cạnh dài về `BG_MAX_SIDE` rồi hạ chất lượng WebP cho
  lọt `BG_MAX_MB` — phần cắt là việc của `background-size: cover`, điểm nhìn quyết định cắt
  bên nào. Cắt sẵn theo khổ biến thể là làm điểm nhìn thành vô nghĩa.
- Bảng chọn điểm nhìn dùng chung `openFocalPointPicker()` (`core/utils.js`); tham số `frames`
  thay dãy 3 tỉ lệ mặc định bằng khung mô phỏng màn mở đầu ở nhiều khổ màn. Mốc mask trong
  `bgHeroMask()` phải khớp `.hero-bg` ở `styles/tailwind-src.css` (kể cả hai media theo chiều
  cao), lệch là xem trước hứa một đằng trang thật ra một nẻo.
- Trùng tên là **ghi đè** (có hỏi lại) — khác tab "Ảnh mẫu" vốn tự đánh số.
- **Màn mở đầu trang chủ hiện KHÔNG đọc manifest, cũng không dùng ảnh ghép bìa**: nền
  `#hero` là tường ảnh chụp mẫu thiệp `assets/images/templates/*.jpg` chạy ngang
  (`js/hero-wall.js`; `js/hero-background.js` không còn trang nào nạp), nên ghi nền mới ở
  tab này — hay xuất bộ WebP `cuoixinh-cover-*` ở công cụ Tạo ảnh bìa — không đổi gì
  trang chủ. Thêm mẫu lên tường thì thêm ảnh chụp 782×1444 (391:722, do `scripts/capture.js` chụp) vào thư mục đó + một thẻ
  `<img>` mỗi dải trong `index.html`.
- **Ba ô ảnh trang trí** (khối cuối tab, ghi ra `pick-1…3.webp` trong
  `assets/background/thumbnail_started/`) hiện KHÔNG còn chỗ nào đọc: màn mở đầu của
  trang chủ đã bỏ ba ô này. Tab vẫn ghi được file nhưng trang chủ không đổi gì.

### Nút bấm — luôn dùng `<x-button>`

Mọi nút hành động viết bằng `<x-button>` (`core/x-button.js`), **không viết `<button>` tay**.
Pill cố định; khác nhau ở `variant` (`fill` · `outline` · `soft` · `ghost` · `overlay` ·
`bare`) × `tone` (`brand` · `neutral` · `danger`) × `size` (`xs` · `sm` · `md` · `lg`), thêm
`icon-only`, `full`, `icon="<tên icon lucide>"`, `label="…"`.

- Khi nạp, phần tử **tự thay mình bằng `<button>` thật** và bê hết attribute sang → DOM lúc
  chạy y như viết tay. Không khai `type` thì mặc định `type="button"`; nút submit phải ghi rõ.
- Trang mới phải **nạp `core/x-button.js`**, thiếu là nút không hiện.
- `variant="bare"` = chỉ thống nhất hình pill, không áp màu/khổ — dùng cho `public/themes/*`
  và các nút có CSS riêng.
- Cố ý **không** đổi những thứ chỉ trông giống nút: chấm carousel, thẻ tuỳ chọn AI, thanh
  phân đoạn, tab, hàng danh sách, thẻ điều hướng, nút nằm trong lòng control khác.

### Khác

- **Icon — thư viện lucide nạp từ CDN** (`unpkg.com/lucide@1.26.0`, pin + `integrity`; mọi
  trang có icon đều phải khai thẻ script này). Viết `<i data-lucide="tên"></i>`, tên lấy
  nguyên của lucide nên **không phải khai báo trước** — sai tên thì thẻ `<i>` nằm nguyên,
  kèm cảnh báo ở console. **lucide KHÔNG tự quét lại**: mọi chỗ chèn markup động phải gọi
  `window.lucide?.createIcons({ root: <thẻ vừa chèn> })` ngay tại chỗ, thiếu là mất icon.
  Cỡ icon: `svg.lucide` trong `build.css` ép `1em` (ăn theo `font-size` của cha, đó là cách
  `invitation-setup` dùng); muốn cỡ CỐ ĐỊNH thì phải là **inline style**
  (`style="width:16px;height:16px"`) — thuộc tính `width`/`height` thua quy tắc CSS kia.
  Trong mẫu thiệp, icon đi cùng chữ gắn thêm `class="cx-ic"` (cỡ theo `font-size`, màu
  theo `color` — `styles/_common.css`). **Không dùng icon font** (Font Awesome…): CSP ở
  `_headers` không cho tải font từ CDN nên icon rỗng trên web mà local vẫn thấy.
  Hình lucide KHÔNG có (glyph ghép tay…) thì bỏ vào `CX_ICONS` ở
  `core/helpers/icon.js` rồi dùng `<i data-icon="tên">` — file này KHÔNG tự có ở mọi
  trang, trang mới dùng tới phải tự nạp (thẻ `<script>`, hoặc `SCRIPTS` ở loader).
- **Web components `x-*`:** `[name=X]` khớp `<x-input>` chứ không phải `<input>` con.
- **Thẻ nổi — luôn dùng `<x-popover>`** (`core/x-popover.js`, style `.x-pop*` ở
  `styles/_common.css`): tự neo theo nút mở (`anchor`), tự lật khi thiếu chỗ, kẹp trong
  `bound`, `arrow` để có mũi tên; đóng khi bấm ra ngoài / Esc / chọn một mục. Nạp danh
  sách bằng `setItems()`, hoặc appendChild phần tử thật (navbar Thiết lập làm vậy). Thẻ
  là `position: fixed` → cha có `transform/filter` sẽ kéo nó lệch. Nút mở đã có `onclick`
  riêng thì component KHÔNG gắn thêm click.
- **Công tắc gạt — một kiểu cho cả chương trình `.cx-switch`** (`styles/_common.css`): tắt xám
  (`--switch-off-rgb`), bật màu nhấn, `disabled` thì mờ. `<x-switch>` tự dựng ra nó; trang tự viết
  thì `<input type="checkbox" role="switch" class="cx-switch">`. Trạng thái đọc từ `aria-checked` /
  `:checked` — JS chỉ đổi thuộc tính đó, **đừng gắn class màu** (`bg-rose-*`/`bg-gray-*`).
- **Dải segmented `.cx-seg`** (`styles/_common.css`): con trượt chạy theo hai biến `--n`
  (số nút) và `--i` (nút đang chọn), nút đang chọn thêm `.is-on` — JS chỉ đặt bấy nhiêu.
  Dùng cho vùng miền ở popup AI và các tab Nhà trai/Nhà gái.
- **Giá thiệp chỉ có MỘT nguồn: bảng `template_pricing`** (`templatesDAL` trả kèm theo
  `theme`) — `price`/`original_price` là giá của gói rẻ nhất (Cơ bản); gói khác = giá đó + phần cộng
  (`add`/`addOriginal`) khai DUY NHẤT ở `PLANS` của `supabase/functions/_shared/plans.ts` (kèm số
  bên mở `sides` — gói 1 bên lưu bên ở `weddings.plan_side`). Màn thanh toán xin báo giá các gói qua
  `payment-handler/quote` (`_resolvePricing` ở `core/payment.js`) — client không giữ phần cộng
  nào; tham số `price`/`original` trên URL `/checkout/` không còn dùng làm giá. **Đừng viết giá dự phòng ở client**:
  mẫu thiếu hàng giá thì hiện "Liên hệ" và khoá nút, chứ hiện một con số là khách nhìn
  một giá còn quét QR trả một giá khác.
  Ngoại lệ DUY NHẤT: mục Bảng giá trang chủ (`#pricing`) hiện giá đồng giá từ
  `assets/data/pricing.json` — đổi giá ở DB / phần cộng ở `PLANS` thì sửa luôn file đó.
- **Thẻ mẫu thiệp:** markup ở `core/components/item-template.js`
  (`CXItemTemplate.cardHTML/bind`), style `.tt-*` ở `styles/tailwind-src.css` — dùng CHUNG
  cho dải "Mẫu thiệp" ở trang chủ và lưới `/theme-template`, sửa hình thức thẻ là sửa một
  chỗ. Hành vi gắn bằng `bind(khung, {onPreview,onUse,onAi})` (uỷ quyền sự kiện), đừng
  viết `onclick` vào markup.
- **Danh sách thư viện nhạc:** `core/components/music-lib.js` (`CXMusicLib.render/bind/setPlaying`),
  style `.cx-mlib-*`/`.cx-disc` ở `styles/_music-lib.css` — dùng CHUNG cho tab Cấu hình của trang
  Thiết lập và bảng thư viện của Tạo Slide; trang chỉ khai hai cú bấm (`onPick`, `onPreview`).
- **Tạo Slide (`tao-slide/`) — công cụ NỘI BỘ nhân viên dựng slide cho khách** (khách chỉ xem video mẫu ở `mau-slide/` rồi nhắn Messenger): mẫu slide ở `templates/<id>/` chỉ KHAI cảnh dưới dạng dữ
  liệu (`CX_SLIDE.scenes`); vẽ bằng canvas ở `engine/slide-engine.js` — xem trước, trình chiếu
  và xuất MP4 1080p/4K + bản "TikTok" dọc 2K đặt trên ảnh hội trường (slide dọc 9:16 thì chiếm trọn khung; đăng mạng xã hội;
  ô màn chiếu khai ở `HALL`, CSS `.sc-stage.is-hall` theo cùng số) (`engine/slide-export.js`, WebCodecs, chạy trên máy khách) dùng CHUNG
  bộ vẽ đó, đừng vẽ riêng cho một bên. Trang cha lấy thiệp (mọi thiệp của tài khoản) rồi
  `postMessage` vào iframe — mẫu không tự gọi API. Mọi chữ trên slide phải sửa được ở mục
  "Chữ trong slide" (khoá gán ở `_scene` của mẫu), chữ sửa và thời lượng khách kéo CHỈ lưu
  localStorage (cảnh cần `id` ổn định làm khoá thời lượng). Mọi ô ảnh
  khai trong `photos` của cảnh (khách đổi riêng từng ô, hoặc điền cả loạt từ ô ĐẦU ở thẻ "Ảnh của bạn" — thứ tự ô = thứ tự chiếu; ảnh nằm ở IndexedDB thành MỘT danh sách chung mọi mẫu của thiệp, mẫu chỉ chiếu danh sách vào ô — `_scSet*` ở index.js, sửa ô nào phải ghi ngược qua `_scSetSync`); giọng đọc khách
  thu âm (dòng thời gian kiểu bàn dựng phim — dữ liệu ở `voice.js`, vẽ + thao tác ở `timeline.js`; thao tác MỚI đổi track/clip/nhạc/`timing`/chữ/ảnh phải bọc `_scTlDo` (index.js: `_scHistDo`), không thì Ctrl+Z bỏ sót) cũng chỉ ở IndexedDB/localStorage; thiệp ít ảnh hơn
  số khung thì ảnh LẶP VÒNG cho đủ, không bớt cảnh/khung. Mục menu
  ẩn/hiện bằng `CONFIG.features.slides` (navbar khai `feature: "slides"`, trang nào có mục đó
  phải nạp `config.js` TRƯỚC navbar) — chỉ ẩn lối vào, URL vẫn mở được. Ảnh phải tải `crossOrigin="anonymous"`,
  thiếu là không xuất được video. Slide là màn SÂN KHẤU, không phải bản sao thiệp. Xem
  `docs/PLAN-tao-slide.md`.
- **Nền sân khấu (`hinh-nen-led/`):** phân hệ RIÊNG (mục navbar `feature: "led"`), chỉ có lấy
  thông tin từ thiệp + màn xem to + dải mẫu, tải video MP4 4K NỐI VÒNG (máy không mã hoá nổi 4K thì 1080p) (`loop` của `CXSlideExport.run`:
  khung đầu là lúc cảnh cuối chuyển sang cảnh đầu) hoặc ảnh PNG 4K — KHÔNG có bản đặt trên ảnh hội trường (Màn chiếu / video TikTok) như Tạo Slide. Mẫu là MỘT file
  `templates/<id>.js` tự đăng ký vào `CX_LED_TEMPLATES` + một thẻ `<script>` ở `index.html`
  (sau `templates/led-kit.js` — đồ nghề dựng cảnh dùng chung); font Google mẫu dùng phải có trong
  thẻ `<link>` của trang (canvas không tự tải font). Vẽ bằng bộ vẽ của `tao-slide/engine/` (cùng
  định dạng cảnh) — đừng chép bộ vẽ sang đây; chuyển động nền mới thì thêm kiểu phần tử vào bộ vẽ đó.
- **Ảnh TikTok (`poster/`):** công cụ NỘI BỘ làm ảnh quảng cáo đăng TikTok — KHÔNG có mục navbar/menu, vào thẳng URL — loạt 1–10 ảnh tĩnh
  (mặc định 5, LUÔN khổ dọc 3:4 (1080×1440), xuất JPEG chất lượng tối đa theo độ nét ảnh gốc, ảnh khách chọn cất nguyên file).
  Cả trang là MỘT sân khấu (ảnh cao vừa khít màn + bàn điều khiển, không bảng bên); Mẫu là nút
  mở thẻ nổi ở `sc-acts`, đổi mẫu RIÊNG ảnh đang chọn (nút chân thẻ áp cho cả loạt).
  Bài đăng CHỈ có ảnh + lời (không tên, ngày cưới); không lấy dữ liệu thiệp — ảnh mặc định là bộ ảnh mẫu.
  Mọi thao tác làm THẲNG trên ảnh lớn (kéo/bấm/thả ảnh; bấm vào chữ mở thẻ nổi "Chữ" neo vào khối chữ: lời + màu, nền, độ mờ, cỡ, căn cả khối trái/giữa/phải, căn dòng chữ, "Dùng cho hàng loạt" chép kiểu + nền + vị trí sang các ảnh chọn); nút "Thêm chữ" đặt thêm khối chữ lên ảnh (`frame.texts`, kiểu = phần chữ của một mẫu không `fixedY`, màu/cỡ riêng từng khối — mẫu `full` vì thế phải vẽ chữ được khi `c.photo` không làm gì) — đừng
  thêm lại tab chỉnh kiểu danh sách. Mỗi **mẫu** là MỘT file `templates/<id>.js` đẩy vào `CX_POSTER_TEMPLATES`
  + một thẻ `<script>` sau `poster-kit.js`: khai `style` mặc định + `controls` (dòng nào của thẻ "Chữ"
  dùng được), đọc màu/cỡ/căn dòng từ `c.style` (căn dòng qua `CXPosterKit.alignOf`) (kiểu chữ khách đổi lưu RIÊNG từng ảnh/khối chữ — chép bằng "Dùng cho hàng loạt" xong vẫn sửa độc lập), tâm ngang `c.cx`
  qua `CXPosterKit.clampX`; `full` = mẫu tự vẽ cả khung (ảnh qua `c.photo`), `fixedY` = chữ nằm ô cố định.
  Mẫu nào cũng PHẢI có nền sau chữ (ô, dải, bong bóng, giấy) — không làm mẫu chữ trần/viền/quầng sáng.
  Mẫu vẽ theo khổ 1080 nhân `c.u` và PHẢI trả khung bao chữ (trang dùng để kéo/bấm). Chữ phải nằm ngoài
  vùng giao diện TikTok che — lấy số ở `CXPosterKit.safe(c)`, đừng tự đặt lề. Font mẫu dùng khai ở `fonts`
  của mẫu + thẻ `<link>` của trang. Hoàn tác/làm lại ghi trong `_poSaveDoc` — thay đổi mới của loạt ảnh phải lưu qua đó (hoặc `_poSaveSoon`), không thì Ctrl+Z bỏ sót. Lời/kiểu chữ cất localStorage, ảnh
  khách chọn cất BYTE ở IndexedDB — không lên server.
- **Video quảng cáo (tab admin "Tạo Video Quảng Cáo"):** quay bằng Chrome không giao diện
  ở `scripts/promo-video.mjs`, gắn vào `npm run dev` (đường `/__promo-video/*`) — mở admin
  bằng server khác là không có bộ quay. Sân khấu 9:16 + kịch bản cuộn ở
  `admin/promo-video/stage.*` (xem trước ở tab cũng chính là trang đó); thời gian do
  `clock.js` tiêm vào từng frame giữ, nên hiệu ứng mới của thiệp tự đúng nếu chạy bằng
  timer/rAF/CSS animation. Thứ không được lên video thì đánh dấu `data-no-scan` như ảnh mẫu.
  Video ra `.promo-videos/` (không vào git); ffmpeg lấy từ gói `ffmpeg-static`.
- **Trình phát nhạc:** markup ở `core/components/music-player.js`, logic ở
  `music-player-helper.js` — theme chỉ đánh dấu vai trò bằng `data-cx-music="…"`.
  Có 6 dạng (`bar` · `mini` · `pill` · `square` · `disc` · `ring`); mẫu KHAI dạng
  ở `CX_THEME.music` chứ không tự gọi `build()`, vì `index.js` còn được nạp trong
  iframe rỗng chỉ để đọc bản khai. Mọi mẫu đang neo góc màn (`fixed-corner`); thanh
  ngang (`bar` + `fixed-top`) hiện chưa mẫu nào dùng — khổ neo góc của hai
  dạng không tròn (`pill`, `square`) khai riêng ở `styles/_music-player.css`.
  Nút neo màn hình **không bao giờ hiện ở màn bìa**: chỉ lộ ra khi đã mở bìa VÀ cuộn
  (`data-cx-reveal-on-scroll`) — mẫu không cuộn trang (slide) phải khai `revealOnScroll: 0`.
- **Thành phần thả lên thiệp:** danh mục `core/helpers/element-helper.js`, runtime
  `theme-setting-helper.js`, bảng chọn `05-theme-panel.js`; lưu trong
  `theme_setting.elements` nên không cần changelog DB. Ô màu dùng khoá cố định ở
  `element-color-enum.js` (nạp TRƯỚC `element-helper.js`), số ô tối đa `EL_COLOR_SLOTS` phải
  có sẵn bấy nhiêu hàng chip trong `theme-panel.html` (Coloris chỉ bọc được input đã có
  trong DOM). `pin: true` → widget ghim theo màn hình, khi đó `y` là % chiều cao KHUNG NHÌN.
- **Chỉnh giao diện có ĐÚNG hai mức, không có mức ở giữa:** bộ màu (đổi cả thiệp) và
  chỉnh riêng một phần tử (bấm vào chính nó trên thiệp). Cố ý KHÔNG có control "font/màu
  tiêu đề–nội dung–nhấn–nền" cho toàn thiệp: nó chồng `!important` lên mọi thứ, và
  `background_color` ép nền trang lẫn thân thiệp về cùng một màu nên giết luôn bộ màu.
- **Bộ màu thiệp (`theme_setting.palette`):** danh mục ở `core/helpers/card-palette-helper.js`
  (**chỉ trang Thiết lập nạp** — thiệp lưu sẵn màu nên không cần danh mục), áp ở
  `applyThemeSetting` bằng cách đổ vào `:root { --cx-*-rgb }`, bảng chọn ở
  `05-theme-panel.js`. Bản xem thử MẪU (`?preview=true`) cũng cho khách thử bộ màu (nút
  màu dưới nút ba chấm trên điện thoại / thẻ cạnh khung máy, lõi `cxPreviewPalette` ở
  `core/utils.js`): chỉ nằm ở `?pal=` của URL (cả URL trang ngoài khung máy — link copy mở
  sẵn đúng màu), trộn vào dữ liệu xem thử ở `loadWeddingData`; thiệp thật không đọc nó.
  "Tạo ngay"/"Tạo với AI" ở bản xem thử mang bộ đó sang nháp mới (`opts.palette` của
  `cxStartDraft` → khoá `_pal` của nháp → `_withDraftPalette` ở `13-data.js` đổi thành
  `theme_setting.palette`); đường AI đi qua `?ai=&pal=` của kho mẫu rồi mẫu chọn sẵn của khung chat.
  Lưu trong `theme_setting` nên **không cần changelog DB**. Thêm bộ
  mới phải qua **`npm run check:palette-contrast`** (nền sáng + đủ tương phản chữ/nền);
  `id` đã phát hành thì đừng đổi. **Danh mục này là NƠI DUY NHẤT khai bộ màu** — mẫu
  KHÔNG có bộ riêng (`CX_THEME.palettes` đã gỡ; thiệp từng chọn bộ riêng vẫn giữ màu nhờ bản
  lưu, kể cả `vars`/`dark`/`hold` mà runtime vẫn đọc). Mỗi bộ có **khối tô** `fill` + `on_fill`
  (khối đậm chữ trắng hoặc pastel chữ sẫm) và có thể kèm `giftBox`. Mẫu gắn **`.cx-fill`**
  lên những khối muốn đổ màu chủ đạo khi có bộ (dải ngày cưới, lịch, chân thiệp… — chuẩn là
  `thuan-vo-thuan-chong`); rule `.cx-fill` CHỈ sinh khi có bộ màu (`_cxPaletteRule`) nên
  thiệp không chọn bộ giữ y hình thức gốc. Trong khối, token chữ/nét/nhấn quy về `on_fill`,
  thẻ giấy con gắn `.cx-unfill` để lấy lại token của bộ. Mẫu cần màu khối cho CSS riêng thì
  viết `var(--cx-fill-rgb, <màu gốc>)` — token này không có mặc định ở `:root`. Đang áp bộ
  màu thì `CX_THEME.wishes` (chỉ hợp màu gốc) nhường cho token chung.
  Nút nhạc dùng bảng `--music-*` riêng nên
  `_cxPaletteRule` suy thêm bảng đó từ bộ màu — chỉ khi CÓ bộ, để thiệp không chọn bộ giữ
  nguyên hình thức cũ.
- **`palette.strength` (thanh "Độ đậm", 0–100):** mức **50 = đúng bộ đã khai** và
  `cxPaletteAtStrength()` trả về NGUYÊN object — đó là lý do thiệp cũ giữ y màu, nên đừng
  lưu `strength` khi đang ở 50. Kéo lên thì màu sáng rời xa trắng còn màu tối lún về đen;
  kéo xuống thì mọi màu cùng pha về trắng (kéo màu tối ngược trục đen sẽ đội trần 255 ở
  kênh mạnh nhất → lệch tông). **Nhóm nền (`CX_PALETTE_BG`) đi đường riêng:** nền thiệp
  cưới toàn tông rất nhạt, có ô đúng `#ffffff`, nhân khoảng cách tới trắng của chính nó thì
  chúng đứng yên — nên nhóm này được CỘNG thêm một đoạn theo hướng tông của bộ
  (`_cxTintVector`), cộng chứ không nhân nên chênh lệch giữa các lớp nền giữ nguyên. Chữ
  sáng nằm trên nền tối (`on_accent`/`on_image`/`on_lightbox`) cũng gần trắng nhưng CỐ Ý
  đứng ngoài nhóm đó — nhuộm chúng đậm lên là ăn mất tương phản. Nhạt quá thì chữ mất
  tương phản nên có **chốt WCAG** chỉ biết làm ĐẬM THÊM (`CX_PALETTE_GUARD`) — vì vậy mức
  50 trở lên chốt không đụng gì.
  `check:palette-contrast` cắt thẳng đoạn `[strength-math]` trong `theme-setting-helper.js`
  ra quét cả 21 mức: đổi phép tính thì đừng đổi tên hai dòng mốc đó.
- **Hộp mừng cưới:** danh mục mẫu + runtime ở `core/helpers/gift-box-helper.js`, bảng chọn
  ở `05-theme-panel.js`. Lưu ở `theme_setting.gift_box` (rỗng = hộp của bộ màu đang áp — `giftBox` của bộ trong
  danh mục — rồi tới `CX_THEME.giftBox`, `"none"` = bỏ hộp, còn lại là id mẫu) nên **không cần changelog DB**;
  thêm mẫu = bỏ ảnh nền trong suốt vào `assets/gifts/` rồi thêm một mục vào danh mục, **id
  đã phát hành thì đừng đổi**. **Mẫu thiệp không tự vẽ hộp/phong bao** — chỉ chọn một id
  trong danh mục. Helper che khối `data-cx-gift="qr"` (mẫu quên đánh dấu thì dò khối chứa
  `#groom-qr-img`). Đổi chế độ áp thẳng qua `postMessage` (bảng chọn phải đứng yên để so mẫu).
- **Lời chúc khách mời:** helper dùng chung `core/helpers/wishes-helper.js` (mọi mẫu thiệp
  nạp), lưu ở `guests.wishes` (jsonb; hạn mức 3 lời chúc/khách do Edge Function giữ, KHÔNG
  ràng buộc ở DB), công tắc `weddings.enable_wishes` nằm trong bước RSVP của trang Thiết lập.
  **DẠNG hiện lời chúc** do chủ thiệp chọn ở tab Giao diện (mục "Lời chúc", cạnh Hộp mừng
  cưới), lưu ở `theme_setting.wishes_mode` — rỗng = dạng mẫu khai ở `CX_THEME.wishesMode`,
  mẫu không khai thì `card`. Đa số dạng là MỘT MỤC trong thân thiệp NGAY TRÊN hộp mừng cưới
  (`card`, `paged`, `chat`, `stack`, `spotlight`, `guestbook`); dạng có khung đổi nội dung
  (chồng thẻ, tâm điểm, sổ) xếp mọi lời chúc chung MỘT ô lưới để khung cao bằng lời dài nhất,
  đổi lời không làm thiệp nhảy. Hai dạng `"live"` và `"float"` là DẢI NỔI ghim đáy khung
  nhìn — **chỉ có khi chủ thiệp tự chọn, đừng lấy làm mặc định của mẫu nào**. Dạng tự chạy
  đi qua `_cxWishStartTicker` (bỏ nhịp khi tab ẩn hoặc mục ngoài khung nhìn). **Danh mục dạng là `CX_WISH_MODES`** trong helper — thêm dạng mới là
  thêm một mục ở đó + CSS + một dòng ở `WISH_MODES` (`invitation-setup/js/05-theme-panel.js`),
  KHÔNG rẽ nhánh theo tên dạng ở chỗ khác. **Mẫu thiệp không phải khai markup gì cả.**
  Mục trong thân thiệp **append cuối thân thiệp rồi đẩy lên bằng flex `order`**
  (`_cxWishPlaceSection`) — chèn thẳng vào giữa là mọi selector `:nth-child` đã lưu trong
  `text_overrides` của các mục phía sau lệch một bậc; `applyCustomBlocks` đánh lại order thì
  gọi `window.cxWishPlace()`. Dải nổi (`live`): danh sách trôi lên (cao 1/3 màn qua `--vh`,
  rộng 2/3, dồn mép trái chừa chỗ cho nút nhạc/hộp quà của mẫu), chạy một lượt rồi nghỉ
  `CX_WISH_REPLAY_MS`; quãng đường đo bằng px trong `_cxWishStartRoll` và đo lại qua
  `ResizeObserver` vì lúc dựng `#main-card` còn `display:none`; dải không hiện ở màn bìa lẫn
  màn mở đầu — chỉ hiện khi đã mở bìa VÀ cuộn quá `CX_WISH_SHOW_AT` màn hình.
  Ô "Gửi lời chúc" mở sẵn — đứng TRÊN danh sách ở hai dạng trong thân thiệp, riêng dải nổi
  thì ở đáy; dạng thẻ có dãy chấm chỉ vị trí dưới dải. Ô cao tối đa `CX_WISH_INPUT_ROWS` dòng (lề dọc của ô gõ phải là
  `margin`: padding của textarea nằm trong vùng cuộn nên gõ quá hai dòng là dòng trên bị cắt
  ngang thân chữ). Màu đi qua bộ token riêng `--cx-wish-*` trên `.cx-wsec`/`.cx-wdock`: mặc
  định ăn theo token chung của thiệp (`panel`/`body`/`accent`), mẫu ghi đè bằng
  **`CX_THEME.wishes`** (`text` chữ · `accent` tên khách · `bubble` nền bong bóng/thẻ · `btn`
  nút gửi · `fade` màn phủ neo dải nổi — riêng `bubble` thêm `bubble_to` là nền đổ màu — và
  `opacity`; `btn` không khai thì rơi về `accent`). Màu là phần CỐ ĐỊNH của mẫu: khách KHÔNG
  chỉnh được.
  Cổng chặn "chỉ khách được mời" nằm ở Edge Function `guest-handler`
  (`action=wish` khớp một hàng `guests` theo slug + mã `?g=` (`guests.code`), link cũ theo
  tên + xưng hô — link cũ đã gửi cho khách nên nhánh đó giữ mãi): tham số `name`/
  `relationship` trên link mã hoá bằng khoá nằm trong bundle client nên **giải mã được ở
  client KHÔNG chứng minh gì** — đừng dời phép kiểm tra đó lên trang. Danh sách lời chúc ai
  mở link cũng đọc được (`action=wishes-list`); khách gửi rồi không sửa/xoá, chỉ chủ thiệp
  xoá ở tab Khách mời.
- **XuXi chế độ agent (`ai-chat`):** node `qa`/`collect`/`edit` gọi tool khi bật ở secret
  `CHAT_AGENT_NODES` (trống = đường cũ; agent hỏng tự lùi về đường cũ). Collect/Edit kết thúc bằng
  tool `reply` có tham số = `COLLECT_SCHEMA`/`EDIT_SCHEMA` → sửa schema là sửa cả hai đường. Trạng
  thái thiệp mà XuXi đọc phải đi qua `_shared/wedding-status.ts` (cùng nguồn với thẻ thiệp + màn
  khoá); thêm tool đọc dữ liệu khách thì theo dòng XuXi ở `docs/security-checklist.md` mục C.
  Thiết kế + test: `docs/PLAN-xuxi-agent.md`, `docs/TEST-xuxi-agent.md`. Khung chat là MỘT luồng
  (mặc định hỏi đáp, tự chuyển sang tạo/sửa thiệp; collect/edit giao câu hỏi chen ngang cho qa qua
  tool `answer_question`). Bong bóng có ở mọi trang ứng dụng: trang mới thêm MỘT thẻ
  `js/xuxi-loader.js` sau `config.js` + `auth.js` — không thêm vào trang thiệp `public/themes/*`.
  Tool HÀNH ĐỘNG (`show_button`, `propose_guests`, `set_palette`) không ghi DB, chỉ trả cho client
  (meta `actions` / `guest_plan` / `palette`); thêm khách chỉ ghi khi khách bấm Xác nhận trên thẻ
  (`js/ai-chat-guests.js` → `guest-handler`). **Trong chat không sửa / xoá khách và không xoá gì
  cả** (khách trùng tên → AI dễ sửa nhầm người) — chỉ dẫn sang trang bằng `show_button`.
- **Xưng hô đối lại theo khách:** `core/helpers/xung-ho-helper.js` (`CXXungHo`) tra danh xưng
  của link mời (Cô ↔ cháu, Anh ↔ em…) rồi điền câu khuôn `[data-cx-say="{Chao} ơi, {ta}…"]`.
  Mẫu nào dùng thì tự nạp + gọi `CXXungHo.apply()` trong `renderWedding`; thêm danh xưng
  mới vào `GUEST_RELATIONS` thì thêm một hàng ở `TABLE` của helper, không thì nó xưng như "Bạn".
- **Mẫu văn bản (preset):** danh mục + CSS ở `core/helpers/text-preset-helper.js` (nạp TRƯỚC
  `theme-setting-helper.js`), thêm mẫu chỉ sửa file đó. Lưu trong `custom_blocks` dạng
  `{type:"preset", preset, parts}`, id thật của part là `<blockId>__<key>`. Cỡ chữ viết bằng
  `em` để phóng cả cụm cân đối.
- **Bàn phím ảo che ô gõ — khai `data-kb` trên KHUNG chứa ô** (`core/helpers/kb-avoid.js`,
  nạp ở loader Thiết lập và iframe `guests/`): `scroll` (khung cuộn), `lift` (lớp nền popup
  `fixed inset-0`, hộp đánh dấu `data-kb-box`), `shift` (tấm neo đáy). Trang Thiết lập không
  cuộn nên popup/khung mới có ô gõ mà không khai là ô nằm dưới bàn phím. Đừng thêm lại
  `interactive-widget=overlays-content` vào thẻ viewport: Android sẽ không co visualViewport,
  mọi phép đo bàn phím ra 0.
- **Khối cao "một màn" — luôn qua `--vh`, đừng dùng `dvh`/`svh` trần.**
  `core/helpers/vh-lock.js` (tự chạy khi nạp) khoá chiều cao một màn thành px: Chrome di
  động ẩn thanh URL bằng cách RESIZE webview nên với trang web đó là đổi khổ cửa sổ thật,
  `dvh`/`svh` đều tính lại theo và khối phình dần lúc vuốt. Viết
  `min-height: calc(var(--vh, 1vh) * 100)` rồi `calc(var(--vh, 1svh) * 100)` — thêm một
  dòng `100svh` trần sau đó là đè mất `--vh`. Trang mới cần thì tự thêm thẻ script (thiệp
  và trang chủ đã có); thiếu thì lùi về `1svh`, đúng khổ nhưng kém ổn định.
- **Chặn zoom: mọi trang `index.html` nạp `core/helpers/no-zoom.js` trong `<head>`** — trang
  mới cũng phải thêm (`base-theme` có sẵn). Safari iOS bỏ qua `user-scalable=no` của thẻ
  viewport, nên thiếu thẻ script là trang đó chụm hai ngón vẫn zoom được. Ngay sau nó là
  `core/helpers/no-inspect.js` (chặn chuột phải + phím tắt DevTools, bỏ qua ở localhost) —
  chỉ để làm khó người dùng phổ thông, KHÔNG phải bảo mật. `admin/` không nạp.
- **Sơ đồ Mermaid:** sửa sơ đồ thì đồng bộ luôn bảng roadmap + text mô tả bên dưới.
- **Trần số thiệp mỗi tài khoản:** một tài khoản chỉ giữ được `MAX_WEDDINGS_PER_USER`
  thiệp TỔNG CỘNG (nháp đã lưu + đã xuất bản + nháp chỉ nằm trong trình duyệt). Server
  chỉ thấy hàng DB: số + phép đếm ở `supabase/functions/_shared/wedding-limits.ts`,
  CẢ HAI đường tạo hàng `weddings` phải hỏi qua đó — POST của `wedding-admin` và
  `upsert` của `payment-handler` — sót một chỗ là còn đường tạo thiệp không giới hạn.
  `CONFIG.maxWeddings` là bản sao để UI chặn sớm, đổi phải đổi cả hai; phía client cộng
  thêm nháp trên máy (`listUsedWeddingIds`) và chặn ở `_create` của `draft-start.js`.
- **Gói Free** (khác dùng thử 3 ngày): thiệp chưa thanh toán mà khách đã chọn Free
  ở trang thanh toán → `weddings.free_side` (bên được mở). Luật + con số ở `FREE_PLAN` của
  `_shared/plans.ts`; cắt dữ liệu CHỈ ở đường công khai `?slug=` (`applyFreeLimits`) — đường
  `?id=` của trình chỉnh sửa luôn đủ, cắt ở đó là lần lưu sau ghi đè mất dữ liệu. **Mỗi tài
  khoản 1 thiệp Free** (`hasOtherFreeWedding`, 409 `FREE_LIMIT`). Hết `FREE_PLAN.views` lượt
  xem là khoá (403 `VIEW_LIMIT`) — trần áp cho MỌI thiệp chưa thanh toán, dùng thử lẫn Free
  chung một bộ đếm từ lần xuất bản đầu (`countsViews`): lượt đếm ở bảng `wedding_stats`, trang
  thiệp ghi qua `POST wedding-admin?resource=view` — đi thẳng Edge Function vì GET `?slug=` bị
  worker cache.
  Xem `docs/cleanup-retention.md`.
- **Thành viên thiệp** (tên hiện cho khách: "Chia sẻ quyền quản lý"): chủ thiệp mời 1 người (bảng `wedding_members`, theo email) cùng
  quản lý KHÁCH MỜI, giới hạn theo bên — không sửa thiệp, không thanh toán, không có ở gói
  chỉ mở một bên (Free, Cơ bản — `isOneSide`). Quyền chỉ kiểm ở `authorize` của `guest-handler`; thêm thao tác khách mời mới
  phải đi qua đó (và `denySide`). Mời/gỡ ở thẻ thiệp của `/guest-list/`
  (`core/helpers/member-sheet.js`); thiệp được mời cũng hiện ở đó (`action=shared`).
- **Dọn dẹp tự động (XOÁ HẲN dữ liệu):** thiệp chưa thanh toán, thiệp hết hạn gói
  có thời hạn (Cơ bản, Premium) và nháp bỏ quên bị cron xoá vĩnh viễn; thiệp hết hạn dùng thử/hết hạn gói bị khoá
  với khách mời. Số ngày ở `CONFIG.retention` **và**
  biến `RETENTION_DAYS` của Edge Function — hai nơi, đổi phải đổi cả hai. Đụng tới `expires_at`,
  hạn giữ dữ liệu hay màn khoá thì đọc `docs/cleanup-retention.md` trước.

## Phân quyền

- 🔐 **Admin** — `/admin`, cần `ADMIN_SECRET_TOKEN`
- 👤 **Customer** — quản lý thiệp qua UUID/slug
- 🌐 **Public** — landing page, trang thiệp `/your-slug`
