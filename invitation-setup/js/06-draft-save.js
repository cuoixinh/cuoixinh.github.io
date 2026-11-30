// Tự động lưu nháp, thanh toán bản nháp, mã hoá và mở màn khách mời.
//
// Tách từ index.js (dòng 1385–1546 bản gốc). Thứ tự nạp khai báo ở loader.js.

// ============= AUTO-SAVE =============
let _autoSaveTimer = null;

function _doAutoSave() {
  const form = document.getElementById("wedding-form");
  if (!form) return;

  const formData = new FormData(form);
  const payload = {
    id: WEDDING_ID,
    slug: WEDDING_SLUG,
    theme: WEDDING_THEME,
    is_active: true,
    theme_setting: _themeSetting,
  };

  formData.forEach((value, key) => {
    if (key === "gallery_images_raw" || key === "slug") return;
    if (typeof value !== "string") return;
    if (value.trim()) {
      payload[key] = value.trim();
    } else if (
      key.includes("_url") ||
      key.includes("_lunar") ||
      key.endsWith("_date")
    ) {
      payload[key] = null;
    }
  });

  // YouTube music — URL thật nằm ở thẻ ẩn (#music-url-input); input chỉ hiện tên bài
  payload.music_url =
    document.getElementById("music-url-input")?.value?.trim() || null;

  // Câu mẫu chia sẻ (ngoài <form>)
  payload.share_message_template =
    document.getElementById("share-message-template")?.value?.trim() || null;

  // Gallery (filenames đã lưu — pending uploads là blob trong memory, ko thể lưu localStorage)
  const galleryTA = document.querySelector(
    'textarea[name="gallery_images_raw"]',
  );
  payload.gallery_images = galleryTA
    ? galleryTA.value.trim().split("\n").filter(Boolean)
    : [];

  // Nháp localStorage không đi qua Edge Function nào nên đây là chỗ duy nhất chặn
  // ảnh `blob:`/`data:` lọt vào bản nháp (xem core/utils.js).
  _dropLocalOnlyImageRefs(payload);

  // Thiệp đã lên DB thì không giữ bản sao local (loadData không đọc nó) — bản sao
  // đó chỉ thành "thiệp đang viết dở" ma và bị màn thanh toán đẩy đè lên DB.
  if (_isLocalDraft) saveLocalDraft(payload);
  _syncLocalOrder(); // bản nháp cũng hiện trong "Đơn hàng" (khách: guestOrders) ngay khi đã có tên
}

// tab: tab nào bị sửa để gắn dấu * đúng chỗ ("edit" mặc định — form chính)
function _scheduleAutoSave(tab = "edit") {
  _setDirty(true, tab);
  // Lịch sử tab Giao diện ghi nhận từ đây (js/28-theme-history.js).
  if (tab === "theme") window.cxThemeHistNote?.();
  // Đã mua thiệp (đã thanh toán, is_published = true) → không auto-save nữa
  if (IS_PUBLISHED) return;
  clearTimeout(_autoSaveTimer);
  _autoSaveTimer = setTimeout(_doAutoSave, 1500);
}

function _initAutoSave() {
  const form = document.getElementById("wedding-form");
  if (!form) return;
  // Bọc arrow để không truyền event làm tham số tab
  form.addEventListener("input", () => _scheduleAutoSave("edit"));
  form.addEventListener("change", () => _scheduleAutoSave("edit"));
}

// ============= DRAFT PAYMENT =============

// plan: id gói chọn sẵn ở màn thanh toán ("basic" | "6m" | "lifetime" — xem PLANS ở _shared/plans.ts),
// bỏ trống = mặc định.
function openPaymentForDraft(plan) {
  const templateName =
    sessionStorage.getItem("draft_template_name") || "Thiệp Cưới";
  window.location.href = cxCheckoutUrl({
    id: WEDDING_ID,
    theme: WEDDING_THEME,
    name: templateName,
    plan,
  });
}

// ============= ENCRYPTION/DECRYPTION FUNCTIONS =============

function encryptData(text) {
  if (!text) return "";
  try {
    const encrypted = CryptoJS.AES.encrypt(text, ENCRYPTION_KEY).toString();
    // Make URL-safe by encoding to Base64
    return encodeURIComponent(encrypted);
  } catch (error) {
    console.error("Encryption error:", error);
    throw new Error("Lỗi mã hóa dữ liệu");
  }
}

function decryptData(encryptedText) {
  if (!encryptedText) return "";
  try {
    const decoded = decodeURIComponent(encryptedText);
    const decrypted = CryptoJS.AES.decrypt(decoded, ENCRYPTION_KEY);
    return decrypted.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    console.error("Decryption error:", error);
    return "";
  }
}

// ============= GUESTS PAGE ===============

let _guestsIframeLoadedId = null;

function openGuestsPage(e) {
  if (e) e.preventDefault();
  if (typeof _cxThemeGuard === "function" && _cxThemeGuard("guests")) return;
  if (!WEDDING_ID) {
    showToast("Cần lưu thiệp trước khi quản lý khách mời", "warning");
    return;
  }
  cxPauseAllMusic("guests");

  // Lưu tab vào URL mà không reload
  const _url = new URL(window.location.href);
  _url.searchParams.set("tab", "guests");
  history.replaceState(null, "", _url);

  const formPanel = document.getElementById("form-panel");
  const previewPanel = document.getElementById("preview-panel");
  const configPanel = document.getElementById("config-panel");
  const guestsPanel = document.getElementById("guests-panel");

  _syncRail("guests");

  // Chưa xuất bản → hiện lớp khoá; đã xuất bản → nạp iframe quản lý khách mời
  _updateGuestsPanelLock();

  _isPreviewActive = false;
  formPanel.classList.add("hidden");
  previewPanel.classList.add("hidden");
  configPanel.classList.add("hidden");
  if (guestsPanel) guestsPanel.classList.remove("hidden");
  _setActiveTab("guests");
}

// Thiệp đã xuất bản mà mất phiên đăng nhập thì lý do bị khoá KHÔNG phải "chưa xuất
// bản" — đổi lời cho khớp, nút bấm vẫn là publishWedding() vì hàm đó tự mở popup
// đăng nhập khi chưa có user.
function _setGuestsLockReason(reason) {
  const desc = document.getElementById("guests-lock-desc");
  const cta = document.getElementById("guests-lock-cta-label");
  if (desc) {
    desc.textContent =
      reason === "logged-out"
        ? "Phiên đăng nhập đã kết thúc. Đăng nhập lại để thêm và quản lý danh sách khách mời."
        : "Bạn cần xuất bản thiệp cưới trước khi thêm và quản lý danh sách khách mời.";
  }
  if (cta) {
    cta.textContent = reason === "logged-out" ? "Đăng nhập" : "Xuất bản thiệp";
  }
}

// Đồng bộ lớp khoá / iframe của panel khách mời theo trạng thái xuất bản.
// Xét cả IS_LOGIN: quản lý khách mời cần JWT, đã đăng xuất thì iframe chỉ nạp ra
// lỗi — khoá lại và mời đăng nhập rõ ràng hơn.
function _updateGuestsPanelLock() {
  const guestsLock = document.getElementById("guests-lock");
  const iframe = document.getElementById("guests-iframe");
  if (!(IS_PUBLISHED && IS_LOGIN)) {
    // Chưa xuất bản (hoặc đã xuất bản mà mất phiên đăng nhập): khoá, không nạp iframe
    _setGuestsLockReason(IS_PUBLISHED ? "logged-out" : "unpublished");
    if (guestsLock) {
      guestsLock.classList.remove("hidden");
      guestsLock.classList.add("flex");
    }
    if (iframe) iframe.classList.add("hidden");
  } else {
    if (guestsLock) {
      guestsLock.classList.add("hidden");
      guestsLock.classList.remove("flex");
    }
    if (iframe) {
      iframe.classList.remove("hidden");
      if (_guestsIframeLoadedId !== WEDDING_ID) {
        iframe.src = `guests/?id=${WEDDING_ID}&embed=1`;
        _guestsIframeLoadedId = WEDDING_ID;
      }
    }
  }
  if (window.lucide) lucide.createIcons();
}

// Gọi từ trong iframe guests (nút quay lại) để về màn chỉnh sửa mà không load trang
function exitGuestsPanel() {
  switchTab("edit");
}

