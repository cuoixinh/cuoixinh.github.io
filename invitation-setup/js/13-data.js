// Ánh xạ dữ liệu form ↔ DB: đọc form, đổ dữ liệu vào form, lưu thiệp.
//
// Tách từ index.js (dòng 3302–3888 bản gốc). Thứ tự nạp khai báo ở loader.js.

// ============= DATA FUNCTIONS =============

// Ô văn bản khách hay phải XOÁ HẲN (bố/mẹ đã mất, bỏ địa chỉ): để trống thì lưu gửi ""
// để DB ghi đè — ô trống khác bị bỏ khỏi payload nên DB giữ giá trị cũ. Chỉ khai cột
// text: gửi "" vào cột kiểu khác là lỗi.
const CX_CLEARABLE_TEXT = new Set([
  "groom_father",
  "groom_mother",
  "bride_father",
  "bride_mother",
  "groom_address",
  "bride_address",
]);

function _showContent() {
  document.getElementById("skeleton-loader")?.classList.add("hidden");
  document.getElementById("actual-content")?.classList.remove("hidden");
  _updateHeaderThemeBadge();
  // Thiệp AI dựng ở trang chủ: đổ vào NGAY ĐÂY — sau fillForm (nó vừa ghi đè cả
  // form) và trước switchTab (tab Xem trước dựng iframe từ dữ liệu form).
  const aiApplied = window.__cxApplyPendingAiCard?.() === true;
  const params = new URLSearchParams(window.location.search);
  const savedTab = params.get("tab");
  // Không có ?tab (hoặc ?tab=edit) vẫn phải đánh dấu "Chỉnh sửa" đang mở — panel
  // của nó hiện sẵn từ HTML nên không cần switchTab, chỉ thiếu phần tô nút và
  // việc trả lại lề phải cho dải xem trực tiếp (lúc skeleton đang tắt).
  if (savedTab && savedTab !== "edit") switchTab(savedTab);
  else {
    _syncRail("edit");
    _setActiveTab("edit");
  }
  // Gọi SAU khi dải đã bật lại: _cxLiveFrames() bỏ qua khi còn cờ .cx-rail-off.
  if (typeof cxLiveRefresh === "function") cxLiveRefresh();
  // Reset dirty sau khi fill form xong — tránh false positive từ fillForm()
  setTimeout(() => _setDirty(false), 0);

  // Nội dung AI là dữ liệu THẬT của khách, không phải dữ liệu mẫu: hạ _demoPending
  // để đổi mẫu không nạp đè lại bản mẫu, và bật dirty lại sau nhịp reset ở trên
  // để nó được lưu xuống nháp.
  if (aiApplied) {
    _demoPending = false;
    // Ghi ngay, không chờ nhịp autosave: thẻ AI đã bị xoá khỏi localStorage lúc nạp
    // nên F5 trước khi autosave chạy là mất trắng.
    setTimeout(() => {
      _scheduleAutoSave();
      if (IS_PUBLISHED) return;
      clearTimeout(_autoSaveTimer);
      _doAutoSave();
    }, 0);
  }

  // Nếu được redirect về sau khi đăng nhập để xuất bản → auto trigger
  if (params.get("pendingPublish") === "1") {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("pendingPublish");
    history.replaceState(null, "", cleanUrl.toString());
    setTimeout(() => publishWedding({ checked: true }), 300);
  }
}

// --nav-h = chiều cao thật của thanh dưới. Panel giao diện và phần đệm đáy của
// form dựa vào biến này để không bị navbar che mất phần cuối nội dung.
function _syncNavHeight() {
  const bar = document.getElementById("bottom-nav-bar");
  if (!bar) return;
  document.documentElement.style.setProperty("--nav-h", `${bar.offsetHeight}px`);
}

function _initNavHeightWatcher() {
  const bar = document.getElementById("bottom-nav-bar");
  if (!bar) return;
  _syncNavHeight();
  // Bắt cả lúc chữ trong navbar xuống dòng khi đổi kích thước màn
  if (window.ResizeObserver) {
    new ResizeObserver(_syncNavHeight).observe(bar);
  } else {
    window.addEventListener("resize", _syncNavHeight);
  }
}

// Bộ màu chọn ở bản xem thử mẫu → theme_setting.palette, đúng giá trị bảng chọn ở tab
// Giao diện lưu (cxPaletteValue). Nháp đã có bộ màu thì giữ: đó là bộ khách tự chọn.
function _withDraftPalette(data, id) {
  const pal = id && window.cxPaletteValue?.(id);
  if (!pal) return data;
  let ts = data.theme_setting;
  if (typeof ts === "string") {
    try {
      ts = JSON.parse(ts);
    } catch (e) {
      ts = null;
    }
  }
  ts = ts && typeof ts === "object" ? ts : {};
  if (ts.palette) return data;
  return { ...data, theme_setting: { ...ts, palette: pal } };
}

async function loadData() {
  // Chốt IS_LOGIN trước khi fillForm() — fillForm gọi _syncAdvancedSection(), mà
  // bộ nút Lưu nháp / Xuất bản phụ thuộc cờ này.
  _watchLoginState();

  let localData = getLocalDraft();
  // Nháp đã lên DB mà key còn nằm lại (tab cũ ghi trước khi có dấu) → bỏ, DB thắng.
  if (localData?._localOnly && isDraftUploaded(WEDDING_ID)) {
    clearLocalDraft();
    localData = null;
  }
  // Nháp chỉ nằm trên máy: KHÔNG hỏi DB — hàng DB chỉ ra đời qua các đường đẩy nháp,
  // và đường nào cũng đặt dấu markDraftUploaded (core/cache-util.js).
  if (localData?._localOnly) {
    _isLocalDraft = true;
    if (!localData.theme)
      localData.theme = sessionStorage.getItem("draft_theme") || "basic-gold";
    // Nháp chỉ nằm trên máy thì CHƯA xuất bản được, dù bản lưu mang cờ đó.
    // `_seed` (ô điền sẵn lúc tạo nháp, core/helpers/draft-start.js) đổ SAU dữ liệu
    // mẫu để nháp vẫn tính là trắng; lần autosave đầu ghi đè key nên nó tự mất.
    // `_pal` (bộ màu khách đang thử ở bản xem thử mẫu) cũng vậy: áp sau dữ liệu mẫu.
    const { _seed, _pal, ...draft } = localData;
    const filled = _withDraftPalette(
      await _withDemoFill({ ...draft, is_published: false }),
      _pal,
    );
    fillForm(_seed ? { ...filled, ..._seed } : filled);
    _showContent();
    _cxFormLoaded(await _idbRestoreAll());
    _cxCommitDemoFilled();
    return;
  }

  // Có bản ghi thì lấy thẳng, KHÔNG đụng tới dữ liệu mẫu: thiệp đã vào DB nghĩa
  // là khách đã làm việc trên nó.
  let data;
  try {
    data = await weddingBL.getWeddingById(WEDDING_ID);
  } catch (e) {
    // CHỈ 404 mới là nháp mới. 403/401/lỗi mạng mà mở form trắng thì lần lưu sau
    // (sau khi đăng nhập lại) PATCH đè lên thiệp thật — mất ảnh, đổi cả slug.
    if (e.status !== 404) {
      _showLoadError(e);
      return;
    }
    if (localData) clearLocalDraft();
    _isLocalDraft = true;
    WEDDING_THEME = sessionStorage.getItem("draft_theme") || "basic-gold";
    fillForm(
      await _withDemoFill({ theme: WEDDING_THEME, is_published: false }),
    );
    _showContent();
    _cxFormLoaded(await _idbRestoreAll());
    _cxCommitDemoFilled();
    return;
  }
  // Key nháp không _localOnly của thiệp đã lên DB là bản sao cũ, không ai đọc.
  if (localData) clearLocalDraft();
  await _openDbWedding(data);
}

// Form vừa nạp xong (kể cả ảnh chờ trong IndexedDB): các ô chọn + thẻ thiệp trong khung
// chat XuXi đã vẽ từ lúc form còn trống, phát cx-media-change để chúng đọc lại.
// `restored` = vừa khôi phục ảnh chờ: bản xem thử (tab Xem trước / dải xem trực tiếp)
// dựng ở _showContent() TRƯỚC bước đó nên còn thiếu ảnh — tải lại một lần.
function _cxFormLoaded(restored) {
  window.dispatchEvent(new CustomEvent("cx-media-change"));
  if (!restored) return;
  if (_isPreviewActive) {
    _savePreviewData();
    document.getElementById("preview-iframe").src = _previewIframeSrc();
  } else if (typeof cxLiveRefresh === "function") cxLiveRefresh();
}

async function _openDbWedding(data) {
  _isLocalDraft = false;
  WEDDING_STORAGE_KEY = data.storage_key || "";
  fillForm(data);
  _showContent();
  _cxFormLoaded(await _idbRestoreAll());
  loadGuestList("groom").catch(console.error);
  loadGuestList("bride").catch(console.error);
}

// Không nạp được thiệp đã có trên DB: giữ nguyên skeleton (form không bao giờ hiện
// ra nên không có gì để autosave) và hỏi khách đi đâu tiếp. Lời báo bị từ chối
// KHÔNG được xác nhận thiệp có tồn tại hay thuộc tài khoản khác.
async function _showLoadError(e) {
  const denied = e.status === 401 || e.status === 403;
  if (denied && !IS_LOGIN) {
    const r = await showConfirm(
      "Không mở được thiệp",
      "Nếu đây là thiệp của bạn, hãy đăng nhập để tiếp tục chỉnh sửa.",
      { type: "info", icon: "log-in", confirmText: "Đăng nhập", cancelText: "Quản lý thiệp cưới" },
    );
    if (r && window.AuthUI) AuthUI.openModal({ onAuth: () => location.reload() });
    else if (r === false) window.location.href = "/my-invitations/";
    return;
  }
  const r = await showConfirm(
    denied ? "Không mở được thiệp" : "Không tải được thiệp",
    denied
      ? "Không tìm thấy thiệp này trong tài khoản đang đăng nhập."
      : "Kết nối tới máy chủ bị gián đoạn. Kiểm tra mạng rồi thử lại.",
    {
      type: "warning",
      confirmText: denied ? "Quản lý thiệp cưới" : "Thử lại",
      cancelText: denied ? "Đóng" : "Quản lý thiệp cưới",
    },
  );
  if (denied ? r : r === false) window.location.href = "/my-invitations/";
  else if (!denied && r) location.reload();
}

// Chốt cờ "form đang là dữ liệu mẫu" sau khi mọi thứ đã lắng. Phải hoãn một nhịp:
// fillForm() và _idbRestoreAll() còn kích _setDirty(true) — bật cờ sớm là bị chính
// chúng hạ xuống, rồi đổi mẫu tưởng khách đã sửa nên không nạp lại gì.
function _cxCommitDemoFilled() {
  if (!_demoPending) return;
  _demoPending = false;
  setTimeout(() => {
    _demoFilled = true;
  }, 0);
}

// ============= FILL SẴN TỪ THIỆP DEMO =============
//
// Thiệp còn trắng (chưa có gì trong DB lẫn bản nháp) thì mượn phần KHÔNG mang
// tính cá nhân của thiệp demo cho khách có cái để sửa. Chỉ chạy ở đây, chỉ đổ
// vào FORM — không ghi thêm gì xuống localStorage; khách bấm Lưu thì nó theo
// luồng lưu bình thường như mọi ô khác.
//
// DANH SÁCH TRẮNG chứ không phải danh sách đen: thêm cột vào bảng `weddings` sau
// này sẽ KHÔNG tự lọt sang thiệp khách — muốn chép thêm phải khai ở đây.
// Cố ý bỏ ngoài danh sách (là của cặp đôi demo, không phải của khách): tên +
// cha mẹ, địa chỉ, mọi địa điểm và bản đồ, mọi ngày & giờ lễ/tiệc, lịch trình,
// tài khoản ngân hàng, toàn bộ ảnh. Chuyện tình cũng vậy, TRỪ KHI bộ dữ liệu mẫu
// tự bật cờ `demo_fill_love_story` (xem _fetchDemoFill).
// Ba khoá đầu data.json CHƯA khai nên hiện không lấy được gì; để sẵn đây, hôm nào
// bộ dữ liệu mẫu bên admin có thì tự chảy sang, không phải sửa code. Riêng
// theme_setting thiếu cũng chẳng sao: rỗng nghĩa là "dùng mặc định của mẫu", vốn
// đã đúng bằng dáng bản demo.
const DEMO_FILL_FIELDS = [
  "theme_setting",
  "share_message_template",
  "ceremony_display_order",
  // Câu chữ viết cho mọi đám cưới, không nhắc tên ai
  "story_quote",
  "rsvp_message",
  "footer_text",
  "ceremony_name",
  "music_url",
  // Mẫu bật/tắt mục nào thì thiệp mới ra đúng dáng đó
  "rsvp_enabled",
  "vu_quy_enabled",
  "enable_ceremony",
  "enable_family",
  "enable_party",
  "enable_photos",
  "enable_timeline",
  "enable_love_story",
  "enable_music",
  "enable_gift",
  "enable_footer",
  "enable_wishes",
];

// Khoá KHÔNG tính là "khách đã nhập": định danh + trạng thái do hệ thống đặt.
// Cờ boolean không cần kể tên ở đây — luật bên dưới đã bỏ qua cả họ.
const _BLANK_IGNORE = new Set([
  "id",
  "theme",
  "slug",
  "user_id",
  "created_at",
  "expires_at",
  "payment_status",
]);

function _isBlankWedding(data) {
  if (!data) return true;
  return !Object.keys(data).some((k) => {
    // Khoá `_*` là dấu nội bộ của bản nháp (_savedAt, _owner, _localOnly…) — nháp
    // vừa tạo đã có sẵn, không bỏ qua thì chẳng thiệp mới nào được fill.
    if (_BLANK_IGNORE.has(k) || k.startsWith("_")) return false;
    const v = data[k];
    if (v === null || v === undefined || v === "") return false;
    // Cờ bật/tắt (enable_*, rsvp_enabled, vu_quy_enabled…) đều có mặc định sẵn nên
    // KHÔNG chứng minh được khách đã làm gì — chỉ nội dung mới tính. Phải bắt cả
    // dạng CHUỖI: chúng là <input type="hidden" value="true"> trong #wedding-form,
    // nên _doAutoSave lưu xuống nháp là "true"/"false" chứ không phải boolean —
    // sót chỗ này thì mọi bản nháp đã autosave một lần đều bị coi là có nội dung.
    if (typeof v === "boolean" || v === "true" || v === "false") return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  });
}

// Đọc bộ dữ liệu mẫu của MỘT mẫu thiệp rồi lọc theo danh sách trắng. Trả null khi
// không có gì để lấy. Hỏng ở bất kỳ khâu nào cũng chỉ mất phần fill sẵn — KHÔNG
// được chặn đường vào trang thiết lập, nên bọc try và có hạn giờ.
//
// NGUỒN: assets/data-template/<theme>/data.json — cùng file mà bản xem thử của
// theme đang đọc (public/themes/preview-data.js), do tab "Dữ liệu mẫu" bên admin
// ghi ra. Chữ nghĩa nằm trong khoá `content`; ảnh và love_story nằm ở tầng ngoài
// nên tự khắc không lọt vào đây.
// Cố ý KHÔNG đi qua bảng `templates`/DB: `preview_url` chỉ là
// "/public/themes/<theme>/?preview=true", không trỏ tới bản ghi thiệp nào cả.
async function _fetchDemoFill(theme) {
  if (!theme) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(`../assets/data-template/${theme}/data.json`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const demo = json?.content;
    if (!demo) return null;

    const fill = {};
    for (const k of DEMO_FILL_FIELDS) {
      const v = demo?.[k];
      if (v !== null && v !== undefined && v !== "") fill[k] = v;
    }

    // Chuyện tình: mặc định KHÔNG chép (là chuyện của cặp đôi demo), chỉ chép khi
    // bộ dữ liệu mẫu tự bật cờ `demo_fill_love_story` — công tắc "Chép sẵn Chuyện
    // tình yêu" ở tab Dữ liệu mẫu bên admin. Nằm ở TẦNG NGOÀI data.json (cạnh
    // ảnh) chứ không trong `content`, nên phải đọc riêng. Bỏ ảnh: ảnh mẫu không
    // theo thiệp khách.
    if (demo.demo_fill_love_story === true) {
      let ls = json?.love_story;
      if (typeof ls === "string") {
        try {
          ls = JSON.parse(ls);
        } catch {
          ls = null;
        }
      }
      if (Array.isArray(ls) && ls.length) {
        fill.love_story = ls.map((it) => ({
          date: it.date || "",
          title: it.title || "",
          content: it.content || "",
          image_url: null,
        }));
      }
    }

    return Object.keys(fill).length ? fill : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Lúc NẠP TRANG: thiệp còn trắng thì trộn dữ liệu mẫu vào trước khi fillForm.
async function _withDemoFill(data) {
  if (!_isBlankWedding(data)) return _withDemoTexts(data);
  const fill = await _fetchDemoFill(data.theme);
  if (!fill) return data;
  _demoPending = true;

  // data đứng SAU (theme + các cờ của chính thiệp này luôn thắng dữ liệu mẫu),
  // nhưng phải BỎ các ô rỗng của nó trước: _doAutoSave ghi null cho mọi khoá
  // `*_url`/`*_lunar` còn trống, mà `null` đứng sau sẽ xoá đúng ô vừa mượn được
  // từ mẫu (rõ nhất là music_url). Ô rỗng không mang thông tin gì để mà thắng.
  const kept = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && v !== undefined && v !== "") kept[k] = v;
  }
  return { ...fill, ...kept };
}

// Slogan · lời mời xác nhận · lời cảm ơn: thiệp nào cũng phải có, kể cả nháp KHÔNG
// trắng (nháp XuXi dựng sẵn tên, ngày… nhưng không viết ba câu này). Chỉ điền khoá
// CHƯA TỪNG có — khách xoá trắng thì autosave ghi "" và nó được giữ nguyên.
// Không bật _demoPending: form đã có nội dung của khách, đổi mẫu không được nạp đè.
const DEMO_ALWAYS_FIELDS = ["story_quote", "rsvp_message", "footer_text"];

async function _withDemoTexts(data) {
  const need = DEMO_ALWAYS_FIELDS.filter((k) => data[k] === undefined);
  if (!need.length) return data;
  const fill = await _fetchDemoFill(data.theme);
  if (!fill) return data;
  const out = { ...data };
  need.forEach((k) => {
    if (fill[k]) out[k] = fill[k];
  });
  return out;
}

// Ô chữ do mẫu điền: đổi sang mẫu mới mà mẫu đó không khai trường nào thì phải
// XOÁ, không để câu của mẫu cũ nằm lại. Cố ý KHÔNG có ở đây:
//   theme_setting  thiếu thì giữ giao diện đang có, còn hơn trả về trắng
//   enable_*       thiếu thì _initVisToggles giữ nguyên trạng thái đang hiện
//   music_url      giá trị thật nằm ở #music-url-input (xem _doAutoSave), gán ""
//                  qua fillForm không xoá được nó → đừng hứa hão, giữ bài cũ
const DEMO_TEXT_FIELDS = [
  "story_quote",
  "rsvp_message",
  "footer_text",
  "share_message_template",
  "ceremony_name",
];

// Đổi mẫu khi khách CHƯA sửa gì → nạp lại dữ liệu mẫu của mẫu mới. Cờ _demoFilled
// do _setDirty(true) hạ xuống, nên chỉ chạy khi form vẫn đúng là dữ liệu mẫu.
async function _refillDemoForTheme(theme) {
  showLoading(true, "Đang lấy nội dung mẫu...");
  const fill = await _fetchDemoFill(theme);
  showLoading(false);
  if (!fill) return;

  const patch = { ...fill };
  for (const k of DEMO_TEXT_FIELDS) {
    if (patch[k] === undefined) patch[k] = "";
  }
  // Nháp cũ có thể còn lịch trình chép từ mẫu trước — xoá đi, lịch trình là của khách.
  patch.timeline = [];
  // Mẫu mới không bật cờ chép chuyện tình thì phải XOÁ, đừng để chuyện của mẫu cũ
  // nằm lại.
  if (patch.love_story === undefined) patch.love_story = [];
  // fillForm() kết thúc bằng `IS_PUBLISHED = !!data.is_published` — patch không
  // khai thì cờ bị hạ xuống false. Hôm nay đường này không chạm thiệp đã xuất bản
  // (thiệp đó lấy từ DB nên không bao giờ bật _demoFilled), nhưng để trống là gài
  // mìn cho lần sau ai đó gọi lại hàm này.
  patch.is_published = IS_PUBLISHED;

  _demoPending = true;
  fillForm(patch);
  // Chốt lại cờ để lần đổi mẫu KẾ TIẾP vẫn được nạp — fillForm() vừa hạ nó xuống
  // qua _setDirty(true). Giữ _isDirty = true vì đổi mẫu THẬT SỰ là chưa lưu.
  _cxCommitDemoFilled();
}

// Đang nạp form: ô ẩn lịch trình / chuyện tình yêu đổi mà KHÔNG phải khách sửa
// (js/14-timeline-story.js đọc cờ này trong _listChanged).
let _cxListFilling = false;

function fillForm(data) {
  const form = document.getElementById("wedding-form");
  if (!form) return;

  // Đang NẠP: lịch trình / chuyện tình yêu đổ vào ô ẩn không được tính là khách sửa
  // (xem _listChanged ở js/14-timeline-story.js).
  _cxListFilling = true;
  try {
    _fillForm(data);
  } finally {
    _cxListFilling = false;
  }
}

function _fillForm(data) {
  const form = document.getElementById("wedding-form");

  console.log("Filling form with data:", data);
  console.log(
    "Available Flatpickr instances:",
    window.flatpickrInstances ? Object.keys(window.flatpickrInstances) : "none",
  );

  // Tuỳ chỉnh giao diện (font/màu chữ)
  if (data.theme_setting != null) {
    let ts = data.theme_setting;
    if (typeof ts === "string") {
      try {
        ts = JSON.parse(ts);
      } catch (e) {
        ts = {};
      }
    }
    if (ts && typeof ts === "object") _themeSetting = ts;
    // Khoá của tính năng Trang trí đã gỡ — bỏ đi để lần lưu sau dữ liệu tự sạch.
    delete _themeSetting.decorations;
    _refreshCatalogPalette();
  }

  // Mẫu thiệp phải gán NGOÀI nhánh `data.slug`: nháp vừa tạo từ nút "Tạo ngay"
  // chưa có slug, để trong đó thì WEDDING_THEME kẹt ở mặc định "basic-gold" —
  // bản xem trước, popup đổi mẫu, lúc lưu và trang thanh toán đều đi theo mẫu sai
  // trong khi tên mẫu ở header (đọc sessionStorage) vẫn đúng nên rất khó nhận ra.
  if (data.theme) WEDDING_THEME = data.theme;

  // Mẫu có thể bỏ bớt bước (CX_THEME.skipSteps) → đọc lại bản khai theo mẫu vừa
  // biết, thanh bước tự vẽ lại khi có kết quả.
  window.cxThemeDeclLoad?.(WEDDING_THEME);

  // Save slug for generating links
  if (data.slug) {
    WEDDING_SLUG = data.slug;
    // Điền slug vào input
    const slugInput = document.getElementById("slug-input");
    if (slugInput) slugInput.value = data.slug;
    // Update links
    const groomLink = document.getElementById("link-groom");
    const brideLink = document.getElementById("link-bride");
    if (groomLink) groomLink.value = `${DOMAIN}/${data.slug}?isGroom=true`;
    if (brideLink) brideLink.value = `${DOMAIN}/${data.slug}`;
  }

  // Câu mẫu chia sẻ (nằm ngoài <form> nên fill riêng) — trống thì điền câu mặc định.
  if (data.share_message_template !== undefined) {
    const tplEl = document.getElementById("share-message-template");
    if (tplEl)
      tplEl.value = data.share_message_template || window.SHARE_MESSAGE_DEFAULT || "";
    window.cxShareRender?.();
  }

  // Process image_focal_points FIRST so pendingFocalPoints is ready before any renderSingleImageUpload call
  if (data.image_focal_points) {
    let points = data.image_focal_points;
    if (typeof points === "string") {
      try {
        points = JSON.parse(points);
      } catch (e) {
        points = {};
      }
    }
    if (points && typeof points === "object") {
      FOCAL_POINT_FIELDS.forEach((field) => {
        if (points[field] && typeof points[field].x === "number") {
          pendingFocalPoints[field] = {
            x: points[field].x,
            y: points[field].y,
          };
        }
      });
      const galleryFp = points.gallery_images;
      const entries =
        galleryFp && typeof galleryFp === "object" && !Array.isArray(galleryFp)
          ? Object.entries(galleryFp).filter(
              ([, p]) =>
                p && typeof p.x === "number" && typeof p.y === "number",
            )
          : [];
      // Album trong form là URL đầy đủ (processWeddingData), còn DB có thể khoá theo
      // đường dẫn kho → đổi khoá về đúng dạng đó, lệch là lần lưu sau ghi đè về 50/50.
      pendingFocalPoints.gallery_images = new Map(
        entries.map(([k, p]) => [getImageUrl(k), p]),
      );
    }
  }

  Object.keys(data).forEach((key) => {
    let el = form.querySelector(`[name="${key}"]`);
    // Các control tuỳ biến (<x-input>/<x-date>/<x-time>) giữ attribute name và đứng trước
    // <input> con → phải nhắm vào control thật bên trong.
    if (el && el.tagName.startsWith("X-"))
      el = el.querySelector("input, textarea, select") || el;

    if (key === "gallery_images") {
      const textarea = form.querySelector('[name="gallery_images_raw"]');
      if (textarea) {
        console.log("Gallery images from DB:", data[key]);
        // Store filenames in textarea
        const images = Array.isArray(data[key]) ? data[key] : [];
        textarea.value = images.join("\n");
        console.log("Textarea value:", textarea.value);
        renderGalleryGrid();
      }
      return; // Skip the rest for gallery_images
    }

    // Skip if data is null
    if (data[key] == null) return;

    // Special handling for bank fields
    if (key === "groom_bank_name") {
      const input = document.getElementById("groom-bank-input");
      const hidden = document.getElementById("groom-bank-value");
      if (input) input.value = data[key];
      if (hidden) hidden.value = data[key];
      return;
    }

    if (key === "bride_bank_name") {
      const input = document.getElementById("bride-bank-input");
      const hidden = document.getElementById("bride-bank-value");
      if (input) input.value = data[key];
      if (hidden) hidden.value = data[key];
      return;
    }

    // Cột công tắc hiển thị mục (enable_* / rsvp_enabled) → _initVisToggles(data) lo.
    // Dò bằng SECTION_VIS_COLUMNS chứ KHÔNG phải `key in SECTION_VIS_FIELDS`: khoá của
    // map đó là tên mục, trong đó có "timeline" và "love_story" trùng tên hai cột jsonb
    // thật — dò theo khoá là hai danh sách đó bị bỏ ngay tại đây, hai nhánh xử lý bên
    // dưới thành mã chết và thiệp có lịch trình trên server vẫn mở ra form trống.
    if (SECTION_VIS_COLUMNS.has(key)) return;

    // Special handling for timeline (JSON string)
    if (key === "timeline") {
      let items = [];
      try {
        items =
          typeof data[key] === "string"
            ? JSON.parse(data[key])
            : Array.isArray(data[key])
              ? data[key]
              : [];
      } catch (e) {
        items = [];
      }
      _tlLoad(items, data);
      return;
    }

    // Special handling for love_story (JSONB)
    if (key === "love_story") {
      const raw = data[key];
      if (raw === null || raw === undefined) return;
      let items = [];
      try {
        items =
          typeof raw === "string"
            ? JSON.parse(raw)
            : Array.isArray(raw)
              ? raw
              : [];
      } catch (e) {
        items = [];
      }
      _loveStoryItems = items;
      _loveStoryKeyExists = true;
      _syncLoveStoryHidden();
      renderLoveStoryList();
      return;
    }

    // image_focal_points already processed before this loop
    if (key === "image_focal_points") return;

    // theme_setting đã xử lý trước vòng lặp
    if (key === "theme_setting") return;

    // Special handling for YouTube music URL
    if (key === "music_url") {
      _currentMusicUrl = data[key] || "";
      if (data[key]) renderExistingYouTubeMusic(data[key]);
      return;
    }

    // Check if this is a date field with Flatpickr
    if (window.flatpickrInstances && window.flatpickrInstances[key]) {
      console.log(`Setting date for ${key} using Flatpickr:`, data[key]);
      // Set value using Flatpickr instance
      window.flatpickrInstances[key].setDate(data[key], true);

      // Manually trigger lunar date update for date fields
      if (
        key === "ceremony_date" ||
        key === "vu_quy_date" ||
        key === "groom_party_date" ||
        key === "bride_party_date"
      ) {
        const event = new Event("change", { bubbles: true });
        el.dispatchEvent(event);
      }
    } else if (el) {
      // Store value in input for non-date fields
      el.value = data[key];
      // Gán .value bằng code không phát "input" → tự đồng bộ nút "x" xoá của
      // <x-input>/<x-textarea> để nó hiện đúng khi ô có nội dung sau khi nạp DB.
      el.closest("x-input, x-textarea")?.syncClearBtn?.();
    }

    // For image URL fields, render the UI
    if (
      key === "cover_image_url" ||
      key === "groom_image_url" ||
      key === "bride_image_url" ||
      key === "groom_qr_url" ||
      key === "bride_qr_url"
    ) {
      if (data[key]) {
        renderSingleImageUpload(key);
      }
    } else if (key.includes("_url") && data[key]) {
      showImagePreview(key, data[key]);
    }
  });

  _initVisToggles(data);
  if (typeof initMapDisplays === "function") initMapDisplays(data);
  initCeremonySection(data);
  initGiftOwnSide(data);
  initMapBothSides(data);
  initWishCustomName(data);

  IS_PUBLISHED = !!data.is_published;
  IS_TRIAL_LOCKED = !!data.trial_locked;
  IS_PLAN_LOCKED = !!data.plan_locked;
  IS_THEME_LOCKED = !!data.theme_locked;
  OPEN_SIDE = data.open_side || data.free_side || null;
  _syncSlugSides();
  VIEW_COUNT = data.view_count ?? null;
  VIEW_LIMIT = data.view_limit ?? null;
  _warnFreeViews();
  window._syncThemeLock?.();
  _syncAdvancedSection();

  if (typeof lucide !== "undefined") lucide.createIcons();

  // Sync clear-button state on all x-input components after programmatic fill
  document.querySelectorAll("x-input").forEach((el) => el.syncClearBtn?.());
}

// Thiệp chưa thanh toán sắp hết / đã hết lượt xem: nhắc một lần mỗi phiên mở thiệp
// (popup xuất bản nhắc lại ở _freeViewsHtml).
function _warnFreeViews() {
  const level = weddingBL.viewsLevel(VIEW_COUNT, VIEW_LIMIT);
  if (level !== "warn" && level !== "out") return;
  showToast(
    level === "out"
      ? `Thiệp đã hết ${VIEW_LIMIT} lượt xem miễn phí — khách mời đang thấy màn tạm khoá. Thanh toán để mở lại.`
      : `Thiệp đã dùng ${VIEW_COUNT}/${VIEW_LIMIT} lượt xem miễn phí. Thanh toán để không bị khoá.`,
    "warning",
  );
}

// Ngày sự kiện KHÔNG bị chặn theo hôm nay — cho nhập/lưu cả ngày trong quá khứ.

// Mỗi lúc chỉ MỘT lượt lưu chạy: hai lượt song song cùng thấy _isLocalDraft và
// cùng POST. Lượt trùng hệt lượt đang chờ (bấm đúp, Enter) dùng chung kết quả;
// lượt khác loại (đang lưu nháp thì bấm Xuất bản) xếp hàng chạy sau.
let _saveChain = Promise.resolve();
let _saveLast = null;

function saveAll(overrides = {}, label = "Đang lưu...") {
  const key = JSON.stringify(overrides);
  if (_saveLast && _saveLast.key === key) return _saveLast.promise;
  const entry = { key, promise: null };
  entry.promise = _saveChain
    .then(() => _saveWithImageRetry(overrides, label))
    .finally(() => {
      if (_saveLast === entry) _saveLast = null;
    });
  _saveChain = entry.promise.catch(() => {});
  _saveLast = entry;
  return entry.promise;
}

// Ảnh lỗi của lượt lưu vừa xong ([{name, lost}]) — _saveAllOnce ghi, _saveWithImageRetry đọc.
let _imageFail = null;

// Lưu xong mà còn ảnh lỗi thì HỎI bằng hộp thoại (toast trôi mất, khách rời trang không biết
// thiệp thiếu ảnh). "Tải lại" chạy lại cả lượt lưu ngay trong cùng mắt xích _saveChain — gọi
// saveAll() từ đây là tự chờ chính mình. Nơi gọi (Xuất bản) chỉ nhận kết quả sau khi hộp
// thoại đóng, nên popup chúc mừng không đè lên nó.
async function _saveWithImageRetry(overrides, label) {
  let ok = await _saveAllOnce(overrides, label);
  while (ok && _imageFail) {
    const failed = _imageFail;
    _imageFail = null;
    if (!(await _askImageRetry(failed))) break;
    ok = await _saveAllOnce(overrides, label);
  }
  return ok;
}

// true = khách chọn tải lại. Ảnh hỏng hẳn (`lost`) không thử lại được — chỉ nhắc chọn lại.
async function _askImageRetry(failed) {
  const list = (items) => {
    const shown = items.slice(0, 6).map((f) => `• ${f.name}`);
    if (items.length > 6) shown.push(`• … và ${items.length - 6} ảnh khác`);
    return shown.join("\n");
  };
  const retry = failed.filter((f) => !f.lost);
  const lost = failed.filter((f) => f.lost);
  const lostText = lost.length
    ? `Ảnh không còn đọc được, bạn chọn lại giúp mình:\n${list(lost)}`
    : "";
  if (!retry.length) {
    await showAlert("Có ảnh cần chọn lại", `Thiệp đã lưu. ${lostText}`, "warning");
    return false;
  }
  const msg =
    `Thiệp đã lưu nhưng còn thiếu các ảnh này (mạng chập chờn hoặc máy chủ bận):\n${list(retry)}` +
    (lostText ? `\n\n${lostText}` : "");
  return showConfirm(`${retry.length} ảnh chưa tải lên được`, msg, {
    confirmText: "Tải lại",
    cancelText: "Để sau",
  });
}

// Ghi hàng DB đầu tiên cho nháp đang nằm trên máy. Slug theo tên cô dâu chú rể
// (cùng luật lúc xuất bản); chưa đủ hai tên, hoặc slug theo tên đã có người dùng, thì
// dùng slug tạm `wedding-<id>` — xuất bản sẽ hỏi khi có tên. Slug khách TỰ GÕ mà trùng
// thì ném SLUG_TAKEN chứ không để server lặng lẽ gắn hậu tố. Lỗi phải NÉM RA: trần số
// thiệp mỗi tài khoản chặn tại đây. POST lại lần sau vô hại — wedding-admin trả 200 khi
// id đã có và cùng chủ, KÈM slug đang có của hàng đó. Luôn lấy slug server trả: hàng đã
// có (tab cũ vẫn tưởng thiệp là nháp local) thì tự đặt lại là đổi link thiệp đã gửi khách.
function _slugTakenError(slug) {
  return Object.assign(new Error("Đường dẫn đã có người dùng"), { code: "SLUG_TAKEN", slug });
}

async function _createDraftRow() {
  const temp = `wedding-${WEDDING_ID.slice(0, 8)}`;
  let generatedSlug = WEDDING_SLUG;
  if (generatedSlug && !generatedSlug.startsWith("wedding-")) {
    if (!(await _isSlugAvailable(generatedSlug))) throw _slugTakenError(generatedSlug);
  } else if (!generatedSlug) {
    const { slug, taken } = await _resolvePublishSlugInfo();
    generatedSlug = (!taken && slug) || temp;
  }
  const created = await window.weddingDAL.createDraftWedding({
    manage_id: WEDDING_ID,
    theme: WEDDING_THEME,
    slug: generatedSlug,
  });
  WEDDING_STORAGE_KEY = created?.storage_key || "";
  // Server gắn hậu tố (có người vừa lấy slug giữa lúc kiểm và lúc tạo) → báo khách.
  if (created?.slug && created.slug !== generatedSlug && !generatedSlug.startsWith("wedding-"))
    showToast(`"/${generatedSlug}" vừa có người dùng, thiệp tạm lấy "/${created.slug}" — đổi ở mục Đường dẫn thiệp.`, "warning");
  WEDDING_SLUG = created?.slug || generatedSlug;
  const slugInput = document.getElementById("slug-input");
  if (slugInput) slugInput.value = WEDDING_SLUG;
}

async function _saveAllOnce(overrides, label) {
  const form = document.getElementById("wedding-form");
  if (!validateForm(form)) {
    showLoading(false);
    return false;
  }

  // Đọc lại phiên ngay trước khi ghi: quyết định "chỉ lưu localStorage" hay "tạo
  // record trong DB" ở dưới dựa vào cờ này, để lệch là lưu sai chỗ. Hỏi supabase
  // (await) chứ không đọc storage — token hết hạn thì storage vẫn còn nguyên.
  // Chụp lại kết quả: IS_LOGIN là cờ toàn cục, onChange có thể lật nó giữa lúc
  // upload ảnh — quyết định "ghi DB hay chỉ local" phải theo đúng một lần hỏi.
  const loggedIn = await _refreshLoginState();
  _imageFail = null;

  try {
    // Xuất bản mà phiên đã mất và thiệp chưa có trên DB thì không có gì để xuất
    // bản — ném AUTH_REQUIRED (nhánh catch mời đăng nhập) thay vì lặng lẽ lưu local
    // rồi báo thành công.
    if (overrides.is_published && _isLocalDraft && !loggedIn) {
      throw Object.assign(new Error("Vui lòng đăng nhập để xuất bản"), {
        code: "AUTH_REQUIRED",
      });
    }

    // Step 0: nháp chưa lên DB mà đã đăng nhập → tạo hàng TRƯỚC khi upload: ảnh nằm
    // trong thư mục w/<storage_key>/ của thiệp, mã đó do server sinh lúc tạo hàng.
    if (_isLocalDraft && loggedIn) await _createDraftRow();

    // Step 1: Upload pending images
    const hadLoveStoryImages = Object.keys(_loveStoryPendingImages).length > 0;
    showLoading(true, "Đang tải ảnh lên...");
    const { uploadedFilenames, errors, failed, skipped: uploadSkipped, keep } =
      await uploadAllPendingImages();
    showLoading(true, label);

    // Ảnh lỗi báo bằng hộp thoại SAU khi lưu xong (_saveWithImageRetry), không phải toast.
    const kept = keep.singles.length + keep.gallery.length + Object.keys(_loveStoryPendingImages).length;
    if (errors.length > 0) console.error("Upload errors:", errors);

    // Step 2: Prepare form data
    const form = document.getElementById("wedding-form");
    const formData = new FormData(form);
    const payload = {
      id: WEDDING_ID,
      slug: WEDDING_SLUG,
      // theme không phải field của <form> nên phải gửi tay: thiếu nó thì đổi mẫu
      // xong lưu, DB vẫn giữ mẫu cũ → thiệp thật (và QR xem trên điện thoại)
      // hiện sai mẫu so với màn đang chỉnh.
      theme: WEDDING_THEME,
      theme_setting: _themeSetting,
    };

    // Step 2.5: Get YouTube music URL — URL thật lấy từ thẻ ẩn (#music-url-input);
    // input hiển thị chỉ chứa TÊN bài nên không dùng để lưu.
    const musicUrl = document
      .getElementById("music-url-input")
      ?.value?.trim();

    if (musicUrl) {
      // YouTube hoặc bài thư viện ("lib:…", cxIsLibMusic).
      const videoId = extractYouTubeVideoId(musicUrl);
      if (videoId || cxIsLibMusic(musicUrl)) {
        payload.music_url = musicUrl;
      } else {
        console.warn("Invalid YouTube URL:", musicUrl);
      }
    } else {
      // If empty, explicitly set to null to clear music
      payload.music_url = null;
    }

    // Câu mẫu chia sẻ (ngoài <form> nên thu thập riêng)
    payload.share_message_template =
      document.getElementById("share-message-template")?.value?.trim() || null;

    // Add deleted images list
    const allDeletedImages = [
      ...deletedImages.singleImages,
      ...deletedImages.galleryImages,
    ];
    console.log("Deleted images to send:", allDeletedImages);
    if (allDeletedImages.length > 0) {
      payload.deleted_images = allDeletedImages;
      console.log("Added deleted_images to payload:", payload.deleted_images);
    }

    formData.forEach((value, key) => {
      if (key === "gallery_images_raw" || key === "slug") return;
      if (typeof value !== "string") return; // skip File objects
      if (value.trim()) {
        payload[key] = value.trim();
      } else if (
        key.includes("_url") ||
        key.includes("_lunar") ||
        key.endsWith("_date")
      ) {
        // Ô ngày xoá trắng phải ghi null — bỏ qua là DB giữ ngày cũ (vu quy rỗng
        // nghĩa là "cùng ngày lễ thành hôn").
        payload[key] = null;
      } else if (CX_CLEARABLE_TEXT.has(key)) {
        payload[key] = "";
      }
    });

    // Step 3: Add uploaded filenames to payload
    for (const [fieldName, filename] of Object.entries(uploadedFilenames)) {
      if (fieldName !== "gallery_images") payload[fieldName] = filename;
    }

    // Album theo thứ tự kéo thả (galleryItems): ảnh mới đổi sang tên file vừa
    // upload, ảnh chưa upload được (chưa đăng nhập) thì bỏ ra.
    const newGalleryFilenames = uploadedFilenames.gallery_images || [];
    payload.gallery_images = galleryItems()
      .map((k) =>
        k instanceof File
          ? newGalleryFilenames[pendingUploads.galleryImages.indexOf(k)]
          : k,
      )
      .filter(Boolean);

    // Step 3.4: Ô ảnh chỉ được mang TÊN FILE trong Storage (hoặc URL trên host của
    // hệ thống) — gỡ `blob:`/`data:` trước khi dựng focal point lẫn khi lưu.
    _dropLocalOnlyImageRefs(payload);

    // Step 3.5: Build điểm lấy nét (focal points) cho payload
    // gallery_images lưu dạng map { filename: {x,y} } — tra theo tên file (key ổn định),
    // không phụ thuộc thứ tự/ index nên thêm/xoá/sắp xếp lại ảnh không làm lệch dữ liệu
    const galleryFocalMap = {};
    pendingUploads.galleryImages.forEach((file, i) => {
      const fn = newGalleryFilenames[i];
      if (fn) galleryFocalMap[fn] = getGalleryFocalPoint(file);
    });
    (payload.gallery_images || []).forEach((fn) => {
      if (!(fn in galleryFocalMap))
        galleryFocalMap[fn] = getGalleryFocalPoint(fn);
    });

    payload.image_focal_points = {
      cover_image_url: pendingFocalPoints.cover_image_url,
      groom_image_url: pendingFocalPoints.groom_image_url,
      bride_image_url: pendingFocalPoints.bride_image_url,
      groom_qr_url: pendingFocalPoints.groom_qr_url,
      bride_qr_url: pendingFocalPoints.bride_qr_url,
      gallery_images: galleryFocalMap,
    };

    // Apply overrides (e.g. is_published: true from publishWedding)
    Object.assign(payload, overrides);

    // Step 4: nháp CHƯA lên DB thì lưu vào localStorage trước (không kèm cờ xuất
    // bản — ghi DB hỏng thì nháp mở lại vẫn phải là nháp). Thiệp đã lên DB thì
    // không giữ bản sao local: không ai đọc nó, chỉ để lại rác cho "thiệp đang
    // viết dở" và cho màn thanh toán đẩy đè lên bản mới hơn.
    if (_isLocalDraft) {
      const { is_published: _pub, deleted_images: _del, ...draft } = payload;
      saveLocalDraft(draft);
    }

    // Step 4b: Lưu DB nếu record đã tồn tại, hoặc user đã đăng nhập
    if (!_isLocalDraft) {
      // Record đã có trong DB → PATCH bình thường
      await weddingBL.updateWedding(payload);
      clearLocalDraft();
    } else if (loggedIn) {
      // Hàng đã tạo ở Step 0. Cờ + nháp local chỉ hạ SAU khi PATCH xong: hạ sớm mà
      // PATCH hỏng thì autosave ghi `_localOnly:false`, F5 nạp từ DB một hàng rỗng.
      await weddingBL.updateWedding(payload);
      _isLocalDraft = false;
      _updateSlugPreview(); // hiện lại nút "Lưu" + link theo slug vừa chốt
      markDraftUploaded(WEDDING_ID);
      clearLocalDraft();
    }
    // else: chỉ localStorage, chưa đăng nhập → không lưu DB


    // Step 5: Update hidden inputs with uploaded filenames
    for (const [fieldName, filename] of Object.entries(uploadedFilenames)) {
      if (fieldName !== "gallery_images") {
        const hiddenInput = document.querySelector(
          `input[name="${fieldName}"]`,
        );
        if (hiddenInput) {
          hiddenInput.value = filename;
        }
      }
    }

    // Textarea nhận cả album đã lưu, đúng thứ tự vừa ghi
    if (uploadedFilenames.gallery_images) {
      const textarea = document.querySelector(
        'textarea[name="gallery_images_raw"]',
      );
      if (textarea) textarea.value = payload.gallery_images.join("\n");
      _galleryOrder = [...payload.gallery_images];
    }

    // Ảnh album vừa lên Storage: điểm lấy nét đang gắn theo File → chuyển sang tên
    // file, không thì lần lưu sau tra theo tên ra 50/50 và ghi đè mất bản vừa lưu.
    pendingUploads.galleryImages.forEach((file, i) => {
      const fn = newGalleryFilenames[i];
      const fp = pendingFocalPoints.gallery_images;
      if (!fn || !fp.has(file)) return;
      fp.set(fn, fp.get(file));
      fp.delete(file);
    });

    // Step 6: Clear pending uploads and deleted images
    // CHỈ dọn khi ảnh THỰC SỰ đã lên Storage. Chưa đăng nhập thì
    // uploadAllPendingImages() trả `skipped` và không đẩy gì cả — dọn lúc đó là
    // xoá ảnh khỏi cả RAM lẫn IndexedDB dù nó chưa ở đâu khác, tức khách bấm
    // "Lưu nháp" một lần là mất sạch ảnh vừa chọn. Giữ lại để lần lưu đầu SAU khi
    // đăng nhập đẩy lên (xem _idbRestoreAll ở js/02-idb.js). `deletedImages` cũng
    // giữ: chưa có lượt ghi DB nào nhận danh sách đó.
    // Ảnh upload lỗi mạng (`keep`) ở lại hàng chờ và được ghi lại vào IndexedDB sau khi
    // dọn, để lần lưu sau đẩy tiếp; ảnh chuyện tình lỗi đã tự nằm lại _loveStoryPendingImages.
    if (!uploadSkipped) {
      const keptSingles = Object.fromEntries(
        keep.singles.map((f) => [f, pendingUploads.singleImages[f]]),
      );
      pendingUploads.singleImages = keptSingles;
      pendingUploads.galleryImages = keep.gallery;
      deletedImages.singleImages = [];
      deletedImages.galleryImages = [];
      _galleryIdbKeys.clear();
      await _idbClearWedding();
      Object.entries(keptSingles).forEach(([f, file]) => _idbSaveSingle(f, file));
      keep.gallery.forEach((file) => _idbAddGallery(file));
      if (Object.keys(_loveStoryPendingImages).length) _idbSaveLoveStoryImages();
    }

    // Step 7: Re-render UI to reflect saved state
    renderSingleImageUpload("cover_image_url");
    renderSingleImageUpload("groom_image_url");
    renderSingleImageUpload("bride_image_url");
    renderSingleImageUpload("groom_qr_url");
    renderSingleImageUpload("bride_qr_url");
    renderGalleryGrid();
    // Ảnh chuyện tình hỏng hẳn vừa bị bỏ khỏi hàng chờ — vẽ lại để khỏi còn hiện như đã lưu.
    if (hadLoveStoryImages) renderLoveStoryList();

    // Đồng bộ câu mẫu chia sẻ sang iframe khách mời (nếu đã nạp) — tránh phải F5 mới có câu mới
    document
      .getElementById("guests-iframe")
      ?.contentWindow?.setShareTemplate?.(payload.share_message_template ?? null);

    // Nhắc luôn hạn dọn nháp (số ngày ở CONFIG.retention): khách lưu nháp rồi bỏ
    // đó hàng tháng, không nói ở đây thì lúc thiệp biến mất họ tưởng bị mất dữ liệu.
    // Nhánh "đã xuất bản" xét cả payload lẫn cờ: lần xuất bản ĐẦU, IS_PUBLISHED
    // còn false mà payload đã mang is_published:true.
    if (_isLocalDraft && !loggedIn) {
      showToast(
        `Đã lưu nháp vào thiết bị này`,
        "success",
      );
    } else if (!payload.is_published && !IS_PUBLISHED) {
      showToast(
        `Đã lưu nháp — thiệp nháp tự động xoá sau ${CONFIG.retention.serverDraftDays} ngày nếu chưa xuất bản`,
        "success",
      );
    } else if (!failed.length) {
      // Có ảnh lỗi thì hộp thoại của _saveWithImageRetry nói thay — "thành công" lúc đó là sai.
      showToast("Đã lưu thành công!", "success");
    }
    if (failed.length) _imageFail = failed;
    _setDirty(false);
    // Lịch sử tab Giao diện: thay đổi vừa lưu chuyển sang nhóm "Đã lưu".
    window.cxThemeHistCommit?.();
    // Còn ảnh chờ thử lại thì vẫn tính là chưa lưu xong — rời trang sẽ được hỏi lại.
    if (!uploadSkipped && kept > 0) _setDirty(true);
    return true;
  } catch (e) {
    console.error("Save error:", e);

    // Thiệp giờ bắt buộc đăng nhập mới sửa được (chống người lạ có link UUID sửa
    // thiệp, tráo QR nhận tiền mừng). Nhắc đăng nhập thay vì báo lỗi thô; bản nháp
    // đã được lưu ở localStorage phía trên nên không mất dữ liệu.
    if (e.code === "AUTH_REQUIRED" || e.status === 401) {
      showToast("Vui lòng đăng nhập để lưu thiệp lên hệ thống", "warning");
      window.AuthUI?.openModal?.({ onAuth: () => location.reload() });
      return false;
    }
    if (e.code === "SLUG_TAKEN") {
      window.cxShowSlugTaken?.(e.slug || WEDDING_SLUG);
      return false;
    }
    if (e.code === "FORBIDDEN" || e.status === 403) {
      showToast("Bạn không có quyền chỉnh sửa thiệp này", "error");
      return false;
    }

    // Trần số thiệp mỗi tài khoản (CONFIG.maxWeddings, chốt thật ở wedding-admin).
    // Nháp vẫn nằm nguyên trong localStorage nên khách không mất gì — chỉ là chưa
    // lên được hệ thống. Hỏi hẳn một câu thay vì toast: muốn đi tiếp thì phải sang
    // trang khác xoá bớt, toast trôi mất là khách không biết làm gì tiếp.
    if (e.code === "WEDDING_LIMIT") {
      showConfirm("Đã đủ số thiệp cho phép", e.message, {
        type: "warning",
        icon: "layers",
        confirmText: "Quản lý thiệp cưới",
        cancelText: "Để sau",
      }).then((r) => {
        if (r) window.location.href = "/my-invitations/";
      });
      return false;
    }

    showToast("Lỗi: " + e.message, "error");
    return false;
  } finally {
    showLoading(false);
  }
}

function copyText(inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;

  navigator.clipboard.writeText(input.value);
  showToast("Đã copy link!", "default", "clipboard");
}

async function applySlug() {
  const input = document.getElementById("slug-input");
  if (!input || IS_PUBLISHED) return;

  // Luật đặt slug ở weddingBL.validateSlug (bỏ dấu, chỉ giữ a-z0-9 và "-").
  const newSlug = _toSlug(input.value);
  if (!newSlug) {
    showToast("Vui lòng nhập slug hợp lệ", "error");
    return;
  }

  input.value = newSlug;

  try {
    showLoading(true, "Đang cập nhật slug...");

    // Use BL layer to update slug
    await weddingBL.updateWedding({ id: WEDDING_ID, slug: newSlug });

    WEDDING_SLUG = newSlug;
    const groomLink = document.getElementById("link-groom");
    const brideLink = document.getElementById("link-bride");
    if (groomLink) groomLink.value = `${DOMAIN}/${newSlug}?isGroom=true`;
    if (brideLink) brideLink.value = `${DOMAIN}/${newSlug}`;
    showToast("Đã cập nhật slug!", "success");
  } catch (e) {
    if (e.code === "SLUG_TAKEN") window.cxShowSlugTaken?.(newSlug);
    else showToast(e.message, "error");
  } finally {
    showLoading(false);
  }
}

