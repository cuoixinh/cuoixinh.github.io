// Đổ kết quả AI vào form thiệp. Tách khỏi khung chat vì chat chỉ lo hội thoại,
// còn việc bind vào control là chuyện riêng của trang thiết lập.
//
// Nạp SAU các file dựng form (cần _loveStoryItems, _tlLoad, SECTION_VIS_FIELDS,
// BANK_LIST, flatpickrInstances) và TRƯỚC js/ai-assistant.js. Cũng khai cxAiMediaSink —
// đích ghi của các ô chọn ảnh/nhạc/bản đồ/mẫu trong khung chat (js/ai-chat-media.js).

// Đổ một thiệp do AI dựng vào form đang mở. Gọi từ khung chat (js/ai-assistant.js);
// mọi giá trị đi qua _aiSetField để x-input/flatpickr/ô ngân hàng đồng bộ đúng.
// `only` = phần vừa sửa ({fields:[…], story_quote, love_story, timeline}): chỉ đổ đúng
// phần đó để không ghi đè chỗ khách đã tự chỉnh tay sau lần áp dụng trước.
function cxApplyAiCard(result, only) {
  if (!result) return;
  if (only) result = _aiPick(result, only);

  // 1) Slogan → dùng lại cơ chế của randomQuote (set value + dispatch input để autosave + x-input đồng bộ)
  if (result.story_quote) {
    const ta = document.getElementById("story-quote-textarea");
    if (ta) {
      ta.value = result.story_quote;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  // 2) Chuyện tình yêu → thay CHỮ của danh sách hiện tại, ảnh giữ nguyên
  if (Array.isArray(result.love_story) && result.love_story.length) {
    applyLoveStoryText(result.love_story);
  }

  // 3) Các field trích xuất/sinh khác (gồm ngày & giờ cưới AI trích từ Thông tin) → đổ vào form
  const f = result.fields || {};
  Object.keys(f).forEach((key) => _aiSetField(key, f[key]));
  (result.cleared || []).forEach(_aiClearField);

  // 4) Lịch trình → thay danh sách hiện tại. AI trả kiểu cũ (type lễ/tiệc, không có ngày):
  // _tlLoad lấy ngày từ form nên phải chạy SAU bước 3.
  if (Array.isArray(result.timeline) && result.timeline.length) {
    _tlLoad(result.timeline, null);
  }

  // 5) Bật hiển thị các section tương ứng khi có nội dung
  if ((result.love_story || []).length) _aiEnableSection("love_story");
  if ((result.timeline || []).length) _aiEnableSection("timeline");
  if (f.rsvp_message) _aiEnableSection("rsvp");
  if (f.footer_text) _aiEnableSection("footer");
  if (f.groom_father || f.groom_mother || f.bride_father || f.bride_mother)
    _aiEnableSection("family");
  if (
    f.groom_party_date ||
    f.groom_party_time ||
    f.groom_party_location ||
    f.bride_party_date ||
    f.bride_party_time ||
    f.bride_party_location
  )
    _aiEnableSection("party");
  if (
    f.groom_bank_name ||
    f.groom_bank_number ||
    f.groom_bank_owner ||
    f.bride_bank_name ||
    f.bride_bank_number ||
    f.bride_bank_owner
  )
    _aiEnableSection("gift");

  // 6) Nhạc + bản đồ khách chọn ở khung chat TRANG CHỦ (CXChatMedia.handoff). Ảnh thì
  // đã nằm sẵn trong IndexedDB dưới mã nháp này, _idbRestoreAll nhặt lên. Sau bước 4:
  // bản đồ cần ô địa điểm đã có chữ. Để CUỐI và bọc riêng từng món: hỏng một món
  // (script cũ trong cache…) không được kéo theo các bước nội dung ở trên.
  const media = result.media || {};
  if (media.music?.url) {
    try {
      selectYouTubeSong(media.music.url, media.music.title || "");
      _aiEnableSection("music");
      _scheduleAutoSave("config");
    } catch (e) {
      console.error("cxApplyAiCard music:", e);
    }
  }
  Object.entries(media.maps || {}).forEach(([side, m]) => {
    try {
      _cxSetMap(side, m?.embed, m?.name);
    } catch (e) {
      console.error("cxApplyAiCard map:", side, e);
    }
  });
  // Ô "Trùng địa điểm" của hai tiệc — SAU bản đồ vì bật lên là chép địa điểm + bản đồ của lễ
  // sang tiệc. Tính theo địa điểm AI vừa trả (nhà hàng khác nhà → bỏ tích), rồi để lựa chọn
  // khách tích ở khung chat trang chủ (media.same) quyết định sau cùng.
  const same = { ..._aiPartySame(f), ...(media.same || {}) };
  Object.entries(same).forEach(([side, on]) => {
    try {
      if (typeof on === "boolean") togglePartySameLoc(side.replace("_party", ""), null, on);
    } catch (e) {
      console.error("cxApplyAiCard same:", side, e);
    }
  });

  // Hidden input set bằng code không tự phát event → gọi autosave + chấm lại thanh bước thủ công
  _scheduleAutoSave();
  window.cxRefreshStepStatus?.();
  // Tên cô dâu chú rể vừa vào form → dựng luôn slug (chạy nền: phải hỏi server slug trùng chưa).
  window.cxAutoSlug?.().catch((e) => console.error("cxApplyAiCard slug:", e));

  showToast("Đã áp dụng nội dung AI vào thiệp", "success");
}

// Tiệc nào có địa điểm trong lượt này thì "trùng" = địa điểm đó bằng nơi nguồn (nhà trai theo
// lễ cưới; nhà gái theo vu quy khi có, không thì lễ cưới — như togglePartySameLoc). Tiệc không
// nhắc tới thì không đụng: lượt vá chỉ đổi phần khách vừa sửa.
function _aiPartySame(f) {
  const norm = (v) => String(v || "").toLowerCase().replace(/[\s,.]+/g, " ").trim();
  const vuQuy = _aiFieldValue("vu_quy_enabled") === "true";
  const src = { groom: "ceremony_location", bride: vuQuy ? "vu_quy_location" : "ceremony_location" };
  const out = {};
  ["groom", "bride"].forEach((side) => {
    const key = `${side}_party_location`;
    if (!(key in f) && !(src[side] in f)) return;
    const party = norm(_aiFieldValue(key));
    out[`${side}_party`] = !party || party === norm(_aiFieldValue(src[side]));
  });
  return out;
}

// Thiệp chỉ còn phần có trong `only`; field khách bảo bỏ (có trong only.fields mà
// thiệp không còn) đi vào `cleared` để xoá khỏi form.
function _aiPick(card, only) {
  const keys = only.fields || [];
  const src = card.fields || {};
  const fields = {};
  keys.forEach((k) => {
    if (k in src) fields[k] = src[k];
  });
  return {
    story_quote: only.story_quote ? card.story_quote : "",
    love_story: only.love_story ? card.love_story : [],
    timeline: only.timeline ? card.timeline : [],
    fields,
    cleared: keys.filter((k) => !(k in src)),
  };
}

// Xoá một field của form (khách bảo XuXi bỏ mục đó). Cùng các nhánh control với _aiSetField.
function _aiClearField(name) {
  const form = document.getElementById("wedding-form");
  if (!form) return;
  if (name === "vu_quy_enabled") return _aiSetField(name, false);
  if (name === "share_message_template") return _aiSetShare("");
  if (name === "groom_bank_name" || name === "bride_bank_name") {
    const prefix = name === "groom_bank_name" ? "groom" : "bride";
    const input = document.getElementById(`${prefix}-bank-input`);
    const hidden = document.getElementById(`${prefix}-bank-value`);
    if (input) input.value = "";
    if (hidden) {
      hidden.value = "";
      hidden.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return;
  }
  if (window.flatpickrInstances && window.flatpickrInstances[name]) {
    try {
      window.flatpickrInstances[name].clear();
    } catch (e) {}
  }
  let el = form.querySelector(`[name="${name}"]`);
  if (!el) return;
  if (el.tagName.startsWith("X-"))
    el = el.querySelector("input, textarea, select") || el;
  el.value = "";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// Đổ 1 giá trị vào field của form (tái dùng cách xử lý như fillForm):
// x-input bọc ngoài, bank name (input+hidden riêng), date dùng flatpickr (kèm âm lịch).
function _aiSetField(name, value) {
  if (value === undefined || value === null || value === "") return;
  if (name === "share_message_template") return _aiSetShare(value);
  const form = document.getElementById("wedding-form");
  if (!form) return;

  // Ngân hàng: AI trả về MÃ ngân hàng → map sang chuỗi đầy đủ trong BANK_LIST
  // để bind đúng vào control Tên ngân hàng (input hiển thị + hidden value riêng).
  if (name === "groom_bank_name" || name === "bride_bank_name") {
    const prefix = name === "groom_bank_name" ? "groom" : "bride";
    const input = document.getElementById(`${prefix}-bank-input`);
    const hidden = document.getElementById(`${prefix}-bank-value`);
    const resolved = _resolveBankName(value);
    if (input) input.value = resolved;
    if (hidden) {
      hidden.value = resolved;
      hidden.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return;
  }

  // vu_quy_enabled: hidden boolean
  if (name === "vu_quy_enabled") {
    const hidden = document.getElementById("vu_quy_enabled");
    if (hidden) {
      hidden.value = value ? "true" : "false";
      hidden.dispatchEvent(new Event("input", { bubbles: true }));
      if (typeof initCeremonySection === "function")
        initCeremonySection({ vu_quy_enabled: !!value });
    }
    return;
  }

  // Date field dùng Flatpickr → set qua instance để đồng bộ + cập nhật âm lịch
  if (window.flatpickrInstances && window.flatpickrInstances[name]) {
    try {
      window.flatpickrInstances[name].setDate(value, true);
    } catch (e) {}
    let el = form.querySelector(`[name="${name}"]`);
    if (el && el.tagName.startsWith("X-"))
      el = el.querySelector("input, textarea, select") || el;
    el?.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }

  // Field thường (kể cả <x-input>/<x-time>)
  let el = form.querySelector(`[name="${name}"]`);
  if (!el) return;
  if (el.tagName.startsWith("X-"))
    el = el.querySelector("input, textarea, select") || el;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// Câu mẫu chia sẻ nằm NGOÀI <form> (tab Cấu hình) — ghi như insertShareTemplate nhưng nút
// về "Chèn mẫu" vì câu này không bốc từ danh sách mẫu.
function _aiSetShare(value) {
  const el = document.getElementById("share-message-template");
  if (!el) return;
  el.value = value;
  _syncShareTplBtn(false);
  el.closest("x-input, x-textarea")?.syncClearBtn?.();
  cxShareRender();
  _scheduleAutoSave("config");
}

// Bật hiển thị một section (set toggle = true nếu đang tắt)
function _aiEnableSection(section) {
  const field = SECTION_VIS_FIELDS[section];
  if (!field) return;
  const hidden = document.getElementById(field);
  if (!hidden) return;
  if (hidden.value !== "true") {
    hidden.value = "true";
    hidden.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (typeof _updateVisUI === "function") _updateVisUI(section, true);
}

// ── Ngân hàng: mã/tên viết tắt AI trả về → chuỗi đầy đủ trong BANK_LIST ───────
// AI được yêu cầu trả mã (VD "VCB", "MB", "TCB"); ở đây map về đúng tên control.
const _BANK_CODE_MAP = {
  vcb: "Vietcombank",
  ctg: "VietinBank",
  icb: "VietinBank",
  vietin: "VietinBank",
  bidv: "BIDV",
  vba: "Agribank",
  agri: "Agribank",
  agribank: "Agribank",
  mb: "MB Bank",
  mbbank: "MB Bank",
  tcb: "Techcombank",
  techcom: "Techcombank",
  acb: "ACB",
  vpb: "VPBank",
  vpbank: "VPBank",
  tpb: "TPBank",
  tpbank: "TPBank",
  stb: "Sacombank",
  sacom: "Sacombank",
  hdb: "HDBank",
  hdbank: "HDBank",
  vib: "VIB",
  shb: "SHB",
  eib: "Eximbank",
  exim: "Eximbank",
  msb: "MSB",
  ocb: "OCB",
  ssb: "SeABank",
  seab: "SeABank",
  seabank: "SeABank",
  bvb: "VietCapital Bank",
  vccb: "VietCapital Bank",
  banviet: "VietCapital Bank",
  scb: "SCB",
  vbb: "VietBank",
  vietbank: "VietBank",
  lpb: "LienVietPostBank",
  lienviet: "LienVietPostBank",
  pvcb: "PVcomBank",
  pvcombank: "PVcomBank",
  bab: "BacABank",
  bacabank: "BacABank",
  vab: "VietABank",
  vieta: "VietABank",
  ncb: "NCB",
  nvb: "NCB",
  sgb: "SaigonBank",
  sgicb: "SaigonBank",
  abb: "ABBank",
  abbank: "ABBank",
  nab: "Nam A Bank",
  namabank: "Nam A Bank",
  nama: "Nam A Bank",
  pgb: "PGBank",
  pgbank: "PGBank",
  bvbank: "BaoViet Bank",
  baoviet: "BaoViet Bank",
  gpb: "GPBank",
  gpbank: "GPBank",
  oceanbank: "OceanBank",
  ojb: "OceanBank",
  cbb: "CBBank",
  cbbank: "CBBank",
  klb: "KienLongBank",
  kienlong: "KienLongBank",
  dab: "DongA Bank",
  dongabank: "DongA Bank",
  donga: "DongA Bank",
  uob: "UOB",
  scvn: "Standard Chartered",
  standard: "Standard Chartered",
  hsbc: "HSBC",
  shbvn: "Shinhan Bank",
  shinhan: "Shinhan Bank",
  woori: "Woori Bank",
  hlb: "Hong Leong Bank",
  hongleong: "Hong Leong Bank",
  cimb: "CIMB",
  pbvn: "Public Bank",
  publicbank: "Public Bank",
};

function _normBank(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // bỏ dấu
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
}

function _resolveBankName(codeOrName) {
  const raw = String(codeOrName || "").trim();
  if (!raw) return raw;
  const list = typeof BANK_LIST !== "undefined" ? BANK_LIST : [];
  if (!list.length) return raw;

  const key = _normBank(raw);
  const short = _BANK_CODE_MAP[key];
  const target = short ? _normBank(short) : key;

  // 1) khớp CHÍNH XÁC phần short name (trước " - ") của mỗi entry
  for (const entry of list) {
    if (_normBank(entry.split(" - ")[0]) === target) return entry;
  }
  // 2) khớp lỏng theo short name (chỉ khi target đủ dài, tránh nhầm)
  if (target.length >= 3) {
    for (const entry of list) {
      const sn = _normBank(entry.split(" - ")[0]);
      if (sn.includes(target) || target.includes(sn)) return entry;
    }
    // 3) khớp trong toàn bộ chuỗi đầy đủ
    for (const entry of list) {
      if (_normBank(entry).includes(target)) return entry;
    }
  }
  return raw; // không tìm được → giữ nguyên (control vẫn cho nhập tự do)
}

window.cxApplyAiCard = cxApplyAiCard;

// Ảnh chụp thiệp đang mở cho khung chat XuXi: form là nguồn sự thật, nên khách nhờ "sửa giờ lễ"
// là XuXi SỬA thẳng thiệp này (node edit) chứ không thu thập lại từ đầu. null = thiệp chưa có
// thông tin thật (tên / ngày cưới) — dữ liệu mẫu đổ sẵn không tính (DEMO_FILL_FIELDS không có
// mấy ô đó) → XuXi coi là tạo mới. Không gửi ảnh / URL; server lọc lại theo FIELD_SPECS.
window.cxAiFormSnapshot = function () {
  const form = document.getElementById("wedding-form");
  if (!form) return null;
  const fields = {};
  const json = (v) => {
    try {
      const a = JSON.parse(v || "[]");
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  };
  let loveStory = [];
  let timeline = [];
  new FormData(form).forEach((v, k) => {
    if (typeof v !== "string") return;
    if (k === "love_story") return void (loveStory = json(v));
    if (k === "timeline") return void (timeline = json(v));
    if (/_url$|_raw$|embed|^enable_|_lunar$/.test(k)) return;
    if (v.trim()) fields[k] = v.trim();
  });
  const share = document.getElementById("share-message-template")?.value?.trim();
  if (share) fields.share_message_template = share;
  if (!fields.groom_name && !fields.bride_name && !fields.ceremony_date) return null;
  return {
    fields,
    current: {
      story_quote: fields.story_quote || "",
      love_story: loveStory.map((it) => ({ date: it.date || "", title: it.title || "", content: it.content || "" })),
      // Lịch trình nhiều ngày (v2) → dạng phẳng model đọc được (server chỉ nhận time/title/type).
      timeline: timeline.map((it) => ({ time: it.time || "", title: it.title || "", type: it.type || "ceremony" })),
    },
  };
};

// ── Thiệp bàn giao từ khung chat ở TRANG CHỦ ────────────────────────────────
// Object vài KB nên đi qua localStorage chứ không qua URL. Bên ghi: js/ai-assistant.js.
// Đọc MỘT LẦN rồi xoá — còn nằm lại thì lần mở thiệp sau bị đổ đè nội dung của
// cuộc chat cũ.
//
// Lấy ra lúc trang sẵn sàng nhưng ĐỔ VÀO thì để _showContent() gọi: loadData()
// chạy sau đó và fillForm() ghi đè cả form, đổ sớm là mất trắng nội dung AI.
const CX_CHAT_CARD_KEY = buildCacheKey("chat_card");

let _cxPendingAiCard = null;

// Không có thẻ bàn giao (mở nháp từ "Đã chọn" chứ không qua nút "Xem thiệp") thì lấy
// thẻ nằm sẵn trong nháp (`_aiCard`, js/ai-assistant.js ghi lúc thiệp dựng xong).
window.__cxOnReady(() => {
  const card = getCache(CX_CHAT_CARD_KEY) || getLocalDraft()?._aiCard;
  removeCache(CX_CHAT_CARD_KEY);
  if (card && typeof card === "object") _cxPendingAiCard = card;
});

// Đổ thiệp AI đang chờ (nếu có) vào form. Trả về true khi thực sự có đổ —
// 13-data.js dựa vào đó để không coi form là dữ liệu mẫu nữa.
// Nội dung AI KHÔNG tự lên DB: autosave giữ nó trong nháp trên máy (đã đăng nhập thì
// là cache F5 có `_owner`), khách tự bấm "Lưu nháp"/"Xuất bản" mới lên tài khoản.
window.__cxApplyPendingAiCard = function () {
  const card = _cxPendingAiCard;
  _cxPendingAiCard = null;
  if (!card) return false;
  cxApplyAiCard(card);
  return true;
};

// ── Ô chọn trong khung chat XuXi (js/ai-chat-media.js) ─────────────────────
// Đổ THẲNG vào thiệp đang mở, mỗi thao tác đi đúng đường của control tương ứng trên
// form (bảng lấy nét, cắt QR, selectYouTubeSong, ô bản đồ, _applyThemeChange) nên kết
// quả y như khách tự làm ở form. Ảnh vẫn chỉ lên Storage lúc Lưu, như mọi ảnh khác.

const _CX_MAP_SIDES = ["ceremony", "vu_quy", "groom_party", "bride_party"];
const _CX_IMAGE_FIELDS = [
  "cover_image_url",
  "groom_image_url",
  "bride_image_url",
  "groom_qr_url",
  "bride_qr_url",
];

// Giá trị hiện tại của một ô form; [name=X] khớp <x-input> bọc ngoài trước.
function _aiFieldValue(name) {
  let el = document.querySelector(`#wedding-form [name="${name}"]`);
  if (el && el.tagName.startsWith("X-"))
    el = el.querySelector("input, textarea, select") || el;
  return String(el?.value || "").trim();
}

// Ghim bản đồ cho một địa điểm — đi CHUNG đường ghi với bảng chọn ở form (cxApplyMap ở
// core/helpers/maps-helper.js), nên chọn từ khung chat hay từ form cho ra cùng một kết quả.
function _cxSetMap(side, embed, name) {
  if (!_CX_MAP_SIDES.includes(side)) return;
  cxApplyMap(side, embed, name);
}

const _cxFileUrls = new WeakMap(); // File chờ upload → objectURL để hiện ảnh nhỏ
function _cxFileUrl(file) {
  if (!_cxFileUrls.has(file)) _cxFileUrls.set(file, URL.createObjectURL(file));
  return _cxFileUrls.get(file);
}

const _cxMediaChanged = () => window.dispatchEvent(new CustomEvent("cx-media-change"));

window.cxAiMediaSink = {
  async state() {
    const img = (f) => {
      const pending = pendingUploads.singleImages[f];
      if (pending) return _cxFileUrl(pending);
      const saved = document.querySelector(`input[name="${f}"]`)?.value;
      return saved ? getImageUrl(saved) : "";
    };
    const gallery = galleryItems().map((k, index) => ({
      url: k instanceof File ? _cxFileUrl(k) : getImageUrl(k),
      index,
    }));
    const vuQuy = _aiFieldValue("vu_quy_enabled") === "true";
    const places = {};
    const maps = {};
    _CX_MAP_SIDES.forEach((s) => {
      const loc = _aiFieldValue(`${s}_location`);
      if (loc && (s !== "vu_quy" || vuQuy)) places[s] = loc;
      const embed = document.getElementById(`${s}_map_embed_url`)?.value;
      if (embed) maps[s] = { embed, name: loc };
    });
    const musicUrl = document.getElementById("music-url-input")?.value || "";
    return {
      theme: WEDDING_THEME
        ? {
            theme: WEDDING_THEME,
            name:
              document.getElementById("header-theme-name")?.textContent.trim() ||
              WEDDING_THEME,
          }
        : null,
      themeLocked: !!IS_THEME_LOCKED,
      images: Object.fromEntries(_CX_IMAGE_FIELDS.map((f) => [f, img(f)])),
      gallery,
      music: musicUrl
        ? {
            url: musicUrl,
            title: document.getElementById("music-selected-name")?.textContent.trim() || "",
          }
        : null,
      maps,
      places,
      // Ô "Trùng địa điểm" của hai tiệc trên form — khung chat hiện đúng trạng thái này.
      same: {
        groom_party: !!document.querySelector('x-check[key="groom-party-same"]')?.checked,
        bride_party: !!document.querySelector('x-check[key="bride-party-same"]')?.checked,
      },
      hasBank: !!(_aiFieldValue("groom_bank_number") || _aiFieldValue("bride_bank_number")),
    };
  },

  // Đi qua đúng hàm của ô chọn ảnh trên form (bảng lấy nét / cắt QR, nén, IndexedDB);
  // xong thì _imagesChanged phát cx-media-change.
  setImage(field, file) {
    return handleImageUpload({ target: { files: [file], value: "" } }, field);
  },

  addGallery(files) {
    return handleGalleryUpload({ target: { files, value: "" } });
  },

  removeGallery(item) {
    removeGalleryItem(item.index);
  },

  // Khung chat chỉ đưa bài thư viện ("lib:…"); nhánh YouTube giữ cho link cũ.
  async setMusic(url, title) {
    if (cxIsLibMusic(url)) await selectLibSong(url, title);
    else await selectYouTubeSong(url, title);
    _scheduleAutoSave("config");
    _cxMediaChanged();
  },

  setMap(side, embed, name) {
    _cxSetMap(side, embed, name);
    _scheduleAutoSave();
    _cxMediaChanged();
  },

  // Bật/tắt "Trùng địa điểm" của tiệc (`groom_party`/`bride_party`) — đi đúng hàm của ô
  // trên form, nó tự chép địa điểm + bản đồ của lễ sang.
  setSame(side, on) {
    togglePartySameLoc(side.replace("_party", ""), null, on);
    _scheduleAutoSave();
    _cxMediaChanged();
  },

  async setTheme(theme, name) {
    await _applyThemeChange(theme, name);
    _cxMediaChanged();
  },
};
