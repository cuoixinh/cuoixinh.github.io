// Gắn bong bóng Trợ lý XuXi vào một trang: nạp lần lượt các file khung chat cần, bỏ qua file
// trang đã có sẵn. Trang chỉ cần MỘT thẻ <script> này, đặt SAU core/config.js + core/auth.js
// (và supabase-js, lucide như mọi trang ứng dụng). Trang chủ, Mẫu thiệp, Thiết lập tự nạp đủ
// bộ nên không dùng file này. KHÔNG đặt vào trang thiệp (public/themes/*) — trang của khách mời.
(function () {
  if (window.cxOpenAiChat) return;
  // Thứ tự = thứ tự nạp: ai-chat-media đứng TRƯỚC ai-assistant (xem đầu js/ai-assistant.js).
  const FILES = [
    "core/helpers/icon.js",
    "core/cache-util.js",
    "core/dal/templates-dal.js",
    "core/helpers/draft-start.js",
    "core/helpers/device-id.js",
    "core/dal/ai-chat-dal.js",
    "core/helpers/ai-files.js",
    "core/helpers/image-helper.js",
    "core/helpers/image-pick.js",
    "core/helpers/theme-decl.js",
    "js/ai-chat-media.js",
    "js/ai-assistant.js",
  ];
  const v = typeof CX_VERSION === "string" ? "?v=" + encodeURIComponent(CX_VERSION) : "";
  const has = (f) =>
    [...document.scripts].some((s) => (s.getAttribute("src") || "").split("?")[0].endsWith(f));
  const load = (f) =>
    new Promise((done) => {
      const s = document.createElement("script");
      s.src = "/" + f + v;
      // Hỏng một file thì nạp tiếp: phần lớn phụ thuộc là tuỳ chọn (gọi qua `?.`).
      s.onload = s.onerror = done;
      document.body.appendChild(s);
    });
  (async () => {
    for (const f of FILES) if (!has(f)) await load(f);
  })();
})();
