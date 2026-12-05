// ============================================================
// UTILS.JS - Shared utility functions for all templates
// ============================================================

// ============= CONFIGURATION =============
const ENCRYPTION_KEY = CONFIG.security.encryptionKey;
const STORAGE_BASE_URL = CONFIG.cloudflare.imageProxy || CONFIG.supabase.storageUrl;

// ============= DOM HELPERS =============

/** Escape ký tự HTML — dùng khi buộc phải ghép chuỗi vào innerHTML. */
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setText(id, value, placeholder = "") {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = value || placeholder;
  // Đánh dấu "văn bản bind từ dữ liệu/thiết lập" để trình chỉnh giao diện KHÓA sửa
  // trực tiếp (muốn đổi phải vào tab Thiết lập). setText dùng chung mọi theme nên
  // 1 chỗ này phủ gần hết text bound.
  el.setAttribute("data-cx-bound", "1");
}

function setAttr(id, attr, value, placeholder = "") {
  const el = document.getElementById(id);
  if (!el) return;
  el.setAttribute(attr, value || placeholder);
}

function setImageWithRing(id, filename) {
  const el = document.getElementById(id);
  if (!el) return;

  const url = getImageUrl(filename);
  el.setAttribute("src", url);

  // Get parent container
  const container = el.parentElement;
  if (!container) return;

  // If no image (placeholder), remove ring classes
  if (!filename) {
    container.classList.remove("ring-1", "ring-white/80");
  } else {
    // Has image, add ring classes if not present
    if (!container.classList.contains("ring-1")) {
      container.classList.add("ring-1", "ring-white/80");
    }
  }
}

/**
 * UUID v4 bằng nguồn ngẫu nhiên MẬT MÃ. `Math.random()` không phải nguồn ngẫu
 * nhiên an toàn — id sinh ra từ nó đoán được, mà mấy id này đi vào link quản lý
 * thiệp. `crypto.randomUUID` cần HTTPS/localhost; ngữ cảnh khác thì lùi về
 * getRandomValues (vẫn an toàn), chỉ khi không có cả hai mới dùng Math.random.
 */
function cxUUID() {
  if (typeof crypto !== "undefined") {
    if (crypto.randomUUID) return crypto.randomUUID();
    if (crypto.getRandomValues) {
      const b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40; // version 4
      b[8] = (b[8] & 0x3f) | 0x80; // variant
      const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ============= IMAGE HELPERS =============

function getImageUrl(filename) {
  if (!filename) {
    return createPlaceholderSVG("Chưa có ảnh");
  }
  // Check if it's already a full URL, blob URL, data URL, or relative path
  if (
    filename.startsWith("http") ||
    filename.startsWith("blob:") ||
    filename.startsWith("data:") ||
    filename.startsWith("../") ||
    filename.startsWith("./") ||
    filename.startsWith("/")
  ) {
    return filename;
  }
  return `${STORAGE_BASE_URL}/${filename}`;
}

// Ảnh chỉ dùng được ở máy đang mở tab này → không bao giờ được lưu.
const _LOCAL_ONLY_IMAGE_RE = /^(blob:|data:)/i;

// Gỡ mọi tham chiếu ảnh cục bộ khỏi payload trước khi lưu: 5 ô ảnh đơn,
// gallery_images và ảnh từng mốc của love_story/timeline. `blob:` là URL xem trước
// sống theo tab của đúng máy này — lưu xuống là thiệp thật trỏ vào hư không.
// wedding-admin đã chặn bằng isSafeImageRef(), nhưng bản nháp localStorage KHÔNG
// đi qua Edge Function nào nên đây là chỗ duy nhất chặn được đường đó.
// Ô ảnh đơn về null = "chưa có ảnh", đúng hiện trạng: ảnh vẫn còn nằm chờ trong
// pendingUploads/IndexedDB.
function _dropLocalOnlyImageRefs(payload) {
  const bad = (v) => typeof v === "string" && _LOCAL_ONLY_IMAGE_RE.test(v.trim());

  for (const f of [
    "cover_image_url",
    "groom_image_url",
    "bride_image_url",
    "groom_qr_url",
    "bride_qr_url",
  ]) {
    if (bad(payload[f])) {
      console.warn(`Bỏ ảnh cục bộ chưa upload ở ${f}:`, payload[f]);
      payload[f] = null;
    }
  }

  if (Array.isArray(payload.gallery_images)) {
    payload.gallery_images = payload.gallery_images.filter((v) => !bad(v));
  }

  // love_story/timeline: saveAll lấy từ <input hidden> nên là CHUỖI JSON, còn
  // _doAutoSave gửi mảng thật — nhận cả hai dạng và trả về đúng dạng đã nhận.
  for (const key of ["love_story", "timeline"]) {
    const raw = payload[key];
    let arr = raw;
    if (typeof raw === "string") {
      try {
        arr = JSON.parse(raw);
      } catch {
        continue;
      }
    }
    if (!Array.isArray(arr) || !arr.some((it) => it && bad(it.image_url))) continue;
    const cleaned = arr.map((it) =>
      it && bad(it.image_url) ? { ...it, image_url: null } : it,
    );
    payload[key] = typeof raw === "string" ? JSON.stringify(cleaned) : cleaned;
  }
}

/**
 * URL ảnh đã SẴN SÀNG nhét vào `src="..."` của chuỗi innerHTML: chặn scheme lạ
 * rồi escape dấu nháy. Dùng thay `getImageUrl()` ở MỌI chỗ ghép chuỗi HTML —
 * `getImageUrl` trả nguyên giá trị trong DB, mà giá trị đó do khách nhập nên
 * chứa được dấu `"` để thoát khỏi thuộc tính (stored XSS).
 * Gán bằng `el.src = getImageUrl(...)` thì không cần hàm này (không có parser HTML).
 */
function cxImgSrc(filename) {
  const url = getImageUrl(filename);
  // Chỉ nhận http(s), blob:, data:image và đường dẫn tương đối. `javascript:` và
  // mọi scheme khác → về ảnh giữ chỗ.
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    const ok =
      /^https?:\/\//i.test(url) ||
      /^blob:/i.test(url) ||
      /^data:image\//i.test(url);
    if (!ok) return escapeHtml(createPlaceholderSVG("Ảnh không hợp lệ"));
  }
  return escapeHtml(url);
}

/**
 * Giá trị `object-position` an toàn từ điểm lấy nét đọc ở DB. Trả về đúng dạng
 * "50% 50%" — ép về SỐ nên không chèn được gì vào thuộc tính style.
 */
function cxFocal(fp) {
  const n = (v) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50;
  };
  return `${n(fp && fp.x)}% ${n(fp && fp.y)}%`;
}

function createPlaceholderSVG(text = "Chưa có ảnh") {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
      <rect width="400" height="400" fill="#f5f5f5"/>
      <g transform="translate(200, 170)">
        <rect x="-35" y="-20" width="70" height="48" rx="5" fill="#d0d0d0"/>
        <path d="M -16,-20 L -10,-28 L 10,-28 L 16,-20 Z" fill="#d0d0d0"/>
        <circle cx="0" cy="4" r="18" fill="#e0e0e0"/>
        <circle cx="0" cy="4" r="12" fill="#f0f0f0"/>
        <circle cx="22" cy="-10" r="3" fill="#e0e0e0"/>
      </g>
      <text x="200" y="250" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#c0c0c0" font-weight="300" letter-spacing="0.5">${escapeHtml(text)}</text>
    </svg>
  `;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

// ============= MAP HELPERS =============

/** Lấy URL embed Google Maps sạch từ HTML iframe (hoặc trả lại nguyên URL). */
// Host được phép nhúng bản đồ. Giá trị này vào thẳng `iframe.src` trên trang
// thiệp công khai, nên không thể nhận URL tuỳ ý: `javascript:` là chạy mã trên
// origin của mình, còn một https:// lạ là trang lừa đảo đội lốt thiệp cưới.
const CX_MAP_HOSTS = ["www.google.com", "maps.google.com", "google.com"];

/**
 * Chuỗi khách dán vào ô bản đồ (URL trần hoặc cả thẻ <iframe>) → URL nhúng SẠCH,
 * hoặc "" nếu không thuộc Google Maps. Nơi gọi coi "" là "chưa có bản đồ".
 */
function extractMapEmbedUrl(value) {
  if (!value) return "";

  // Giải mã HTML entity bằng ngữ cảnh RCDATA của <textarea> (không chạy script).
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  const decoded = textarea.value;

  let candidate = decoded;
  if (decoded.includes("<iframe") && decoded.includes("src=")) {
    const srcMatch = decoded.match(/src=["']([^"']+)["']/);
    if (srcMatch && srcMatch[1]) candidate = srcMatch[1];
  }

  candidate = String(candidate).trim();
  if (!candidate) return "";

  try {
    const u = new URL(candidate, "https://www.google.com");
    if (u.protocol !== "https:") return "";
    if (!CX_MAP_HOSTS.includes(u.hostname)) return "";
    return u.href;
  } catch (e) {
    return "";
  }
}

/**
 * URL nhúng (đã qua extractMapEmbedUrl) → link MỞ Google Maps ở tab mới. Link nhúng
 * chỉ chạy trong iframe, mở thẳng là Google báo "must be used in an iframe".
 * Lấy `q=` (dạng bảng chọn bản đồ sinh ra) hoặc toạ độ !3d/!2d trong `pb=` (iframe
 * khách dán từ Google); không đọc được gì thì trả trang Google Maps chung.
 */
function cxMapOpenUrl(embedUrl) {
  if (!embedUrl) return "";
  const search = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  try {
    const u = new URL(embedUrl);
    const q = u.searchParams.get("q");
    if (q) return search(q);
    const pb = u.searchParams.get("pb") || "";
    const lat = pb.match(/!3d(-?\d+(?:\.\d+)?)/);
    const lng = pb.match(/!2d(-?\d+(?:\.\d+)?)/);
    if (lat && lng) return search(`${lat[1]},${lng[1]}`);
  } catch (e) {}
  return "https://www.google.com/maps";
}

// ============= ENCRYPTION HELPERS =============

function encryptData(text) {
  if (!text) return "";
  try {
    const encrypted = CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
    return encodeURIComponent(encrypted);
  } catch (error) {
    console.error("Encryption error:", error);
    throw new Error("Lỗi mã hóa dữ liệu");
  }
}

function decryptData(encryptedText) {
  if (!encryptedText) return "";
  try {
    // Link bị giải mã một lớp khi copy/dán (Zalo, Messenger…) thì `%2B` thành `+` trần, và
    // URLSearchParams đọc `+` thành dấu cách — base64 không có dấu cách nên trả lại `+`.
    const decoded = decodeURIComponent(encryptedText).replace(/ /g, "+");
    const decrypted = CryptoJS.AES.decrypt(decoded, ENCRYPTION_KEY);
    return decrypted.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    console.error("Decryption error:", error);
    return "";
  }
}

// ============= PREVIEW MODE HELPERS =============

// Khách giả lập của nút "Xem với tư cách khách mời" ở bản xem thử mẫu (menu
// khung máy ở theme-boot.js + bảng gợi ý cuối thiệp).
const CX_DEMO_GUEST = { name: "Ngọc Ánh", rel: "Em" };

function isPreviewMode() {
  return window.location.search.includes("preview=true");
}

/**
 * Chặn thao tác GHI khi đang xem thử: hiện toast rồi trả về true để nơi gọi
 * `return` sớm. Thiệp THẬT thì trả về false ngay, không hiện gì.
 */
function showPreviewAlert() {
  if (!isPreviewMode()) return false;

  const toast = document.createElement("div");
  // Căn giữa bằng inset-x-0 + mx-auto, KHÔNG dùng -translate-x-1/2: keyframe
  // fadeIn cũng đặt `transform` (translateY) nên nó ghi đè phần dời trái 50% —
  // toast sẽ chạy từ mép phải rồi giật về giữa lúc animation kết thúc.
  // max-w hẹp để câu dài xuống dòng thay vì kéo thành một dải chữ vắt ngang màn.
  toast.className = "fixed top-5 inset-x-0 mx-auto w-max max-w-[240px] z-[10000] px-5 py-2.5 rounded-lg text-[13px] leading-snug text-center text-white shadow-md animate-fade-in";
  toast.style.background = "rgb(var(--card-blush-300-rgb)/0.95)";
  toast.textContent = "Chức năng này không khả dụng ở chế độ xem thử";
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s";
    setTimeout(() => toast.remove(), 300);
  }, 2000);

  return true;
}

// ============= BỘ MÀU Ở BẢN XEM THỬ MẪU =============
// Khách đang xem thử mẫu được đổi bộ màu để hình dung — CHỈ bản xem thử: thiệp thật luôn
// dựng theo theme_setting.palette chủ thiệp đã lưu. Lựa chọn nằm ở ?pal= của URL nên nạp
// lại khung (bật "khách mời") vẫn giữ; áp bằng chính applyThemeSetting như thiệp thật.
// Lối vào: nút màu neo mép phải (điện thoại, initPreviewSuggest) và thẻ cạnh khung máy (theme-boot.js).
const CX_PREV_PAL_DEFAULT = "Mặc định";
let _cxPrevPalBase; // theme_setting của dữ liệu xem thử, chưa trộn ?pal= (undefined = chưa nạp)
let _cxPrevPalCat = null;

// Bản xem thử mẫu thật sự: không phải khung của trang Thiết lập (source=live) hay iframe
// của trang khác — chỉ trang đứng riêng hoặc nằm trong khung máy của chính nó (shell=0).
function _cxPrevPalOn() {
  const q = new URLSearchParams(window.location.search);
  if (q.get("preview") !== "true" || q.get("source") === "live") return false;
  return window.self === window.top || q.get("shell") === "0";
}

// Danh mục chung chỉ trang Thiết lập nạp sẵn; ở đây nạp lúc cần (khai `const` nên chỉ một lần).
function _cxPrevPalCatalog() {
  if (window.CX_PALETTES) return Promise.resolve(window.CX_PALETTES);
  if (!_cxPrevPalCat) {
    _cxPrevPalCat = new Promise((done) => {
      const s = document.createElement("script");
      const v = typeof CX_VERSION !== "undefined" ? "?v=" + CX_VERSION : "";
      s.src = "/core/helpers/card-palette-helper.js" + v;
      s.onload = () => done(window.CX_PALETTES || []);
      s.onerror = () => {
        _cxPrevPalCat = null;
        done([]);
      };
      document.head.appendChild(s);
    });
  }
  return _cxPrevPalCat;
}

/** Các lựa chọn: "Mặc định" (màu khai của mẫu) rồi danh mục chung. */
async function cxPreviewPalettes() {
  const cat = await _cxPrevPalCatalog();
  return [
    { id: "", name: CX_PREV_PAL_DEFAULT, p: (window.CX_THEME && window.CX_THEME.palette) || null },
    ...cat.map((p) => ({ id: p.id, name: p.name, p })),
  ];
}

// Lấy đúng phần đem lưu như trang Thiết lập.
async function _cxPrevPalValue(id) {
  if (!id) return null;
  await _cxPrevPalCatalog();
  return typeof cxPaletteValue === "function" ? cxPaletteValue(id) : null;
}

function cxPreviewPaletteId() {
  return _cxPrevPalOn() ? new URLSearchParams(window.location.search).get("pal") || "" : "";
}

/** wedding-helper gọi ở nhánh xem thử: nhớ bản gốc, trả bản đã trộn bộ màu của ?pal=. */
async function cxPreviewPaletteSetting(setting) {
  if (!_cxPrevPalOn()) return setting;
  if (typeof setting === "string") {
    try {
      setting = JSON.parse(setting);
    } catch (e) {
      setting = null;
    }
  }
  const base = setting && typeof setting === "object" ? setting : {};
  _cxPrevPalBase = base;
  const pal = await _cxPrevPalValue(cxPreviewPaletteId());
  return pal ? { ...base, palette: pal } : base;
}

/** Đổi bộ màu tại chỗ (id rỗng = màu của mẫu). Hộp mừng cưới chỉ dựng lại khi hộp mặc định đổi. */
async function cxPreviewPalette(id) {
  if (!_cxPrevPalOn()) return;
  const pal = await _cxPrevPalValue(id);
  if (id && !pal) return;
  const url = new URL(window.location.href);
  if (pal) url.searchParams.set("pal", id);
  else url.searchParams.delete("pal");
  history.replaceState(history.state, "", url);
  // Dữ liệu chưa về: lượt nạp đó tự đọc ?pal= vừa ghi.
  if (_cxPrevPalBase === undefined || typeof applyThemeSetting !== "function") return;
  const s = pal ? { ..._cxPrevPalBase, palette: pal } : _cxPrevPalBase;
  const boxBefore = window.CX_PALETTE_ON && window.CX_PALETTE_ON.giftBox;
  applyThemeSetting(s);
  const boxAfter = window.CX_PALETTE_ON && window.CX_PALETTE_ON.giftBox;
  if (boxBefore !== boxAfter && typeof applyGiftBox === "function") applyGiftBox(s);
}

/** Bộ màu đang thử — trang đã hoá khung máy (theme-boot.js) thì hỏi iframe bên trong. */
function cxPreviewPaletteNow() {
  const f = document.querySelector("iframe.cx-pshell-view");
  try {
    const id = f && f.contentWindow && f.contentWindow.cxPreviewPaletteId && f.contentWindow.cxPreviewPaletteId();
    if (typeof id === "string") return id;
  } catch (e) {
    /* khác origin: lùi về URL của trang này */
  }
  return cxPreviewPaletteId();
}

/** "Tạo với AI" từ bản xem thử: sang kho mẫu, mang theo bộ màu đang thử để nháp dựng đúng màu đó. */
function cxPreviewAiHref(theme) {
  const pal = cxPreviewPaletteNow();
  return "/theme-template/?ai=" + encodeURIComponent(theme) + (pal ? "&pal=" + encodeURIComponent(pal) : "");
}

/** Dãy ô màu dùng chung cho hai lối vào; trang gắn click theo data-pal. */
function cxPreviewPaletteSwatches(list, cur, cls) {
  const hex = (v) => (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v) ? v : "");
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return list
    .map((o) => {
      const p = o.p || {};
      const c = [hex(p.band || p.surface || p.card_bg), hex(p.accent_soft), hex(p.accent), hex(p.heading)];
      const bg = c.every(Boolean)
        ? ` style="background:conic-gradient(${c[0]} 0 50%, ${c[1]} 0 66.6%, ${c[2]} 0 83.3%, ${c[3]} 0)"`
        : "";
      return (
        `<button type="button" class="${cls}" data-pal="${esc(o.id)}" title="${esc(o.name)}" aria-label="${esc(o.name)}"` +
        ` aria-pressed="${o.id === cur ? "true" : "false"}">` +
        `<span class="cx-ppal-dot"${bg}></span><span class="cx-ppal-lb">${esc(o.name)}</span></button>`
      );
    })
    .join("");
}

// ============= VIEWPORT HELPERS =============
// Khoá --vh đã chuyển sang core/helpers/vh-lock.js — trang chủ cũng cần nó mà
// lại không nạp file này. File đó tự chạy khi nạp, không phải gọi gì.

// ============= URL HELPERS =============

// Slug thiệp đang mở: link /<slug> do worker dựng (window.__CX_ROUTE) → ?slug= →
// luồng 404.html cũ. Nhớ kết quả: hàm bị gọi nhiều lần mà nhánh cuối xoá
// sessionStorage ngay lần đầu, các lần sau sẽ ra null.
let _cxSlugMemo;
function getSlugFromUrl() {
  if (_cxSlugMemo === undefined) _cxSlugMemo = _cxReadSlug();
  return _cxSlugMemo;
}

function _cxReadSlug() {
  if (window.__CX_ROUTE?.slug) return window.__CX_ROUTE.slug;
  const urlParams = new URLSearchParams(window.location.search);
  let slug = urlParams.get("slug");

  // Check sessionStorage for redirect from 404.html
  const redirectPath = sessionStorage.getItem("redirect");
  const redirectSearch = sessionStorage.getItem("search");

  if (redirectPath && !slug) {
    // Get slug from path
    slug = redirectPath
      .split("/")
      .filter((p) => p)
      .pop();

    // Merge redirect params with current params
    if (redirectSearch) {
      const redirectParams = new URLSearchParams(redirectSearch);
      redirectParams.forEach((value, key) => {
        if (!urlParams.has(key)) {
          urlParams.set(key, value);
        }
      });
    }

    // Restore original URL using History API
    const newUrl =
      window.location.origin + redirectPath + (redirectSearch || "");
    window.history.replaceState(null, "", newUrl);

    // Clear sessionStorage
    sessionStorage.removeItem("redirect");
    sessionStorage.removeItem("search");
  }

  return slug;
}

function isGroomSide() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get("isGroom") !== "false";
}

// ============= EXPORT FOR GLOBAL USE =============
// All functions are already in global scope, no need to export

// ============= IMAGE CROP HELPERS =============

/**
 * Mở modal cắt ảnh QR (tỉ lệ 1:1). Có `giftInfo` thì xem trước theo kiểu block
 * Hộp Mừng Cưới (tên NH / STK / chủ TK).
 */
function openImageCropModal(file, callback, giftInfo) {
  const sheet = openBottomSheet({
    id: 'crop-modal',
    title: 'Căn chỉnh ảnh QR Code',
    onClose: () => {
      if (window._currentCropper) {
        window._currentCropper.destroy();
        window._currentCropper = null;
      }
      window._cropCallback = null;
      window._closeCropSheet = null;
    },
  });
  if (!sheet) return;
  window._closeCropSheet = sheet.close;

  // QR: xem trước như block Hộp Mừng Cưới (tên NH / STK / chủ TK); ảnh khác: ô vuông đơn giản.
  const previewBlock = giftInfo
    ? `
        <div class="flex-shrink-0 flex flex-col gap-2">
          <p class="text-xs font-semibold text-gray-500">Xem trước trên thiệp</p>
          <div class="rounded-2xl p-4" style="background:linear-gradient(160deg,rgb(var(--surface-tint-rgb)),rgb(var(--surface-tint-warm-rgb)));">
            <div class="flex flex-col gap-1.5 items-center">
              <div id="crop-gift-label" class="text-[11px] text-[rgb(var(--text-caption-rgb))]">Chú Rể</div>
              <div class="bg-white rounded-2xl p-2 shadow-md">
                <div id="crop-preview" class="w-[92px] h-[92px] overflow-hidden"></div>
              </div>
              <div class="flex flex-col gap-0.5 items-center text-center max-w-full">
                <div id="crop-gift-bankname" class="text-[11px] text-[rgb(var(--text-label-rgb))] truncate max-w-[240px]">----------------</div>
                <div id="crop-gift-number" class="text-[13px] text-[rgb(var(--text-heading-rgb))] font-medium truncate max-w-[240px]">------------</div>
                <div id="crop-gift-owner" class="text-[12px] text-[rgb(var(--text-heading-rgb))] font-semibold truncate max-w-[240px]">--------------------</div>
              </div>
            </div>
          </div>
        </div>`
    : `
        <div class="flex items-center gap-3">
          <p class="text-xs font-semibold text-gray-500 shrink-0">Xem trước</p>
          <div id="crop-preview" class="w-16 h-16 rounded-xl overflow-hidden bg-gray-100 border border-rose-200 shrink-0"></div>
        </div>`;

  sheet.body.innerHTML = `
    <div class="p-4 sm:p-5 flex-1 flex flex-row min-h-0 gap-3 sm:gap-4">
      <!-- TRÁI: ảnh upload để cắt -->
      <div class="flex-1 min-w-0 flex flex-col gap-2">
        <div class="bg-gray-100 rounded-xl overflow-hidden relative flex-1 min-h-0">
          <div id="crop-loading" class="absolute inset-0 flex items-center justify-center bg-gray-100">
            <div class="text-center">
              <div class="inline-block w-10 h-10 border-4 border-pink-500 border-t-transparent rounded-full animate-spin"></div>
              <p class="text-sm text-gray-500 mt-3">Đang tải ảnh...</p>
            </div>
          </div>
          <img id="crop-image" src="" alt="Crop" class="max-w-full opacity-0" />
        </div>
        <p class="text-[11px] sm:text-xs text-gray-400 text-center flex-shrink-0">Dùng 2 ngón tay hoặc cuộn chuột để zoom, kéo để di chuyển</p>
      </div>
      <!-- PHẢI: xem trước -->
      <div class="flex-shrink-0 w-40 sm:w-56 flex flex-col justify-center overflow-y-auto">
        ${previewBlock}
      </div>
    </div>
  `;
  window.lucide?.createIcons({ root: sheet.footer });

  // Đổ thông tin ngân hàng (textContent để an toàn với input người dùng)
  if (giftInfo) {
    const setTxt = (id, val, fallback) => {
      const el = document.getElementById(id);
      if (el) el.textContent = (val && String(val).trim()) || fallback;
    };
    setTxt('crop-gift-label', giftInfo.label, 'Chú Rể');
    setTxt('crop-gift-bankname', giftInfo.bankName, '----------------');
    setTxt('crop-gift-number', giftInfo.bankNumber, '------------');
    setTxt('crop-gift-owner', giftInfo.bankOwner, '--------------------');
  }
  sheet.footer.innerHTML = `
    <div class="px-4 pb-4 flex gap-2">
      <x-button variant="outline" tone="neutral" onclick="closeCropModal()" class="flex-1">Hủy</x-button>
      <x-button onclick="applyCrop()" class="flex-1">
        <i data-lucide="check" class="mr-1" style="width:16px;height:16px"></i>Áp dụng
      </x-button>
    </div>
  `;

  // Load image
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = document.getElementById("crop-image");
    const loading = document.getElementById("crop-loading");

    img.onload = () => {
      // Hide loading, show image
      loading.style.display = "none";
      img.style.opacity = "1";

      // Initialize Cropper.js after image is fully loaded
      const cropper = new Cropper(img, {
        aspectRatio: 1,
        viewMode: 1,
        dragMode: "move",
        autoCropArea: 1,
        restore: false,
        guides: true,
        center: true,
        highlight: false,
        cropBoxMovable: false,
        cropBoxResizable: false,
        toggleDragModeOnDblclick: false,
        zoomOnWheel: true,
        zoomOnTouch: true,
        preview: "#crop-preview",
      });

      // Store cropper instance globally
      window._currentCropper = cropper;
      window._cropCallback = callback;
    };

    img.onerror = () => {
      loading.innerHTML = `
        <div class="text-center">
          <i data-lucide="circle-alert" class="text-4xl text-red-500 mb-3" style="width:16px;height:16px"></i>
          <p class="text-sm text-red-600">Không thể tải ảnh</p>
        </div>
      `;
      window.lucide?.createIcons({ root: loading });
    };

    img.src = e.target.result;
  };

  reader.readAsDataURL(file);
}

/** Vuốt xuống để đóng bottom-sheet modal. Trả về hàm cleanup. */
function _setupBottomSheetSwipe(cardEl, closeFn) {
  if (!cardEl) return () => {};
  let startY = 0, deltaY = 0, active = false;

  function onStart(e) {
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    if (clientY - cardEl.getBoundingClientRect().top > 80) return;
    startY = clientY; deltaY = 0; active = true;
    cardEl.style.transition = "none";
    cardEl.style.userSelect = "none";
  }
  function onMove(e) {
    if (!active) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    deltaY = Math.max(0, y - startY);
    cardEl.style.transform = `translateY(${deltaY}px)`;
  }
  function onEnd() {
    if (!active) return;
    active = false;
    cardEl.style.userSelect = "";
    if (deltaY > 100) {
      cardEl.style.transition = "transform 0.25s cubic-bezier(0.32,0.72,0,1)";
      cardEl.style.transform = "translateY(100%)";
      setTimeout(closeFn, 240);
    } else {
      cardEl.style.transition = "transform 0.2s ease";
      cardEl.style.transform = "translateY(0)";
    }
  }

  cardEl.addEventListener("touchstart", onStart, { passive: true });
  cardEl.addEventListener("mousedown", onStart);
  // non-passive so preventDefault() can block page scroll during drag
  cardEl.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd);
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onEnd);

  return function cleanup() {
    cardEl.removeEventListener("touchmove", onMove);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onEnd);
  };
}

/**
 * Dựng khung bottom-sheet modal (overlay → handle → header → body → footer),
 * kèm khoá cuộn body, vuốt-để-đóng, nút X, z-index.
 * @returns {{body:HTMLElement, footer:HTMLElement, close:Function}|null}
 *   null nếu đã có modal trùng id.
 */
// `cardClass`: class viết NGUYÊN VĂN ở nơi gọi (vd "sm:max-w-5xl") để Tailwind quét thấy.
function openBottomSheet({ id, title, height = '90vh', onClose, cardClass = '' } = {}) {
  if (document.getElementById(id)) return null;

  const modal = document.createElement('div');
  modal.id = id;
  // Mobile: neo cố định ở cạnh đáy (bottom-sheet). Desktop (sm+): căn giữa màn hình.
  modal.className = 'fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[9999]';
  // Mobile: chiều cao theo tham số height (mặc định 90, chừa khoảng hở phía trên).
  // sm+ (không còn dính đáy màn hình, tách hẳn thành popup nổi giữa): mở gần full
  // (92vh) để có đủ chỗ cho nội dung nhiều khối preview mà không cần co kéo layout.
  // Truyền qua biến --cx-sheet-h (kích thước ở .cx-sheet-card trong _common.css)
  // chứ KHÔNG ghép tên class `h-[...]` — class ghép từ chuỗi bị Tailwind purge,
  // thẻ mất chiều cao rồi nở theo nội dung và tràn khỏi màn hình.
  // Cao theo --vh (khoá px, core/helpers/vh-lock.js) chứ không theo dvh: bàn phím
  // bung là dvh co lại, cả sheet bị đẩy lên — bàn phím phải ĐÈ lên sheet.
  const mobileHeight = `calc(var(--vh, 1vh) * ${parseFloat(height) || 90})`;
  modal.innerHTML = `
    <div id="${id}-card" style="--cx-sheet-h:${mobileHeight}" class="cx-sheet-card bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full flex flex-col overflow-hidden shadow-2xl ${cardClass}">
      <div class="flex justify-center items-center pt-2.5 pb-1 flex-shrink-0">
        <span class="w-10 h-1.5 rounded-full bg-gray-300"></span>
      </div>
      <div class="px-5 py-3 flex items-center justify-between flex-shrink-0">
        <h3 class="text-base font-semibold text-gray-800 flex items-center gap-2">${title}</h3>
        <x-button variant="ghost" tone="neutral" size="sm" icon-only type="button" id="${id}-x-btn">
          <svg class="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </x-button>
      </div>
      <!-- Vạch ngăn header/nội dung thụt vào bằng lề nội dung (mx-5), không kẻ
           chạm mép modal — thẻ riêng chứ không phải border-b của header. -->
      <div class="mx-5 h-px bg-gray-200 flex-shrink-0"></div>
      <div id="${id}-body" class="flex-1 min-h-0 flex flex-col overflow-hidden"></div>
      <div id="${id}-footer" class="flex-shrink-0"></div>
    </div>
  `;

  document.body.appendChild(modal);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  const card  = document.getElementById(`${id}-card`);
  const body  = document.getElementById(`${id}-body`);
  const footer = document.getElementById(`${id}-footer`);

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    cleanupSwipe();
    if (typeof onClose === 'function') onClose();
    modal.remove();
    document.body.style.overflow = prevOverflow;
  }

  document.getElementById(`${id}-x-btn`).addEventListener('click', close);
  const cleanupSwipe = _setupBottomSheetSwipe(card, close);

  return { body, footer, close };
}

function closeCropModal() {
  if (typeof window._closeCropSheet === 'function') window._closeCropSheet();
}

/**
 * Apply crop and return result
 */
function applyCrop() {
  if (!window._currentCropper || !window._cropCallback) return;

  const cropper = window._currentCropper;
  const callback = window._cropCallback;

  // Get cropped canvas
  const canvas = cropper.getCroppedCanvas({
    width: 800,
    height: 800,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
  });

  // Convert to blob
  canvas.toBlob(
    (blob) => {
      if (blob) {
        callback(blob);
        closeCropModal();
      }
    },
    "image/png",
    0.95,
  );
}

// ============= CẮT ẢNH THEO TỈ LỆ =============

// Tỉ lệ khung cắt chọn được; `r: NaN` = tự do (Cropper.js hiểu NaN là không khoá),
// `r: 0` = tỉ lệ gốc của ảnh. Mục đầu là mặc định.
const CX_CROP_RATIOS = [
  { id: "free", label: "Tự do", icon: "crop", r: NaN },
  { id: "orig", label: "Gốc", icon: "image", r: 0 },
  { id: "1-1", label: "Vuông", icon: "square", r: 1 },
  { id: "16-9", label: "16:9", icon: "rectangle-horizontal", r: 16 / 9 },
  { id: "9-16", label: "9:16", icon: "rectangle-vertical", r: 9 / 16 },
];

/**
 * Bảng cắt ảnh (cần Cropper.js): khung theo tỉ lệ chọn ở dải trên, mặc định tự do. Xuất đúng số điểm ảnh của vùng cắt, giữ định dạng gốc; `done(File)` khi Áp dụng.
 */
function openRatioCropSheet(blob, done) {
  let cropper = null;
  const url = URL.createObjectURL(blob);
  const sheet = openBottomSheet({
    id: "ratio-crop-modal",
    title: "Cắt ảnh",
    onClose: () => {
      cropper?.destroy();
      URL.revokeObjectURL(url);
    },
  });
  if (!sheet) return;

  sheet.body.innerHTML = `
    <div class="p-4 sm:p-5 flex-1 flex flex-col min-h-0 gap-3">
      <!-- Icon trên chữ dưới để 5 mục vừa bề ngang màn điện thoại (flex-direction inline:
           .cx-seg-btn đã khai inline-flex hàng ngang trong CSS thủ công). -->
      <div id="rc-seg" class="cx-seg flex-shrink-0 w-full max-w-[420px] mx-auto" style="--n:${CX_CROP_RATIOS.length};--i:0">
        ${CX_CROP_RATIOS.map(
          (o, i) => `<button type="button" class="cx-seg-btn${i ? "" : " is-on"}" data-rc="${i}" style="flex-direction:column;gap:2px;padding:6px 4px">
            <i data-lucide="${o.icon}" style="width:18px;height:18px"></i><span class="text-[11px] leading-tight whitespace-nowrap">${o.label}</span>
          </button>`,
        ).join("")}
      </div>
      <div class="bg-gray-100 rounded-xl overflow-hidden flex-1 min-h-0">
        <img id="rc-img" alt="" class="block max-w-full" />
      </div>
      <p id="rc-info" class="text-xs text-gray-500 text-center flex-shrink-0">Kéo góc khung để thu vùng cắt, kéo ảnh để di chuyển</p>
    </div>`;
  sheet.footer.innerHTML = `
    <div class="px-4 py-3 border-t border-gray-200 flex items-center justify-between gap-2">
      <x-button variant="ghost" tone="neutral" id="rc-reset" icon="rotate-ccw">Đặt lại</x-button>
      <div class="flex gap-2">
        <x-button variant="outline" tone="neutral" id="rc-cancel">Hủy</x-button>
        <x-button id="rc-apply" icon="check">Áp dụng</x-button>
      </div>
    </div>`;
  window.lucide?.createIcons({ root: sheet.body });
  window.lucide?.createIcons({ root: sheet.footer });

  const img = document.getElementById("rc-img");
  const info = document.getElementById("rc-info");
  const seg = document.getElementById("rc-seg");
  let natural = NaN;

  seg.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rc]");
    if (!btn || !cropper) return;
    const i = +btn.dataset.rc;
    seg.style.setProperty("--i", i);
    seg.querySelectorAll("[data-rc]").forEach((b) => b.classList.toggle("is-on", b === btn));
    const r = CX_CROP_RATIOS[i].r;
    cropper.setAspectRatio(r === 0 ? natural : r);
  });

  img.onload = () => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    natural = w / h;
    cropper = new Cropper(img, {
      aspectRatio: CX_CROP_RATIOS[0].r,
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 1,
      restore: false,
      guides: true,
      center: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
      crop: (e) => {
        info.textContent = `Gốc ${w}×${h} → cắt ${Math.round(e.detail.width)}×${Math.round(e.detail.height)} px`;
      },
    });
  };
  img.src = url;

  document.getElementById("rc-reset").onclick = () => cropper?.reset();
  document.getElementById("rc-cancel").onclick = () => sheet.close();
  document.getElementById("rc-apply").onclick = () => {
    if (!cropper) return;
    const type = /^image\/(png|webp|jpeg)$/.test(blob.type) ? blob.type : "image/jpeg";
    const canvas = cropper.getCroppedCanvas({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high",
    });
    canvas.toBlob(
      (out) => {
        if (!out) {
          window.showToast?.("Không cắt được ảnh", "error");
          return;
        }
        const base = (blob.name || "image").replace(/\.[^.]+$/, "");
        const ext = type.split("/")[1].replace("jpeg", "jpg");
        done(new File([out], `${base}-crop.${ext}`, { type }));
        sheet.close();
      },
      type,
      0.92,
    );
  };
}

// ============= FOCAL POINT PICKER =============

/**
 * Mở bảng chọn điểm lấy nét: kéo điểm trên ảnh, xem trước ở 3 tỉ lệ thường gặp
 * (1:1, 16:9, 9:16). callback nhận {x, y} theo %.
 *
 * `frames` thay dãy 3 tỉ lệ mặc định bằng danh sách khung do nơi gọi khai —
 * `[{ label, w, h, mask }]`, `mask` là giá trị mask-image CSS (bỏ trống thì
 * không che). Dùng khi ảnh có một chỗ dùng cụ thể và cần xem đúng chỗ đó ở mọi
 * khổ màn (tab "Ảnh nền" của admin).
 *
 * `opts.crop: true` bật nút "Cắt ảnh" (openRatioCropSheet): cắt xong ảnh trong bảng đổi theo,
 * điểm nhìn về giữa, và callback nhận thêm tham số thứ hai là ảnh đã cắt (null nếu không cắt).
 */
function openFocalPointPicker(imageSource, currentFocal, callback, giftInfo, frames, opts = {}) {
  let cropped = null;
  let croppedUrl = null;
  const focal = {
    x: currentFocal?.x ?? 50,
    y: currentFocal?.y ?? 50,
  };

  const sheet = openBottomSheet({
    id: 'focal-modal',
    title: 'Căn chỉnh khung hình',
    onClose: () => {
      window._focalPickerCallback = null;
      window._focalPickerReset = null;
      window._closeFocalSheet = null;
      window._focalPickerValue = null;
      window._focalPickerCropped = null;
      if (croppedUrl) URL.revokeObjectURL(croppedUrl);
    },
  });
  if (!sheet) return;
  window._closeFocalSheet = sheet.close;

  // QR: xem trước như block Hộp Mừng Cưới (Basic Gold) — tên NH / STK / tên chủ TK.
  // Ảnh khác: xem trước 3 tỉ lệ như cũ.
  const previewSection = giftInfo
    ? `
      <div class="flex-shrink-0">
        <p class="text-xs font-semibold text-gray-500 mb-2">Xem trước trên thiệp</p>
        <div class="rounded-2xl p-4" style="background:linear-gradient(160deg,rgb(var(--surface-tint-rgb)),rgb(var(--surface-tint-warm-rgb)));">
          <div class="flex flex-col gap-1.5 items-center">
            <div id="focal-gift-label" class="text-[11px] text-[rgb(var(--text-caption-rgb))]">Chú Rể</div>
            <div class="bg-white rounded-2xl p-2 shadow-md">
              <img id="focal-preview-qr" src="" alt="" class="w-[92px] h-[92px] object-cover" />
            </div>
            <div class="flex flex-col gap-0.5 items-center text-center max-w-full">
              <div id="focal-gift-bankname" class="text-[11px] text-[rgb(var(--text-label-rgb))] truncate max-w-[240px]">----------------</div>
              <div id="focal-gift-number" class="text-[13px] text-[rgb(var(--text-heading-rgb))] font-medium truncate max-w-[240px]">------------</div>
              <div id="focal-gift-owner" class="text-[12px] text-[rgb(var(--text-heading-rgb))] font-semibold truncate max-w-[240px]">--------------------</div>
            </div>
          </div>
        </div>
      </div>`
    : frames?.length
    ? `
      <div class="flex-shrink-0">
        <p class="text-xs font-semibold text-gray-500 mb-2">Xem trước trên các khung hình</p>
        <div class="grid grid-cols-4 gap-3">
          ${frames
            .map(
              (f) => `
            <div>
              <div class="rounded-lg overflow-hidden border border-gray-200 bg-[rgb(var(--surface-tint-rgb))]"
                   style="aspect-ratio:${f.w}/${f.h}">
                <div data-focal-frame class="w-full h-full"
                     style="background-size:cover;background-repeat:no-repeat;${
                       f.mask
                         ? `-webkit-mask-image:${f.mask};mask-image:${f.mask};`
                         : ""
                     }"></div>
              </div>
              <p class="text-[11px] text-gray-500 text-center mt-1">${f.label}</p>
            </div>`,
            )
            .join("")}
        </div>
      </div>`
    : `
      <div class="flex-shrink-0">
        <p class="text-xs font-semibold text-gray-500 mb-2">Xem trước các tỉ lệ</p>
        <!-- Nếu để grid giãn hết bề ngang card (desktop tới max-w-3xl ~768px), ô Dọc
             (9:16) sẽ cao vài trăm px dù popup đã mở full. max-w-[380px] mx-auto giới
             hạn bề rộng cả khối lại (mọi kích thước màn hình) để 3 ô vẫn đúng tỉ lệ
             tương quan với nhau, chỉ là thu nhỏ đồng đều xuống kích thước hợp lý —
             trên màn hẹp hơn 380px, max-width tự nhường cho bề rộng card sẵn có. -->
        <div class="grid grid-cols-3 gap-3 max-w-[340px] sm:max-w-[380px] mx-auto">
          <div>
            <div class="aspect-square rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
              <img id="focal-preview-1-1" src="" alt="" class="w-full h-full object-cover" />
            </div>
            <p class="text-xs text-gray-500 text-center mt-1">Vuông (1:1)</p>
          </div>
          <div>
            <div class="aspect-video rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
              <img id="focal-preview-16-9" src="" alt="" class="w-full h-full object-cover" />
            </div>
            <p class="text-xs text-gray-500 text-center mt-1">Ngang (16:9)</p>
          </div>
          <div>
            <div class="aspect-[9/16] rounded-lg overflow-hidden bg-gray-100 border border-gray-200">
              <img id="focal-preview-9-16" src="" alt="" class="w-full h-full object-cover" />
            </div>
            <p class="text-xs text-gray-500 text-center mt-1">Dọc (9:16)</p>
          </div>
        </div>
      </div>`;

  const hintText = giftInfo
    ? 'Chạm hoặc kéo điểm để chọn phần hiển thị của mã QR.'
    : 'Chạm hoặc kéo điểm vào khuôn mặt.';

  sheet.body.innerHTML = `
    <div class="flex flex-col flex-1 min-h-0 p-5 gap-4">
      <div class="flex flex-col flex-1 min-h-0 gap-2">
        <div id="focal-image-wrap" class="relative rounded-xl overflow-hidden bg-gray-100 cursor-crosshair select-none touch-none flex-1 min-h-0">
          <img id="focal-image" src="" alt="" class="w-full h-full object-contain block pointer-events-none select-none" draggable="false" />
          <div id="focal-marker" class="absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-2 border-white shadow-lg pointer-events-none" style="left:50%;top:50%;background-color:rgb(var(--brand-primary-rgb));"></div>
        </div>
        <!-- "Cắt ảnh" đứng cạnh dòng gợi ý chứ không ở chân bảng: thêm nút thứ 4 vào chân là tràn trên điện thoại. -->
        <div class="flex items-center gap-3 flex-shrink-0">
          <p class="text-xs text-gray-500 flex-1 min-w-0">${hintText}</p>
          ${opts.crop ? `<x-button variant="soft" size="sm" id="focal-crop-btn" icon="crop" class="shrink-0">Cắt ảnh</x-button>` : ""}
        </div>
      </div>
      ${previewSection}
    </div>
  `;

  // Đổ thông tin ngân hàng vào phần xem trước QR (textContent để an toàn với input người dùng)
  if (giftInfo) {
    const setTxt = (id, val, fallback) => {
      const el = document.getElementById(id);
      if (el) el.textContent = (val && String(val).trim()) || fallback;
    };
    setTxt('focal-gift-label', giftInfo.label, 'Chú Rể');
    setTxt('focal-gift-bankname', giftInfo.bankName, '----------------');
    setTxt('focal-gift-number', giftInfo.bankNumber, '------------');
    setTxt('focal-gift-owner', giftInfo.bankOwner, '--------------------');
  }
  sheet.footer.innerHTML = `
    <div class="px-4 py-3 border-t border-gray-200 flex items-center justify-between gap-2">
      <x-button variant="ghost" tone="neutral" icon="rotate-ccw" onclick="resetFocalPoint()">Đặt lại</x-button>
      <div class="flex gap-2">
        <x-button variant="outline" tone="neutral" onclick="closeFocalPointPicker()">Hủy</x-button>
        <x-button onclick="confirmFocalPoint()">
          <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
          Áp dụng
        </x-button>
      </div>
    </div>
  `;

  const wrap = document.getElementById("focal-image-wrap");
  const img = document.getElementById("focal-image");
  const marker = document.getElementById("focal-marker");
  const previews = [
    document.getElementById("focal-preview-1-1"),
    document.getElementById("focal-preview-16-9"),
    document.getElementById("focal-preview-9-16"),
  ];
  const qrPreview = document.getElementById("focal-preview-qr");
  // Khung do nơi gọi khai: nền là background-image (không phải <img>) để dùng
  // được mask giống chỗ ảnh sẽ hiện thật.
  const frameEls = [...sheet.body.querySelectorAll("[data-focal-frame]")];

  // Returns the rendered image bounds within the wrap (accounting for object-contain letterboxing)
  function getImageBounds() {
    const rect = wrap.getBoundingClientRect();
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    if (!nw || !nh || !rect.width || !rect.height) {
      return { left: 0, top: 0, width: rect.width || 1, height: rect.height || 1, wrapW: rect.width, wrapH: rect.height };
    }
    const wrapAspect = rect.width / rect.height;
    const imgAspect = nw / nh;
    let imgW, imgH, imgLeft, imgTop;
    if (imgAspect > wrapAspect) {
      imgW = rect.width; imgH = rect.width / imgAspect;
      imgLeft = 0; imgTop = (rect.height - imgH) / 2;
    } else {
      imgH = rect.height; imgW = rect.height * imgAspect;
      imgTop = 0; imgLeft = (rect.width - imgW) / 2;
    }
    return { left: imgLeft, top: imgTop, width: imgW, height: imgH, wrapW: rect.width, wrapH: rect.height };
  }

  function applyToUI() {
    const b = getImageBounds();
    // Convert image-space focal point to wrap-space marker position
    const markerLeft = b.wrapW ? ((b.left + (focal.x / 100) * b.width) / b.wrapW) * 100 : focal.x;
    const markerTop  = b.wrapH ? ((b.top  + (focal.y / 100) * b.height) / b.wrapH) * 100 : focal.y;
    marker.style.left = `${markerLeft}%`;
    marker.style.top  = `${markerTop}%`;
    // Expose image-space values for confirmFocalPoint (marker style is wrap-space, not image-space)
    window._focalPickerValue = { x: focal.x, y: focal.y };
    previews.forEach((p) => {
      if (p) p.style.objectPosition = `${focal.x}% ${focal.y}%`;
    });
    if (qrPreview) qrPreview.style.objectPosition = `${focal.x}% ${focal.y}%`;
    frameEls.forEach((el) => {
      el.style.backgroundPosition = `${focal.x}% ${focal.y}%`;
    });
  }

  function setFromPointer(e) {
    const rect = wrap.getBoundingClientRect();
    const b = getImageBounds();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    // Convert wrap-space click to image-space percentage
    focal.x = Math.round(Math.max(0, Math.min(100, ((clickX - b.left) / b.width) * 100)));
    focal.y = Math.round(Math.max(0, Math.min(100, ((clickY - b.top) / b.height) * 100)));
    applyToUI();
  }

  let dragging = false;
  wrap.addEventListener("pointerdown", (e) => {
    dragging = true;
    wrap.setPointerCapture(e.pointerId);
    setFromPointer(e);
  });
  wrap.addEventListener("pointermove", (e) => {
    if (dragging) setFromPointer(e);
  });
  wrap.addEventListener("pointerup", () => {
    dragging = false;
  });
  wrap.addEventListener("pointercancel", () => {
    dragging = false;
  });


  function setImageSrc(src) {
    img.src = src;
    previews.forEach((p) => { if (p) p.src = src; });
    if (qrPreview) qrPreview.src = src;
    frameEls.forEach((el) => { el.style.backgroundImage = `url("${src}")`; });
    // Wait for natural dimensions before positioning marker
    if (img.complete && img.naturalWidth) {
      applyToUI();
    } else {
      img.onload = () => applyToUI();
    }
  }

  if (typeof imageSource === "string") {
    setImageSrc(imageSource);
  } else {
    const reader = new FileReader();
    reader.onload = (e) => setImageSrc(e.target.result);
    reader.readAsDataURL(imageSource);
  }

  const cropBtn = document.getElementById("focal-crop-btn");
  if (cropBtn) {
    window.lucide?.createIcons({ root: cropBtn });
    cropBtn.onclick = async () => {
      const src = cropped || (typeof imageSource === "string"
        ? await (await fetch(imageSource)).blob()
        : imageSource);
      openRatioCropSheet(src, (file) => {
        if (croppedUrl) URL.revokeObjectURL(croppedUrl);
        cropped = file;
        croppedUrl = URL.createObjectURL(file);
        window._focalPickerCropped = file;
        focal.x = 50;
        focal.y = 50;
        setImageSrc(croppedUrl);
      });
    };
  }

  window._focalPickerCallback = callback;
  window._focalPickerReset = () => {
    focal.x = 50;
    focal.y = 50;
    applyToUI();
  };
}

/**
 * Close focal-point picker modal
 */
function closeFocalPointPicker() {
  if (typeof window._closeFocalSheet === 'function') window._closeFocalSheet();
}

/**
 * Reset điểm lấy nét về giữa ảnh (mặc định)
 */
function resetFocalPoint() {
  if (typeof window._focalPickerReset === "function") {
    window._focalPickerReset();
  }
}

/**
 * Confirm focal point selection and invoke the picker callback
 */
function confirmFocalPoint() {
  if (!window._focalPickerCallback) return;
  // Use image-space values stored by applyToUI (marker.style is wrap-space after letterbox correction)
  const v = window._focalPickerValue || { x: 50, y: 50 };
  const callback = window._focalPickerCallback;
  const cropped = window._focalPickerCropped || null;
  closeFocalPointPicker();
  callback({ x: v.x, y: v.y }, cropped);
}

// Giây bắt đầu phát của nhạc nền nằm NGAY trong music_url (tham số `t`/`start`
// chuẩn của YouTube: `90`, `90s`, `1m30s`) — không có cột DB riêng.
function cxYtStart(url) {
  const m = String(url || "").match(/[?&#](?:t|start)=([0-9hms]+)/i);
  if (!m) return 0;
  const v = m[1].toLowerCase();
  if (/^\d+$/.test(v)) return +v;
  const p = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return p ? (+p[1] || 0) * 3600 + (+p[2] || 0) * 60 + (+p[3] || 0) : 0;
}

// Trả music_url đã gắn `t=<giây>` (0 = bỏ tham số); URL không parse được thì giữ nguyên.
function cxYtWithStart(url, sec) {
  if (!url) return url;
  sec = Math.max(0, Math.floor(sec || 0));
  // Bài thư viện ("lib:songs/a.mp3?t=30") không phải URL thật, new URL() sẽ làm hỏng.
  if (cxIsLibMusic(url)) return CX_LIB_PREFIX + cxLibMusicFile(url) + (sec ? `?t=${sec}` : "");
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url);
    u.searchParams.delete("t");
    u.searchParams.delete("start");
    if (sec) u.searchParams.set("t", String(sec));
    return u.toString();
  } catch (e) {
    return url;
  }
}

// Nhạc nền từ THƯ VIỆN (kho cloudflare-media/): music_url = "lib:<đường dẫn tương đối như
// `file` trong library.json>[?t=<giây bắt đầu>]" — KHÔNG lưu tên miền kho, gốc lấy lúc chạy từ
// CONFIG.slideMusic.library nên đổi tài khoản/miền kho chỉ sửa config. Link YouTube cũ không
// có tiền tố này nên vẫn đi đường YouTube như trước.
const CX_LIB_PREFIX = "lib:";
function cxIsLibMusic(url) {
  return typeof url === "string" && url.startsWith(CX_LIB_PREFIX);
}
// "lib:songs/a.mp3?t=5" → "songs/a.mp3"
function cxLibMusicFile(url) {
  return cxIsLibMusic(url) ? url.slice(CX_LIB_PREFIX.length).split(/[?#]/)[0] : "";
}
// Đường dẫn tương đối → URL file thật trên kho; "" khi thiếu config.
function cxLibMusicSrc(fileOrUrl) {
  const file = cxIsLibMusic(fileOrUrl) ? cxLibMusicFile(fileOrUrl) : fileOrUrl;
  const base = typeof CONFIG !== "undefined" ? CONFIG.slideMusic?.library : "";
  if (!file || !base) return "";
  try {
    return new URL(file, base).href;
  } catch (e) {
    return "";
  }
}
// Danh mục thư viện (một lần mỗi trang): [{id, title, artist, file}] — kho lỗi thì rỗng.
let _cxLibReq = null;
function cxMusicLibrary() {
  const base = typeof CONFIG !== "undefined" ? CONFIG.slideMusic?.library : "";
  _cxLibReq ||= (base ? fetch(base, { cache: "no-cache" }) : Promise.reject(new Error("no library")))
    .then((r) => (r.ok ? r.json() : { tracks: [] }))
    .catch(() => ({ tracks: [] }))
    .then((j) =>
      (Array.isArray(j?.tracks) ? j.tracks : [])
        .filter((t) => t && t.id && t.title && t.file)
        .map((t) => ({ id: String(t.id), title: String(t.title), artist: String(t.artist || ""), file: String(t.file) })),
    );
  return _cxLibReq;
}

// Đọc trọn thân phản hồi thành Blob; onHead(dur) nhận độ dài mp3 ngay khi đủ byte đầu
// (content-length + khung đầu), onProg(0..1) nhận tiến độ tải. alive() trả false = trình phát
// đã huỷ → bỏ tải, trả null.
async function _cxReadAudio(res, alive, onHead, onProg) {
  const reader = res.body?.getReader?.();
  if (!reader) return res.blob();
  const size = Number(res.headers.get("content-length")) || 0;
  const parts = [];
  let got = 0;
  let next = onHead && size ? 16384 : Infinity; // ngưỡng thử đọc độ dài (nhân đôi mỗi lần trượt)
  for (;;) {
    const { done, value } = await reader.read();
    if (!alive()) {
      reader.cancel().catch(() => {});
      return null;
    }
    if (done) break;
    parts.push(value);
    got += value.length;
    if (onProg && size) onProg(Math.min(1, got / size));
    if (got < next) continue;
    const head = new Uint8Array(got);
    parts.reduce((o, c) => (head.set(c, o), o + c.length), 0);
    const dur = cxMp3Duration(head, size);
    if (dur) {
      next = Infinity;
      onHead(dur);
    } else next = got > 4194304 ? Infinity : got * 2;
  }
  return new Blob(parts, { type: res.headers.get("content-type") || "audio/mpeg" });
}

// Độ dài (giây) của file mp3 từ các byte đầu + tổng cỡ file: khung Xing/Info/VBRI nếu có (VBR),
// không thì tính theo bitrate khung đầu (CBR). 0 = chưa đủ byte / không phải MPEG Layer III.
function cxMp3Duration(u8, size) {
  let i = 0;
  if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
    i = 10 + ((u8[6] & 127) << 21 | (u8[7] & 127) << 14 | (u8[8] & 127) << 7 | (u8[9] & 127));
    if (u8[5] & 0x10) i += 10;
  }
  const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const be32 = (o) => ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3]) >>> 0;
  const tag = (o, t) => [...t].every((c, k) => u8[o + k] === c.charCodeAt(0));
  for (const end = Math.min(u8.length - 200, i + 65536); i < end; i++) {
    if (u8[i] !== 0xff || (u8[i + 1] & 0xe0) !== 0xe0) continue;
    const ver = (u8[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const bri = u8[i + 2] >> 4;
    const sri = (u8[i + 2] >> 2) & 3;
    if (ver === 1 || ((u8[i + 1] >> 1) & 3) !== 1 || !bri || bri === 15 || sri === 3) continue;
    const v1 = ver === 3;
    const rate = [44100, 48000, 32000][sri] / (v1 ? 1 : ver === 2 ? 2 : 4);
    const spf = v1 ? 1152 : 576;
    const mono = u8[i + 3] >> 6 === 3;
    const x = i + 4 + (v1 ? (mono ? 17 : 32) : mono ? 9 : 17);
    if ((tag(x, "Xing") || tag(x, "Info")) && u8[x + 7] & 1) return (be32(x + 8) * spf) / rate;
    if (tag(i + 36, "VBRI")) return (be32(i + 50) * spf) / rate;
    return size > i ? ((size - i) * 8) / ((v1 ? BR1 : BR2)[bri] * 1000) : 0;
  }
  return 0;
}

// Thẻ <audio> mặc áo của YT.Player (đúng những lệnh trình phát nhạc của thiệp + trang Thiết
// lập dùng) để nhạc thư viện đi chung một luồng với YouTube. Sự kiện báo theo mã YT.PlayerState.
const CX_PLAYER_STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
// opts.whole = tải TRỌN file (blob) rồi mới phát: kho nhạc không trả Range nên <audio> trỏ thẳng
// vào kho không tua được — cần cho giây bắt đầu `opts.start`. Bấm phát lúc file chưa về thì phát
// CÂM bản trên kho để giữ quyền phát của cú chạm (iOS chặn play() ngoài cú chạm), file về mới ra
// tiếng từ đúng giây đó. opts.onMeta(dur) = đã biết độ dài bản tua được (0 = tải hỏng).
// WebKit (Safari, WebView của Messenger/Zalo trên iPhone) hay bỏ lệnh tua đặt lúc mới có metadata
// rồi phát từ giây 0 → giữ câm và tua lại ở mỗi mốc tới khi thấy ĐANG PHÁT đúng chỗ (settle).
function cxAudioPlayer(src, opts = {}) {
  const S = CX_PLAYER_STATE;
  const a = new Audio();
  a.preload = opts.whole ? "none" : opts.preload || "auto";
  a.loop = !!opts.loop;
  let state = S.UNSTARTED;
  let whole = !!opts.whole; // true = còn chờ file
  let at = Math.max(0, opts.start || 0); // giây áp vào khi file về
  let want = false; // đã bấm phát (chờ file về thì phát tiếp)
  let seekWait = whole && at > 0; // chưa thấy phát tới `at` → còn câm
  let seekTries = 0;
  let objUrl = "";
  const meta = { title: opts.title || "", author: opts.author || "" };
  const p = {
    playVideo() {
      want = true;
      if (whole || seekWait) a.muted = true;
      a.play()?.catch?.(() => {});
    },
    pauseVideo() {
      want = false;
      a.pause();
    },
    seekTo(sec) {
      sec = Math.max(0, sec || 0);
      if (whole || seekWait) at = sec;
      if (whole) return;
      try {
        a.currentTime = sec;
      } catch (e) {}
    },
    cueVideoById(o) {
      a.pause();
      p.seekTo(o?.startSeconds || 0);
    },
    setVolume(v) {
      a.volume = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
    },
    getCurrentTime: () => (whole || seekWait ? at : a.currentTime || 0),
    getDuration: () => (!whole && Number.isFinite(a.duration) ? a.duration : 0),
    getPlayerState: () => state,
    getVideoData: () => ({ title: meta.title, author: meta.author, video_id: "" }),
    setMeta(m) {
      Object.assign(meta, m);
    },
    // Cho _primeMusic (youtube-helper) phát câm để nạp trước. Chế độ `whole` tự tải trọn file
    // từ đầu (và tự bật/tắt câm khi tua) nên không cần, cũng không được nạp kiểu này.
    primeable: !opts.whole,
    mute() {
      a.muted = true;
    },
    unMute() {
      a.muted = false;
    },
    destroy() {
      whole = false;
      seekWait = false;
      want = false;
      a.pause();
      a.removeAttribute("src");
      a.load();
      if (objUrl) URL.revokeObjectURL(objUrl);
    },
    audio: a,
  };
  const fire = (s) => {
    state = s;
    opts.onStateChange?.({ target: p, data: s });
  };
  a.addEventListener("playing", () => fire(S.PLAYING));
  a.addEventListener("pause", () => a.ended || fire(S.PAUSED));
  a.addEventListener("ended", () => fire(S.ENDED));
  a.addEventListener("waiting", () => fire(S.BUFFERING));
  const unmute = () => {
    seekWait = false;
    a.muted = false;
  };
  // Chỉ tin vị trí khi đang phát thật: currentTime đọc ngay sau lệnh tua có thể đúng rồi bị
  // trả về 0 lúc bắt đầu phát. Trình duyệt nhất quyết không cho tua thì thà phát từ đầu còn hơn câm.
  const settle = () => {
    if (!seekWait || whole) return;
    const t = a.currentTime || 0;
    if (!a.paused && t >= at - 1 && t < at + 5) return unmute();
    if (t >= at - 1 && t < at + 5) return; // đã tới chỗ, chờ phát
    if (++seekTries > 12) {
      console.warn("cxAudioPlayer: không tua được tới giây", at);
      return unmute();
    }
    try {
      a.currentTime = at;
    } catch (e) {}
  };
  ["loadeddata", "canplay", "playing", "seeked", "timeupdate"].forEach((ev) => a.addEventListener(ev, settle));
  a.src = src;
  if (!opts.whole) {
    a.addEventListener("loadedmetadata", () => opts.onMeta?.(p.getDuration()), { once: true });
  } else {
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("HTTP " + r.status))))
      .then((b) => {
        if (!whole) return; // đã destroy trong lúc tải
        objUrl = URL.createObjectURL(b);
        a.addEventListener(
          "loadedmetadata",
          () => {
            whole = false;
            const dur = p.getDuration();
            if (dur) at = Math.min(at, dur - 1);
            try {
              a.currentTime = at;
            } catch (e) {}
            if (!seekWait) a.muted = false;
            opts.onMeta?.(dur);
            if (want) a.play()?.catch?.(() => {});
          },
          { once: true },
        );
        a.preload = "auto";
        a.src = objUrl;
      })
      .catch((e) => {
        // Tải hỏng: vẫn còn bản trên kho — phát được, chỉ không tua (từ đầu bài).
        console.error("cxAudioPlayer: không tải được file nhạc", e);
        if (!whole) return;
        whole = false;
        unmute();
        a.preload = "auto";
        opts.onMeta?.(0);
        if (want) a.play()?.catch?.(() => {});
      });
  }
  setTimeout(() => opts.onReady?.({ target: p }), 0);
  return p;
}

// Trình nghe thử bài thư viện của trang Thiết lập (cùng bộ lệnh kiểu YT.Player như cxAudioPlayer):
// tải trọn file rồi GIẢI MÃ sẵn bằng Web Audio, bấm phát là chạy ngay đúng giây `at` (start(0, at)).
// Không dùng <audio> vì Safari iPhone không nạp media trước cú bấm, tua lúc vừa nạp hay bị bỏ và
// mẹo câm-chờ-tua làm phải bấm vài lần. opts: start, onProgress(0..1), onMeta(dur, 0 = hỏng),
// onFile() (đã phát được), onStateChange({data}). Mọi trình phát dùng chung MỘT AudioContext.
let _cxActx = null;
function cxBufferPlayer(src, opts = {}) {
  const S = CX_PLAYER_STATE;
  const AC = window.AudioContext || window.webkitAudioContext;
  // Bộ giải mã đổi về tần số của context: 22,05 kHz là đủ nghe thử, tốn nửa bộ nhớ (bài 4 phút ≈ 40 MB).
  if (!_cxActx) {
    try {
      _cxActx = new AC({ sampleRate: 22050 });
    } catch (e) {
      _cxActx = new AC();
    }
  }
  const ctx = _cxActx;
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  let state = S.UNSTARTED;
  let at = Math.max(0, opts.start || 0); // giây phát tiếp (lúc không phát)
  let buf = null;
  let node = null;
  let t0 = 0; // ctx.currentTime ứng với giây 0 của bài khi đang phát
  let want = false;
  let alive = true;
  let estDur = 0;
  let metaSent = false;
  const meta = (d) => {
    if (metaSent) return;
    metaSent = true;
    opts.onMeta?.(d);
  };
  const fire = (s) => {
    state = s;
    opts.onStateChange?.({ target: p, data: s });
  };
  const dur = () => (buf ? buf.duration : estDur);
  const now = () => (node ? Math.min(dur() || Infinity, Math.max(0, ctx.currentTime - t0)) : at);
  const stop = () => {
    if (!node) return;
    const n = node;
    node = null;
    n.onended = null;
    try {
      n.stop();
    } catch (e) {}
    n.disconnect();
  };
  const start = () => {
    stop();
    if (dur() && at >= dur() - 0.25) at = 0;
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.connect(gain);
    n.onended = () => {
      if (node !== n) return;
      node = null;
      at = 0;
      want = false;
      fire(S.ENDED);
    };
    n.start(0, at);
    t0 = ctx.currentTime - at;
    node = n;
    fire(S.PLAYING);
  };
  const p = {
    playVideo() {
      want = true;
      // Phải gọi NGAY trong cú chạm: Safari chỉ cho context chạy khi người dùng bấm. Chế độ "playback"
      // để iPhone gạt im lặng vẫn nghe được (Web Audio mặc định theo công tắc đó).
      try {
        if (navigator.audioSession) navigator.audioSession.type = "playback";
      } catch (e) {}
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      if (!buf) return fire(S.BUFFERING);
      start();
    },
    pauseVideo() {
      want = false;
      if (node) at = now();
      stop();
      if (state !== S.UNSTARTED) fire(S.PAUSED);
    },
    seekTo(sec) {
      at = Math.max(0, Math.min(sec || 0, dur() ? dur() - 0.25 : Infinity));
      if (node) start();
    },
    cueVideoById(o) {
      want = false;
      stop();
      at = Math.max(0, o?.startSeconds || 0);
    },
    setVolume(v) {
      gain.gain.value = Math.max(0, Math.min(1, (Number(v) || 0) / 100));
    },
    getCurrentTime: now,
    getDuration: dur,
    getPlayerState: () => state,
    destroy() {
      alive = false;
      want = false;
      stop();
      gain.disconnect();
    },
  };
  fetch(src)
    .then((r) => (r.ok ? _cxReadAudio(r, () => alive, (d) => (estDur = d) && meta(d), (f) => opts.onProgress?.(f * 0.95)) : Promise.reject(new Error("HTTP " + r.status))))
    .then((b) => b && b.arrayBuffer())
    .then((ab) => ab && new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
    .then((decoded) => {
      if (!alive || !decoded) return;
      buf = decoded;
      at = Math.min(at, Math.max(0, buf.duration - 1));
      meta(buf.duration);
      opts.onFile?.();
      if (want) start(); // đã bấm phát lúc đang tải: context đã được mở trong cú bấm đó
    })
    .catch((e) => {
      console.error("cxBufferPlayer: không tải/giải mã được file nhạc", e);
      if (!alive) return;
      meta(0);
      opts.onFile?.();
      if (want) {
        want = false;
        fire(S.PAUSED);
      }
    });
  return p;
}

// ============= TIME PICKER =============

// Popup chọn giờ dạng lưới bấm (#tp-popup, style ở styles/_time-picker.css) —
// dùng cho mọi máy; đóng bằng closeTimePicker().
function openTimePicker(anchorEl, currentValue, callback) {
  closeTimePicker();

  let initH = 10, initM = 0;
  if (currentValue && /^\d{1,2}:\d{2}$/.test(currentValue)) {
    const [h, m] = currentValue.split(':').map(Number);
    initH = h; initM = m;
  }

  _openTimeGrid(anchorEl, initH, initM, callback);
}

function _openTimeGrid(anchorEl, initH, initM, callback) {
  const pad = (n) => String(n).padStart(2, "0");
  const st = { h: initH, m: initM, seg: "h" };

  const popup = document.createElement("div");
  popup.id = "tp-popup";
  popup.className = "tp-grid-pop";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-label", "Chọn giờ");
  const seg = (key, label) => `
    <div class="tp-seg" data-seg="${key}">
      <button type="button" class="tp-step" data-step="1" aria-label="Tăng ${label}"><i data-lucide="chevron-up"></i></button>
      <button type="button" class="tp-num" aria-label="${label}"></button>
      <button type="button" class="tp-step" data-step="-1" aria-label="Giảm ${label}"><i data-lucide="chevron-down"></i></button>
    </div>`;
  popup.innerHTML = `
    <div class="tp-read">${seg("h", "giờ")}<span class="tp-colon">:</span>${seg("m", "phút")}</div>
    <div class="tp-cells"></div>
    <div class="tp-actions">
      <x-button variant="outline" tone="neutral" size="sm" id="tp-cancel" class="flex-1">Hủy</x-button>
      <x-button size="sm" id="tp-confirm" class="flex-1">Xác nhận</x-button>
    </div>`;
  document.body.appendChild(popup);
  window.lucide?.createIcons({ root: popup });

  const cells = popup.querySelector(".tp-cells");

  function render() {
    popup.querySelectorAll(".tp-seg").forEach((el) => {
      const k = el.dataset.seg;
      el.classList.toggle("is-on", k === st.seg);
      el.querySelector(".tp-num").textContent = pad(st[k]);
    });
    const isMin = st.seg === "m";
    cells.classList.toggle("is-min", isMin);
    const vals = isMin ? Array.from({ length: 12 }, (_, i) => i * 5) : Array.from({ length: 24 }, (_, i) => i);
    cells.innerHTML = vals.map((v) => {
      const cls = ["tp-cell"];
      if (v === st[st.seg]) cls.push("is-sel");
      if (!isMin && (v < 6 || v > 21)) cls.push("is-dim");
      return `<button type="button" class="${cls.join(" ")}" data-v="${v}">${pad(v)}</button>`;
    }).join("");
  }

  function step(k, d) {
    const n = k === "h" ? 24 : 60;
    st[k] = (st[k] + d + n) % n;
    st.seg = k;
    render();
  }

  popup.addEventListener("click", (e) => {
    const cell = e.target.closest(".tp-cell");
    if (cell) {
      st[st.seg] = +cell.dataset.v;
      if (st.seg === "h") st.seg = "m";
      render();
      return;
    }
    const segEl = e.target.closest(".tp-seg");
    if (!segEl) return;
    const stepBtn = e.target.closest(".tp-step");
    if (stepBtn) step(segEl.dataset.seg, +stepBtn.dataset.step);
    else { st.seg = segEl.dataset.seg; render(); }
  });

  // Lăn chuột trên dòng số: đúng một nấc mỗi lần, cộng dồn delta cho trackpad
  let acc = 0;
  popup.querySelector(".tp-read").addEventListener("wheel", (e) => {
    const segEl = e.target.closest(".tp-seg");
    if (!segEl) return;
    e.preventDefault();
    acc += e.deltaY;
    if (Math.abs(acc) < 40) return;
    step(segEl.dataset.seg, acc < 0 ? 1 : -1);
    acc = 0;
  }, { passive: false });

  function apply() {
    const val = `${pad(st.h)}:${pad(st.m)}`;
    const cb = window._timePickerCallback;
    closeTimePicker();
    if (typeof cb === "function") cb(val);
  }

  window._tpKeydown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeTimePicker(); }
    else if (e.key === "Enter") { e.preventDefault(); apply(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      step(st.seg, e.key === "ArrowUp" ? 1 : -1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      st.seg = e.key === "ArrowLeft" ? "h" : "m";
      render();
    }
  };
  document.addEventListener("keydown", window._tpKeydown);

  render();
  window._timePickerCallback = callback;
  document.getElementById("tp-confirm").addEventListener("click", apply);
  document.getElementById("tp-cancel").addEventListener("click", closeTimePicker);

  const rect = anchorEl.getBoundingClientRect();
  const popH = popup.offsetHeight;
  const popW = popup.offsetWidth;
  const below = window.innerHeight - rect.bottom >= popH + 8;
  popup.style.top = Math.max(8, below ? rect.bottom + 6 : rect.top - popH - 6) + "px";
  popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8)) + "px";

  setTimeout(() => {
    document.addEventListener("mousedown", _onTpOutside);
    document.addEventListener("touchstart", _onTpOutside, { passive: true });
  }, 0);
}

function _onTpOutside(e) {
  const popup = document.getElementById('tp-popup');
  if (popup && !popup.contains(e.target)) closeTimePicker();
}

function closeTimePicker() {
  const popup = document.getElementById('tp-popup');
  if (popup) popup.remove();
  if (window._tpKeydown) {
    document.removeEventListener('keydown', window._tpKeydown);
    window._tpKeydown = null;
  }
  document.removeEventListener('mousedown', _onTpOutside);
  document.removeEventListener('touchstart', _onTpOutside);
  window._timePickerCallback = null;
}

// ============= LỚP ĐỀ XUẤT Ở BẢN XEM THỬ =============
// Mở /public/themes/* với ?preview=true: cuộn tới mục mà mẫu khai ở
// CX_THEME.suggest thì các thẻ mẫu khác NỔI LÊN TRÊN thiệp (kiểu màn đề xuất
// cuối video của YouTube) — vuốt ngang để xem, dưới là hai việc (Về trang chủ ·
// Tạo ngay với mẫu này), góc trên phải là nút Ẩn. Hình dạng khai ở .cx-sug* trong
// styles/_common.css; ở đây chỉ dựng khung, chọn mốc bung và nối sự kiện.
(function initPreviewSuggest() {
  const params = new URLSearchParams(window.location.search);

  // CHỈ chạy ở bản xem thử mẫu thiệp, không phải thiệp thật.
  if (params.get("preview") !== "true") return;

  // `source=live` = khung Xem trực tiếp của trang Thiết lập (04-nav-tabs.js):
  // khách đang soạn thiệp CỦA MÌNH, gợi ý đổi mẫu ở đó là lạc chỗ.
  if (params.get("source") === "live") return;

  // `nosug=1`: CHỈ tắt bảng (quay video quảng cáo…) — khác source=live, màn bìa và
  // thẻ cạnh khung máy vẫn giữ nguyên.
  if (params.get("nosug") === "1") return;

  // shell=0 + nằm trong iframe → đang chạy TRONG khung điện thoại của bản xem
  // trước trên máy tính. Đây mới là trang có cuộn nên bảng dựng ở đây, nhưng mọi
  // cú điều hướng phải nhờ trang ngoài làm — đổi URL của iframe thì khách kẹt
  // lại bên trong thân máy.
  const IN_SHELL = params.get("shell") === "0" && window.self !== window.top;

  // Nằm trong iframe của người khác (bản xem trước ở admin, hộp chọn mẫu…) mà
  // KHÔNG phải khung máy của mình → chỉ là ô xem hình, đừng chen gợi ý vào.
  if (window.self !== window.top && !IN_SHELL) return;

  // Lấy tên theme từ URL path: /public/themes/basic-gold/ → basic-gold
  const pathParts = window.location.pathname.replace(/\/$/, "").split("/").filter(Boolean);
  const themeName = pathParts[pathParts.length - 1] || "basic-gold";

  function _display(slug) {
    return String(slug || "").split("-").map(function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }

  const themeDisplay = _display(themeName);

  // Tạo nháp — hoặc hỏi trước nếu khách còn thiệp làm dở. Dùng chung với nút
  // "Tạo ngay" ở trang chủ qua core/helpers/draft-start.js; trang thiệp phải
  // nạp file đó, thiếu là nút này không làm gì.
  function _chooseTheme(theme, display) {
    if (typeof cxStartDraft !== "function") {
      console.error("Thiếu core/helpers/draft-start.js");
      return;
    }
    const slug = theme || themeName;
    // Bộ màu đang thử chỉ đi theo đúng mẫu đang xem (thẻ đề xuất mẫu khác hiện màu gốc).
    const palette = slug === themeName ? cxPreviewPaletteNow() : "";
    cxStartDraft(slug, display || _display(slug), { palette: palette });
  }

  // Trang đã hoá thành khung máy (_cxPreviewShell ở theme-boot.js, cờ
  // .cx-pshell-host): không có gì để cuộn, chỉ đứng nghe lệnh của iframe bên
  // trong. Hỏi lúc _mount chứ không tự đoán theo bề ngang: theme-boot còn xét
  // khổ MÁY, đoán lệch là không bên nào hiện bảng.
  function _listenShell() {
    // Chỉ nghe iframe CON của chính trang này. Thiếu phép kiểm đó thì bất kỳ site
    // nào window.open() trang mẫu cũng gửi được `cx-sug-go` với url `javascript:`
    // → chạy mã trên origin cuoixinh.com. Và url phải là đường dẫn nội bộ.
    window.addEventListener("message", function (e) {
      const frame = document.querySelector("iframe.cx-pshell-view");
      if (!frame || e.source !== frame.contentWindow) return;
      const d = e.data || {};
      if (d.type === "cx-sug-go" && typeof d.url === "string") {
        if (/^\/(?!\/)/.test(d.url)) window.location.href = d.url;
      } else if (d.type === "cx-sug-use") _chooseTheme(d.theme, d.display);
      else if (d.type === "cx-sug-guest") window._cxShellGuestToggle?.();
    });
  }

  // Xem thử mẫu khác ngay trong TAB HIỆN TẠI (cố ý không mở tab mới): đang ở
  // trong khung máy thì nhờ trang ngoài chuyển, để cả khung đổi theo.
  function _go(url) {
    if (IN_SHELL) return parent.postMessage({ type: "cx-sug-go", url: url }, "*");
    window.location.href = url;
  }

  function _use(theme, display) {
    if (IN_SHELL) {
      return parent.postMessage(
        { type: "cx-sug-use", theme: theme, display: display },
        "*"
      );
    }
    _chooseTheme(theme, display);
  }

  // "Xem với tư cách khách mời": nạp lại thiệp với ?guest=&rel= (wedding-helper
  // giả lập link riêng, không ghi DB). Trong khung máy thì nhờ trang ngoài đổi
  // (_cxShellGuestToggle ở theme-boot.js) để mục menu ba chấm cùng một trạng thái.
  const GUEST_ON = params.has("guest");

  function _guest() {
    if (IN_SHELL) return parent.postMessage({ type: "cx-sug-guest" }, "*");
    const q = new URLSearchParams(window.location.search);
    if (GUEST_ON) {
      q.delete("guest");
      q.delete("rel");
    } else {
      q.set("guest", CX_DEMO_GUEST.name);
      q.set("rel", CX_DEMO_GUEST.rel);
    }
    window.location.replace(window.location.pathname + "?" + q);
  }

  // "Tạo ngay" (primary) đứng cạnh câu hỏi "Bạn có thích mẫu này không?"
  // ở đầu bảng — nút đặc DUY NHẤT của lớp phủ; ba lối phụ nằm chung thanh kính
  // ở đáy (.cx-sug-sec).
  // `go` = đường dẫn nội bộ; nút `primary` tạo nháp bằng mẫu ĐANG XEM.
  // "Tạo với AI" sang kho mẫu kèm ?ai= (cxPreviewAiHref, dựng lúc bấm vì bộ màu còn đổi)
  // — XuXi chỉ nạp ở đó (js/ai-assistant.js openFromUrl) và mở sẵn khung chat với mẫu đang xem.
  const SUG_ACTS = [
    { id: "sug-home", label: "Trang chủ", icon: "home", go: "/" },
    {
      id: "sug-ai",
      label: "Tạo với AI",
      img: "/assets/icons/XuXi.webp",
      aria: "Tạo thiệp với mẫu này cùng trợ lý XuXi",
      go: function () { return cxPreviewAiHref(themeName); },
    },
    {
      id: "sug-use",
      label: "Tạo ngay",
      icon: "play",
      aria: "Tạo thiệp với mẫu này",
      primary: true,
    },
    {
      id: "sug-all",
      label: "Kho mẫu",
      icon: "grid",
      aria: "Xem tất cả mẫu thiệp",
      go: "/theme-template/",
    },
  ];

  // Hình học lấy NGUYÊN từ bộ icon lucide, khoá = tên icon. Nhúng thẳng để
  // markup ở đây là chuỗi svg dùng được ngay, không phải chờ một lượt
  // createIcons. Đừng tự vẽ lại cho "gần giống": nét và bo góc của lucide đồng
  // bộ với nhau, vẽ tay là lạc khỏi bộ.
  const SUG_ICONS = {
    home:
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>' +
      '<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    // play: "Tạo ngay" — cùng hình với nút cùng tên ở thẻ mẫu (item-template.js).
    play:
      '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    // layout-grid: ô "Xem tất cả" — bốn ô vuông, đúng nghĩa lưới mẫu.
    grid:
      '<rect width="7" height="7" x="3" y="3" rx="1"/>' +
      '<rect width="7" height="7" x="14" y="3" rx="1"/>' +
      '<rect width="7" height="7" x="14" y="14" rx="1"/>' +
      '<rect width="7" height="7" x="3" y="14" rx="1"/>',
    // eye: nút "Xem trước" trên từng thẻ mẫu — cặp đôi của eye-off bên dưới.
    eye:
      '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/>' +
      '<circle cx="12" cy="12" r="3"/>',
    // user-round: nút "Xem với tư cách khách mời".
    guest: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    // pen-line: "Tạo ngay" trong menu ba chấm — cùng hình với thẻ cạnh khung máy.
    pen:
      '<path d="M13 21h8"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
    // palette: nút đổi màu thiệp neo mép phải (bản xem thử trên điện thoại).
    palette:
      '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/>' +
      '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/>' +
      '<circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/>' +
      '<circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/>' +
      '<circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
    // ellipsis: nút ba chấm góc trên phải (bản xem thử trên điện thoại).
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    // eye-off: nút "Ẩn" ở góc trên phải, đúng glyph YouTube dùng cho việc tắt
    // màn đề xuất.
    hide:
      '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/>' +
      '<path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/>' +
      '<path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/>' +
      '<path d="m2 2 20 20"/>',
  };

  function _sugIcon(name, size) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + (size || 15) +
      '" height="' + (size || 15) + '"' +
      ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
      ' aria-hidden="true" focusable="false"' +
      ' stroke-linecap="round" stroke-linejoin="round">' +
      (SUG_ICONS[name] || "") +
      "</svg>"
    );
  }

  // Khách bật "giảm chuyển động" thì cuộn nhảy thẳng, không trượt.
  function _motion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
  }

  function _esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function _sugTile(it) {
    return (
      '<x-button variant="bare" class="cx-sug-tile' +
      (it.primary ? " is-primary" : "") + (it.img ? " is-ai" : "") + '" id="' + it.id + '"' +
      (it.aria ? ' aria-label="' + it.aria + '"' : "") + ">" +
      '<span class="cx-sug-ico">' +
      (it.img ? '<img src="' + it.img + '" alt="" width="18" height="18" />' : _sugIcon(it.icon, 16)) +
      "</span>" +
      '<span class="cx-sug-tile-lb">' + it.label + "</span>" +
      "</x-button>"
    );
  }

  // Khung chờ của dãy thẻ — cùng khổ thẻ thật nên lúc thay không xô bảng.
  function _skelCards() {
    let html = "";
    for (let i = 0; i < 3; i++) {
      html +=
        '<div class="cx-sug-card is-skel" aria-hidden="true">' +
        '<span class="cx-sug-skel-img"></span>' +
        '<span class="cx-sug-info">' +
        '<span class="cx-sug-skel-line is-long"></span>' +
        '<span class="cx-sug-skel-line"></span>' +
        '<span class="cx-sug-skel-line is-short"></span>' +
        '<span class="cx-sug-skel-btn"></span>' +
        "</span></div>";
    }
    return html;
  }

  const panel = document.createElement("div");
  panel.id = "preview-suggest";
  panel.className = "cx-sug";
  // Chỉ có nghĩa khi người thật đang xem thử → bỏ khỏi ảnh scan mẫu thiệp
  // (scripts/capture.js).
  panel.setAttribute("data-no-scan", "");
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", "Gợi ý mẫu thiệp khác");
  // Phủ TRỌN màn, ba tầng: hỏi về mẫu đang xem (kèm nút Dùng) · dãy mẫu khác ·
  // lối phụ ở đáy. .cx-sug-in tự cuộn dọc khi màn quá thấp.
  panel.innerHTML =
    '<div class="cx-sug-in">' +
    '<div class="cx-sug-ask">' +
    // Nút Ẩn neo ngay trên góc phải thẻ hỏi — cùng bề ngang thẻ.
    '<div class="cx-sug-bar">' +
    '<x-button variant="bare" id="sug-close" class="cx-sug-hide"' +
    ' aria-label="Ẩn gợi ý mẫu thiệp">' +
    _sugIcon("hide", 14) + "Ẩn</x-button>" +
    "</div>" +
    '<div class="cx-sug-ask-card">' +
    // Ảnh chụp mẫu đang xem — src gán lúc nạp trước (_loadThemes), gán sẵn ở
    // đây là ảnh tranh băng thông với màn đầu của thiệp.
    '<img class="cx-sug-ask-thumb" id="sug-cur-thumb" alt=""' +
    ' src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" />' +
    '<div class="cx-sug-ask-txt">' +
    '<p class="cx-sug-ask-head">Bạn đang xem mẫu ' +
    '<b class="cx-sug-ask-name" id="sug-cur-name">' + _esc(themeDisplay) + "</b></p>" +
    '<div class="cx-sug-ask-row">' +
    '<p class="cx-sug-ask-q">Bạn có thích mẫu này không?</p>' +
    SUG_ACTS.filter(function (it) { return it.primary; }).map(_sugTile).join("") +
    "</div>" +
    "</div>" +
    "</div>" +
    '<x-button variant="bare" id="sug-guest" class="cx-sug-guest">' +
    _sugIcon("guest", 14) +
    (GUEST_ON ? "Xem bản mẫu" : "Xem với tư cách khách mời") +
    "</x-button>" +
    "</div>" +
    '<div class="cx-sug-more">' +
    // Dãy thẻ dựng sẵn skeleton: danh sách chỉ được gọi lúc bảng bung (xem
    // _loadThemes), chờ mạng thì khách thấy khung đang tải chứ không thấy trống.
    '<p class="cx-sug-title" id="sug-title">Hoặc xem thêm mẫu khác</p>' +
    '<div class="cx-sug-row" id="sug-row">' + _skelCards() + "</div>" +
    '<div class="cx-sug-dots" id="sug-dots"></div>' +
    "</div>" +
    '<div class="cx-sug-sec">' +
    SUG_ACTS.filter(function (it) { return !it.primary; }).map(_sugTile).join("") +
    "</div>" +
    "</div>";

  // --- DANH SÁCH MẪU KHÁC ---
  // Nạp một lần, khi khách cuộn tới CÁCH mốc bung khoảng một màn (_watch): chưa
  // xem tới đó thì không tranh băng thông với ảnh thiệp, mà tới lúc bung thì
  // danh sách lẫn ảnh thẻ đầu đã về — đợi tới lúc bung mới gọi là thẻ hiện trễ
  // (ảnh chụp mẫu ~150KB/tấm, danh sách còn phải gọi mạng khi cache hết hạn).
  let loaded = false;

  function _loadThemes() {
    if (loaded) return;
    loaded = true;
    const row = document.getElementById("sug-row");
    if (row && !row.querySelector(".is-skel")) row.innerHTML = _skelCards();
    const thumb = document.getElementById("sug-cur-thumb");
    if (thumb && !thumb.dataset.set) {
      thumb.dataset.set = "1";
      // Mẫu chưa có ảnh chụp (base-theme…) thì bỏ hẳn ô ảnh.
      thumb.addEventListener("error", function () { thumb.hidden = true; }, { once: true });
      thumb.src = "/assets/images/templates/" + themeName + ".jpg";
    }
    if (!window.templatesDAL) return _loadFailed();

    window.templatesDAL
      .list()
      .then(function (rows) {
        const all = (rows || [])
          .map(function (t) {
            return {
              theme: t.theme,
              name: t.name,
              desc: t.description,
              cat: t.category,
              url: t.previewUrl,
            };
          })
          .filter(function (t) { return t.theme; });

        // Gợi ý theo THỂ LOẠI của mẫu đang xem, lấy hết chứ không cắt bớt:
        // khách vào xem một mẫu vintage thì thứ đáng gợi ý là các mẫu vintage
        // còn lại. Mẫu đang xem không nằm trong danh sách (nó ở ngay đây rồi).
        const cur = all.filter(function (t) { return t.theme === themeName; })[0];
        const curName = document.getElementById("sug-cur-name");
        if (cur && cur.name && curName) curName.textContent = cur.name;
        const rest = all.filter(function (t) { return t.theme !== themeName; });
        const same = cur && cur.cat
          ? rest.filter(function (t) { return t.cat === cur.cat; })
          : [];

        // Thể loại chỉ có mỗi mẫu đang xem thì thà gợi ý mẫu khác thể loại còn
        // hơn không gợi ý gì.
        _renderThemes(same.length ? same : rest);
      })
      .catch(_loadFailed);
  }

  // Tải hỏng: thay skeleton bằng một dòng báo + nút Thử lại — bảng chỉ bung một
  // lần (Ẩn rồi là thôi) nên không trông vào "lần bung sau" được.
  function _loadFailed() {
    loaded = false;
    const row = document.getElementById("sug-row");
    if (!row) return;
    row.innerHTML =
      '<div class="cx-sug-err">Không tải được danh sách mẫu.' +
      '<x-button variant="bare" class="cx-sug-retry">Thử lại</x-button></div>';
    row.querySelector(".cx-sug-retry")?.addEventListener("click", _loadThemes);
  }

  // Hai việc làm được với MỘT mẫu trong dãy, bày ngay trên thẻ: xem thử mẫu đó
  // (giống bấm cả thẻ) và tạo nháp bằng mẫu đó luôn — khách ưng ngay tấm ảnh
  // thì khỏi phải mở mẫu ra. Cả hai đều là nút PHỤ (không tô đặc): nút chính
  // của màn là "Tạo ngay" ở đầu bảng.
  const SUG_CARD_ACTS = [
    { act: "view", label: "Xem trước", icon: "eye" },
    { act: "use", label: "Tạo ngay", icon: "play", use: true },
  ];

  // Thẻ dùng ẢNH CHỤP SẴN của mẫu (/assets/images/templates/*.jpg) — cùng bộ
  // ảnh với lưới mẫu ở trang chủ và /theme-template.
  function _renderThemes(list) {
    const row = document.getElementById("sug-row");
    if (!row) return;
    row.innerHTML = list
      .map(function (t, i) {
        const url = t.url || "/public/themes/" + t.theme + "/?preview=true";
        const name = t.name || t.theme;
        return (
          // Không role=button: thẻ chứa nút con, nút lồng nút là sai ngữ
          // nghĩa. Bàn phím đi qua nút "Xem trước" — cùng việc với bấm thẻ.
          '<div class="cx-sug-card"' +
          ' data-url="' + _esc(url) + '"' +
          ' data-theme="' + _esc(t.theme) + '"' +
          ' data-name="' + _esc(name) + '">' +
          // Hai thẻ đầu tải ngay (lớp phủ còn ẩn lúc nạp trước), còn lại chờ
          // khách vuốt tới.
          '<img src="/assets/images/templates/' + _esc(t.theme) + '.jpg"' +
          ' alt=""' + (i < 2 ? "" : ' loading="lazy"') + " />" +
          '<div class="cx-sug-info">' +
          '<p class="cx-sug-name">' + _esc(name) + "</p>" +
          // Mô tả bị cắt dòng → title giữ bản đủ cho người dùng chuột.
          '<p class="cx-sug-desc" title="' + _esc(t.desc || "") + '">' +
          _esc(t.desc || "") + "</p>" +
          '<div class="cx-sug-mini flex-col">' +
          SUG_CARD_ACTS.map(function (a) {
            return (
              '<x-button variant="bare" data-act="' + a.act + '"' +
              ' class="cx-sug-mini-btn' + (a.use ? " is-use" : "") + '"' +
              ' aria-label="' + _esc(a.label + " " + name) + '">' +
              '<span class="cx-sug-ico">' + _sugIcon(a.icon, 14) + "</span>" +
              a.label +
              "</x-button>"
            );
          }).join("") +
          "</div>" +
          "</div>" +
          "</div>"
        );
      })
      .join("");

    const title = document.getElementById("sug-title");
    if (title) title.style.display = list.length ? "" : "none";

    // Ảnh chụp mẫu khá nặng và thẻ ngoài khung là lazy — còn nhấp nháy nền
    // (cờ .is-loading) cho tới khi ảnh về.
    row.querySelectorAll(".cx-sug-card img").forEach(function (img) {
      if (img.complete && img.naturalWidth) return;
      img.classList.add("is-loading");
      const done = function () { img.classList.remove("is-loading"); };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });

    const cards = Array.from(row.querySelectorAll(".cx-sug-card"));
    cards.forEach(function (card) {
      card.addEventListener("click", function () { _go(card.dataset.url); });
      // Cả thẻ bấm được → nút con phải chặn nổi bọt, không thì bấm "Tạo ngay"
      // vừa tạo nháp vừa điều hướng sang trang xem thử.
      card.querySelectorAll("[data-act]").forEach(function (btn) {
        btn.addEventListener("click", function (e) {
          e.stopPropagation();
          if (btn.dataset.act === "use") _use(card.dataset.theme, card.dataset.name);
          else _go(card.dataset.url);
        });
      });
    });

    _buildDots(row, cards);
    _dragScroll(row, cards);
  }

  // Kéo dãy thẻ bằng chuột (máy tính không vuốt được). Chỉ nhận pointer chuột,
  // cảm ứng giữ cuộn gốc. Lệch quá 6px mới tính là kéo → bấm thẻ vẫn là bấm; kéo
  // xong thì nuốt cú click kèm theo. Tắt snap lúc kéo cho mượt, thả ra tự trượt
  // về mép thẻ gần nhất rồi mới bật lại.
  function _dragScroll(row, cards) {
    if (row.dataset.drag) return;
    row.dataset.drag = "1";
    let down = false;
    let moved = false;
    let x0 = 0;
    let left0 = 0;

    row.addEventListener("dragstart", function (e) { e.preventDefault(); });
    row.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      moved = false;
      x0 = e.clientX;
      left0 = row.scrollLeft;
    });
    row.addEventListener("pointermove", function (e) {
      if (!down) return;
      const dx = e.clientX - x0;
      if (!moved) {
        if (Math.abs(dx) < 6) return;
        moved = true;
        row.setPointerCapture(e.pointerId);
        row.classList.add("is-drag");
      }
      row.scrollLeft = left0 - dx;
    });
    function _end() {
      if (!down) return;
      down = false;
      if (!moved) return;
      row.classList.remove("is-drag");
      let best = cards[0];
      cards.forEach(function (c) {
        if (Math.abs(c.offsetLeft - row.scrollLeft) <
            Math.abs(best.offsetLeft - row.scrollLeft)) best = c;
      });
      row.scrollTo({ left: best.offsetLeft, behavior: _motion() });
      setTimeout(function () { row.classList.remove("is-free"); }, 400);
      row.classList.add("is-free");
    }
    row.addEventListener("pointerup", _end);
    row.addEventListener("pointercancel", _end);
    row.addEventListener("click", function (e) {
      if (!moved) return;
      moved = false;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }

  // Chấm dưới dãy thẻ: một chấm một thẻ, bấm thì cuộn tới thẻ đó. Chỉ số thẻ
  // đang xem suy ra bằng cách so `offsetLeft` với vị trí cuộn — chắc chắn hơn
  // là chia cho bề ngang thẻ, vì thẻ đầu/cuối còn có padding của dãy.
  // Một thẻ — hoặc màn đủ rộng bày hết, không còn gì để cuộn — thì giấu chấm.
  function _buildDots(row, cards) {
    const dots = document.getElementById("sug-dots");
    if (!dots) return;

    if (cards.length < 2) {
      dots.innerHTML = "";
      dots.style.display = "none";
      return;
    }
    function _fit() {
      dots.style.display = row.scrollWidth > row.clientWidth + 1 ? "" : "none";
    }
    _fit();
    window.addEventListener("resize", _fit, { passive: true });
    dots.innerHTML = cards
      .map(function (_, i) {
        return (
          '<button type="button" class="cx-sug-dot' + (i ? "" : " is-on") + '"' +
          ' aria-label="Mẫu thứ ' + (i + 1) + '"></button>'
        );
      })
      .join("");

    const items = Array.from(dots.children);

    function _sync() {
      let best = 0;
      let min = Infinity;
      cards.forEach(function (c, i) {
        const d = Math.abs(c.offsetLeft - row.scrollLeft);
        if (d < min) {
          min = d;
          best = i;
        }
      });
      items.forEach(function (d, i) {
        d.classList.toggle("is-on", i === best);
      });
    }

    row.addEventListener("scroll", _sync, { passive: true });
    items.forEach(function (d, i) {
      d.addEventListener("click", function () {
        row.scrollTo({ left: cards[i].offsetLeft, behavior: _motion() });
      });
    });
  }

  // --- MỐC BUNG BẢNG ---
  // Mỗi mẫu tự khai `CX_THEME.suggest` = selector của mục mà bảng phải bung ra
  // khi khách cuộn tới. Mặc định là chân thiệp — mục cuối cùng ở mọi mẫu hiện
  // có. Bung rồi thì ĐỨNG YÊN: chỉ nút X mới đóng, cuộn ngược lên
  // không thu lại (khách đang cân nhắc mẫu khác, giật bảng đi là mất mạch).
  const SUG_ANCHOR = "#section-footer";
  // Tới mốc rồi còn đợi bấy nhiêu mới bung — khách kịp đọc hết chân thiệp.
  const SUG_DELAY_MS = 1000;
  let dismissed = false;

  function _open() {
    if (dismissed || panel.classList.contains("is-open")) return;
    panel.classList.add("is-open");
    _loadThemes();
  }

  function _close() {
    panel.classList.remove("is-open");
  }

  // Mốc dự phòng khi mục được khai KHÔNG có thật hoặc bị tắt theo dữ liệu
  // thiệp: lấy mục hiển thị cuối cùng, để bảng vẫn có lúc xuất hiện.
  function _lastSection() {
    const host = document.getElementById("main-card") || document.body;
    return Array.from(host.querySelectorAll("section"))
      .filter(function (el) {
        return el.offsetParent !== null && el.offsetHeight > 0;
      })
      .pop();
  }

  let watched = null;
  let prefetcher = null;

  let _unwatch = function () {};

  function _watch(el) {
    if (!el || el === watched || !("IntersectionObserver" in window)) return;
    _unwatch();
    if (prefetcher) prefetcher.disconnect();
    watched = el;
    // Nạp trước khi mốc còn cách đáy màn một màn hình.
    prefetcher = new IntersectionObserver(function (entries) {
      if (!entries.some(function (en) { return en.isIntersecting; })) return;
      prefetcher.disconnect();
      _loadThemes();
    }, { rootMargin: "0px 0px 100% 0px" });
    prefetcher.observe(el);
    // Chỉ bung khi MÉP TRÊN của mốc đã lên tới giữa màn, không phải lúc vừa ló ở
    // mép dưới. Tự đo bằng getBoundingClientRect: rootMargin của IntersectionObserver
    // bị bỏ qua khi thiệp nằm trong iframe (khung máy xem thử). Mốc sát cuối trang
    // có thể không bao giờ lên tới giữa → chạm đáy trang lúc mốc đang hiện cũng tính.
    // Tới mốc thì hẹn SUG_DELAY_MS mới bung; trong lúc chờ mà khách cuộn ngược
    // khỏi mốc thì huỷ hẹn, tới lại thì đếm lại từ đầu.
    let raf = 0;
    let timer = 0;
    function _reached() {
      if (_hidden(el)) return false;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // Mẫu lật trang NGANG (moody-cinematic): mục ở trang khác vẫn có top ≈ 0,
      // chỉ xét chiều dọc là bung ngay lúc mới vào.
      if (r.right <= 0 || r.left >= window.innerWidth) return false;
      // Mép trên đã qua giữa màn (kể cả vuốt nhanh lướt qua hẳn mốc).
      if (r.top <= vh / 2) return true;
      const se = document.scrollingElement || document.documentElement;
      return r.top < vh && se.scrollTop + vh >= se.scrollHeight - 4;
    }
    function _check() {
      raf = 0;
      if (!_reached()) {
        clearTimeout(timer);
        timer = 0;
      } else if (!timer) {
        timer = setTimeout(_hit, SUG_DELAY_MS);
      }
    }
    function _onScroll() {
      if (!raf) raf = requestAnimationFrame(_check);
    }
    // capture: bắt cả cuộn của khung con, mẫu nào cuộn trong một thẻ riêng vẫn đo được.
    document.addEventListener("scroll", _onScroll, { passive: true, capture: true });
    window.addEventListener("resize", _onScroll);
    _unwatch = function () {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(timer);
      timer = 0;
      document.removeEventListener("scroll", _onScroll, { capture: true });
      window.removeEventListener("resize", _onScroll);
    };
    function _hit() {
      _unwatch();
      _open();
    }
  }

  function _hidden(el) {
    return !el || el.offsetParent === null || el.offsetHeight === 0;
  }

  // Nút ba chấm góc trên phải — bản tương đương menu ba chấm của khung máy (máy tính)
  // cho điện thoại, nơi trang mẫu chạy thẳng không có khung. Trong khung máy (IN_SHELL)
  // thì không dựng: chrome của khung đã có. Nút nhạc neo cùng góc nên cờ .cx-pmenu-on
  // đẩy nó xuống dưới (styles/_music-player.css).
  function _mountMenu() {
    if (IN_SHELL) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cx-pmenu-btn";
    btn.setAttribute("data-no-scan", "");
    btn.setAttribute("aria-label", "Tùy chọn mẫu thiệp");
    btn.setAttribute("aria-haspopup", "menu");
    btn.innerHTML = _sugIcon("more", 20);
    document.body.appendChild(btn);
    document.documentElement.classList.add("cx-pmenu-on");

    let pop = null;
    function _build() {
      pop = document.createElement("x-popover");
      pop.setAttribute("placement", "bottom");
      pop.setAttribute("align", "end");
      pop.setAttribute("width", "248");
      document.body.appendChild(pop);
      // Nhãn của x-popover là HTML: dòng tên (kèm tag) + dòng mô tả, cùng câu với thẻ
      // cạnh khung máy (theme-boot.js).
      const row = function (title, desc, tag) {
        return (
          '<span class="cx-pmenu-lb">' + title +
          (tag ? '<span class="cx-pside-tag">' + tag + "</span>" : "") +
          '</span><span class="cx-pmenu-desc">' + desc + "</span>"
        );
      };
      pop.setItems([
        {
          icon: _sugIcon("guest", 16),
          label: GUEST_ON
            ? row("Xem bản mẫu", "Bỏ tên khách trên thiệp")
            : row("Xem với tư cách khách mời",
                "Thiệp gửi tới: " + _esc(CX_DEMO_GUEST.rel + " " + CX_DEMO_GUEST.name)),
          onClick: _guest,
        },
        {
          icon: _sugIcon("pen", 16),
          label: row("Tạo ngay", "Tự điền từng bước"),
          onClick: function () { _use(); },
        },
        {
          icon: '<img src="/assets/icons/XuXi.webp" alt="" width="22" height="22" />',
          label: row("Tạo với AI", "Kể cho XuXi, thiệp tự điền sẵn", "5 phút"),
          onClick: function () { _go(cxPreviewAiHref(themeName)); },
        },
        {
          icon: _sugIcon("home", 16),
          label: row("Trang chủ", "Về trang chủ Cưới Xinh"),
          onClick: function () { _go("/"); },
        },
      ]);
    }
    // x-popover.js không nằm trong bộ script của mẫu thiệp — nạp lúc bấm lần đầu.
    function _loadPopover(cb) {
      if (window.customElements.get("x-popover")) return cb();
      const sc = document.createElement("script");
      sc.src = "/core/x-popover.js";
      sc.onload = cb;
      document.head.appendChild(sc);
    }
    btn.addEventListener("click", function () {
      _loadPopover(function () {
        if (!pop) _build();
        pop.toggle(btn);
      });
    });
  }

  // Chọn bộ màu trên điện thoại (trang mẫu chạy thẳng, không khung máy): một nút tròn nhỏ
  // ngay dưới nút ba chấm, bấm thì bung cột chấm màu — thấy 4 chấm, cuộn dọc xem tiếp, mép còn màu
  // phía sau thì mờ dần (.is-up/.is-down). Đổi màu đi qua cxPreviewPalette (ghi ?pal= lên URL).
  function _mountPalette() {
    if (IN_SHELL) return;
    const box = document.createElement("div");
    box.className = "cx-ppal";
    box.setAttribute("data-no-scan", "");
    box.innerHTML =
      '<x-button variant="bare" class="cx-ppal-btn" aria-label="Đổi màu thiệp" aria-expanded="false">' +
      _sugIcon("palette", 18) +
      "</x-button>" +
      '<div class="cx-ppal-list" hidden></div>';
    document.body.appendChild(box);
    document.documentElement.classList.add("cx-ppal-on");
    const list = box.querySelector(".cx-ppal-list");
    let built = false;

    const fade = function () {
      list.classList.toggle("is-up", list.scrollTop > 2);
      list.classList.toggle("is-down", list.scrollTop + list.clientHeight < list.scrollHeight - 2);
    };
    const sync = function () {
      const cur = cxPreviewPaletteId();
      list.querySelectorAll("[data-pal]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.pal === cur ? "true" : "false");
      });
    };
    const toggle = function (open) {
      list.hidden = !open;
      box.classList.toggle("is-open", open);
      document.documentElement.classList.toggle("cx-ppal-open", open);
      box.querySelector(".cx-ppal-btn")?.setAttribute("aria-expanded", open ? "true" : "false");
      if (!open) return;
      if (built) return fade();
      built = true;
      cxPreviewPalettes().then(function (items) {
        list.innerHTML = cxPreviewPaletteSwatches(items, cxPreviewPaletteId(), "cx-ppal-sw");
        const on = list.querySelector('[aria-pressed="true"]');
        if (on) list.scrollTop = on.offsetTop - (list.clientHeight - on.offsetHeight) / 2;
        fade();
      });
    };

    list.addEventListener("scroll", fade, { passive: true });
    box.addEventListener("click", function (e) {
      if (e.target.closest(".cx-ppal-btn")) return toggle(list.hidden);
      const b = e.target.closest("[data-pal]");
      if (b) cxPreviewPalette(b.dataset.pal).then(sync);
    });
    document.addEventListener("click", function (e) {
      if (!list.hidden && !box.contains(e.target)) toggle(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !list.hidden) toggle(false);
    });
  }

  function _mount() {
    if (document.documentElement.classList.contains("cx-pshell-host")) {
      return _listenShell();
    }
    _mountMenu();
    _mountPalette();
    document.body.appendChild(panel);

    function _dismiss() {
      dismissed = true;
      _close();
    }
    document.getElementById("sug-close").addEventListener("click", _dismiss);
    // Esc = nút Ẩn, chỉ khi bảng đang mở.
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("is-open")) _dismiss();
    });

    document.getElementById("sug-guest").addEventListener("click", _guest);

    SUG_ACTS.forEach(function (it) {
      const el = document.getElementById(it.id);
      if (!el) return;
      el.addEventListener("click", function () {
        if (it.primary) return _use();
        _go(typeof it.go === "function" ? it.go() : it.go);
      });
    });

    // Markup của mục có sẵn từ đầu nên bám được ngay; mục bị `display:none` cũng
    // bám được — IntersectionObserver chỉ báo khi nó hiện ra và lọt vào tầm
    // nhìn, đúng thứ mình cần.
    const T = window.CX_THEME || {};
    _watch(document.querySelector(T.suggest || SUG_ANCHOR));

    // Mục được khai có thể bị TẮT theo dữ liệu thiệp —
    // chỉ sau khi API trả dữ liệu mới biết. Lúc đó chuyển sang mốc dự phòng,
    // nếu không thì bảng chẳng bao giờ bung.
    setTimeout(function () {
      if (!panel.classList.contains("is-open") && _hidden(watched)) {
        _watch(_lastSection());
      }
    }, 2500);

    // Mở/đóng bằng tay — để thử nhanh trong console, và cho mẫu nào muốn tự
    // quyết định lúc nào là đúng lúc.
    window.cxSuggest = {
      show: function () {
        dismissed = false;
        _open();
      },
      hide: _close,
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", _mount);
  } else {
    _mount();
  }
})();
