// Nạp dữ liệu thiệp rồi dựng, cộng phần cá nhân hoá theo khách mời của link.
// MỘT đường dựng cho cả thiệp thật (?slug=) lẫn bản xem (?preview=true, dữ liệu từ
// cxPreviewWedding ở public/themes/preview-data.js) — thêm bước dựng thì thêm ở đây.
// Thiệp nhà gái bật vu quy: lễ vu quy THAY lễ thành hôn, nên mọi chỗ mẫu đọc ngày lễ
// (thư mời, đếm ngược, lịch, bản đồ…) phải ra ngày vu quy. Mẫu chỉ đọc ceremony_date
// nên đổi ở đây một lần; ngày vu quy trống = cùng ngày lễ thành hôn, giữ nguyên.
// Lịch trình cũng vậy: mốc "vu-quy" (nếu có) thay mốc "ceremony" dùng chung, mẫu chỉ
// biết "ceremony" nên mốc vu quy đổi type ở đây; link nhà trai không bao giờ thấy chúng.
// Không có mốc vu quy mà hai lễ khác ngày thì lịch chung là của lễ thành hôn → ghi lại
// tên + ngày thật vào cx_timeline_ceremony cho cxTimelineCeremony.
function cxVuQuyAsCeremony(w) {
  if (!w) return w;
  const on = w.vu_quy_enabled === true || w.vu_quy_enabled === "true";
  const bride = on && !isGroomSide();
  const out = { ...w };
  if (Array.isArray(w.timeline) && !cxTimelineIsDays(w.timeline)) {
    const own = bride && w.timeline.some((i) => i?.type === "vu-quy");
    out.timeline = own
      ? w.timeline
          .filter((i) => (i?.type || "ceremony") !== "ceremony")
          .map((i) => (i.type === "vu-quy" ? { ...i, type: "ceremony" } : i))
      : w.timeline.filter((i) => i?.type !== "vu-quy");
    if (bride && !own && w.vu_quy_date && w.vu_quy_date !== w.ceremony_date) {
      out.cx_timeline_ceremony = {
        date: w.ceremony_date,
        name: w.ceremony_name || "Lễ Thành Hôn",
      };
    }
  }
  if (bride && w.vu_quy_date) {
    // Bản gốc cho chỗ cần ngày LỄ THÀNH HÔN thật (bản đồ cả hai bên — _cxCerSpot).
    out.cx_ceremony_date = w.ceremony_date;
    out.cx_ceremony_lunar = w.ceremony_lunar || "";
    out.ceremony_date = w.vu_quy_date;
    out.ceremony_lunar = w.vu_quy_lunar || "";
  }
  return out;
}

// Tiệc báo hỷ (enable_ceremony = false): không có lễ, chỉ có tiệc. Tiệc của bên đang
// xem (trống thì bên kia) đứng vào chỗ của lễ, rồi tắt mục Tiệc + vu quy để mẫu không
// vẽ lặp — mẫu chỉ biết ceremony_* nên mọi chỗ (thư mời, đếm ngược, lịch, bản đồ) tự
// ra ngày tiệc. Lịch trình: mốc tiệc của bên đó thành mốc "ceremony", mốc lễ bỏ đi.
// Tên sự kiện luôn là "Tiệc Cưới": ceremony_name là tên LỄ (ô nằm trong bước đã tắt).
// Phải chạy TRƯỚC cxVuQuyAsCeremony.
function cxPartyOnly(w) {
  if (!w || (w.enable_ceremony !== false && w.enable_ceremony !== "false")) return w;
  const groom = isGroomSide();
  let side = groom ? "groom" : "bride";
  const other = groom ? "bride" : "groom";
  if (!w[`${side}_party_date`] && w[`${other}_party_date`]) side = other;
  const p = (k) => w[`${side}_party_${k}`];
  const out = {
    ...w,
    ceremony_name: "Tiệc Cưới",
    ceremony_date: p("date") || null,
    ceremony_time: p("time") || "",
    ceremony_lunar: p("lunar") || "",
    ceremony_location: p("location") || "",
    ceremony_map_embed_url: p("map_embed_url") || "",
    vu_quy_enabled: false,
    enable_party: false,
  };
  if (Array.isArray(w.timeline) && !cxTimelineIsDays(w.timeline)) {
    const type = side === "groom" ? "party" : "bride-party";
    out.timeline = w.timeline
      .filter((i) => i?.type === type)
      .map((i) => ({ ...i, type: "ceremony" }));
  }
  return out;
}

// Lịch trình kiểu NGÀY (trang Thiết lập, js/14-timeline-story.js): mỗi mốc mang `day`
// (tên ngày), `date`, `side` = "all" (dùng chung) | "groom" | "bride". Mẫu chỉ biết kiểu
// cũ, nên ở đây lọc đúng bên đang xem rồi gắn type "ceremony" (mẫu nào cũng vẽ) cùng
// cx_day/cx_date — cxSortTimelineGroups (render-helper.js) gom lại theo đó. Dữ liệu kiểu
// cũ (không có mốc v=2) đi nguyên đường cũ.
function cxTimelineIsDays(tl) {
  return Array.isArray(tl) && tl.some((i) => i?.v === 2);
}
function cxTimelineForSide(w) {
  if (!w || !cxTimelineIsDays(w.timeline)) return w;
  const mine = isGroomSide() ? "groom" : "bride";
  return {
    ...w,
    timeline: w.timeline
      .filter((i) => i && (i.side === "all" || i.side === mine))
      .map((i) => ({ time: i.time || "", title: i.title || "", type: "ceremony", cx_day: i.day || "", cx_date: i.date || "" })),
  };
}

// Sáu ô địa chỉ nhập được NHIỀU DÒNG (textarea ở trang Thiết lập), vd "Xã A, huyện B
// ⏎ (Nay thuộc xã C)". Chỉ đụng giá trị có xuống dòng: bỏ dòng trống, khoảng trắng thừa.
const CX_ADDR_KEYS = [
  "ceremony_location",
  "vu_quy_location",
  "groom_party_location",
  "bride_party_location",
  "groom_address",
  "bride_address",
];
function cxTidyAddr(w) {
  if (!w) return w;
  const out = { ...w };
  CX_ADDR_KEYS.forEach((k) => {
    const v = out[k];
    if (typeof v !== "string" || !/[\r\n]/.test(v)) return;
    out[k] = v.split(/\r\n?|\n/).map((l) => l.trim()).filter(Boolean).join("\n");
  });
  return out;
}

// Mẫu vẽ địa chỉ bằng textContent nên xuống dòng bị gộp thành dấu cách. Dò theo NỘI DUNG
// (khỏi sửa từng mẫu): nút chữ nào chứa một địa chỉ nhiều dòng thì thẻ cha giữ dòng.
// Gọi SAU renderWedding.
function cxKeepAddrLines(w) {
  const vals = CX_ADDR_KEYS.map((k) => w?.[k]).filter(
    (v) => typeof v === "string" && v.includes("\n"),
  );
  if (!vals.length || !document.body) return;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.parentElement && vals.some((v) => n.data.includes(v)))
      n.parentElement.style.whiteSpace = "pre-line";
  }
}

// [ngày, tên] của nhóm mốc "ceremony" trong lịch trình — mẫu truyền tên lễ đang hiện ở
// thư mời, chỉ ca lịch chung khác ngày vu quy (cxVuQuyAsCeremony) mới đổi đi.
function cxTimelineCeremony(w, ceremonyName) {
  const t = w.cx_timeline_ceremony;
  return t ? [t.date, t.name] : [w.ceremony_date, ceremonyName];
}

// Link mã ngắn (?g=): tên + xưng hô nằm ở server. Tra MỘT lần, dùng chung cho
// loadWeddingData (chờ trước khi dựng — mẫu đọc CX_GUEST ngay trong renderWedding) và
// lời chào; lượt tra này cũng là lượt ghi "Đã xem". Quá hạn chờ thì coi như link chung.
const CX_GUEST_WAIT_MS = 4000;
let _cxGuestByCode = null;
// Kết quả khi đã tra xong (undefined = chưa xong) — lời chào đọc ĐỒNG BỘ được.
let _cxGuestCodeRes;
function cxGuestFromCode(slug) {
  if (_cxGuestByCode) return _cxGuestByCode;
  const code = new URLSearchParams(window.location.search).get("g");
  if (!code || !slug || isPreviewMode() || !window.guestDAL?.viewPublic) {
    _cxGuestCodeRes = null;
    return (_cxGuestByCode = Promise.resolve(null));
  }
  let late = false;
  const ask = window.guestDAL
    .viewPublic({ slug, code })
    .then((res) => {
      // Trả về sau hạn chờ: thiệp đã dựng như link chung, gán CX_GUEST lúc này là lệch.
      if (late || !res?.matched || !res.name) return null;
      window.CX_GUEST = {
        slug,
        code,
        name: res.name,
        relationship: res.relationship || "",
        wishesLeft: res.wishes_left,
      };
      return res;
    })
    .catch((error) => {
      console.error("Lỗi tra mã khách mời:", error);
      return null;
    });
  const wait = new Promise((r) =>
    setTimeout(() => {
      late = true;
      r(null);
    }, CX_GUEST_WAIT_MS),
  );
  return (_cxGuestByCode = Promise.race([ask, wait]).then((res) => (_cxGuestCodeRes = res)));
}

async function loadWeddingData(weddingSlug, renderCallback) {
  if (!weddingSlug && !isPreviewMode()) {
    window.location.href = "/";
    return;
  }

  // Chạy song song với lượt tải thiệp bên dưới, không cộng thêm thời gian chờ.
  const guestReady = cxGuestFromCode(weddingSlug);

  try {
    let wedding;
    if (weddingSlug) {
      wedding = await weddingBL.getWeddingBySlug(weddingSlug);
      if (!weddingBL.isActive(wedding)) {
        if (!isPreviewMode()) {
          window.location.href = "/";
        }
        return;
      }
      // Gói chỉ mở một bên (Free / Cơ bản — open_side, server tính): link bên kia chuyển về
      // bên đã chọn, giữ nguyên các tham số khác (tên khách mời…). Trang tải lại vì
      // mẫu thiệp đọc isGroomSide() ngay lúc nạp index.js.
      const openSide = wedding.open_side || wedding.free_side;
      if (openSide && (openSide === "groom") !== isGroomSide()) {
        const u = new URL(window.location.href);
        u.searchParams.set("isGroom", String(openSide === "groom"));
        window.location.replace(u.toString());
        return;
      }
      // Thiệp chưa thanh toán (dùng thử + gói Free, server gắn cờ count_views) có lượt
      // xem: đếm song song với lúc dựng, hết lượt thì khoá ngay — bản GET đang cache ở
      // worker có thể còn chưa biết.
      if (wedding.count_views) {
        weddingBL.countView(weddingSlug).then((locked) => {
          if (locked) showLockedInvitation({ ...wedding, code: "VIEW_LIMIT" });
        });
      }
    } else {
      if (typeof cxPreviewWedding !== "function") return;
      wedding = await cxPreviewWedding();
      // Bộ màu khách đang thử ở bản xem thử mẫu (?pal=, core/utils.js) — không có ở thiệp thật.
      if (typeof cxPreviewPaletteSetting === "function" && wedding) {
        wedding.theme_setting = await cxPreviewPaletteSetting(wedding.theme_setting);
      }
    }

    // Dữ liệu xem trước có ngay tức thì — chờ parse xong để <x-button> kịp thay
    // mình bằng <button> thật, không thì render gắn vào thẻ cũ sắp bị gỡ.
    if (document.readyState === "loading") {
      await new Promise((r) =>
        document.addEventListener("DOMContentLoaded", r, { once: true }),
      );
    }
    await guestReady;

    wedding = cxTimelineForSide(cxVuQuyAsCeremony(cxPartyOnly(cxTidyAddr(wedding))));

    // Bộ màu worker dựng sẵn vào <head> (#cx-palette-boot, route-html.mjs) xong vai: dữ liệu
    // vừa về quyết định — kể cả khi thiệp không còn theme_setting mà trang cũ còn giữ bộ màu.
    // Gỡ và áp liền trong một nhịp nên không có khung hình nào trống màu.
    document.getElementById("cx-palette-boot")?.remove();

    // Áp dụng tuỳ chỉnh font/màu chữ (nếu có) trước khi render
    if (typeof applyThemeSetting === "function") {
      applyThemeSetting(wedding.theme_setting);
    }

    renderCallback(wedding);
    cxKeepAddrLines(wedding);

    // Áp NỘI DUNG text đã sửa (phải sau render vì đổi textContent, không phải CSS)
    if (typeof applyTextOverrides === "function") {
      applyTextOverrides(wedding.theme_setting);
    }
    // Render các khối văn bản người dùng tự thêm
    if (typeof applyCustomBlocks === "function") {
      applyCustomBlocks(wedding.theme_setting);
    }
    // Hộp quà che phần mã QR (theme_setting.gift_box) — trước thành phần vì nó
    // giấu bớt phần thân thiệp, thành phần đặt theo % chiều cao.
    if (typeof applyGiftBox === "function") {
      applyGiftBox(wedding.theme_setting);
    }
    // Công cụ thả lên thiệp (trình phát nhạc…) — sau renderWedding vì nó cần
    // biết thiệp có nhạc nền chưa (setupMusic đặt cờ __cxMusicOn).
    if (typeof applyElements === "function") {
      applyElements(wedding.theme_setting);
    }
    // Lời chúc khách mời — sau cùng vì nó tự chèn một mục vào cuối thân thiệp,
    // và thanh ghim đáy phải nằm trên mọi thứ vừa dựng ở trên. Bản xem dựng bằng
    // dữ liệu mẫu, initWishes tự chặn nút Gửi.
    if (typeof initWishes === "function") {
      initWishes(wedding);
    }
  } catch (error) {
    // Hết hạn dùng thử: edge function trả 403 TRIAL_EXPIRED. Đây KHÔNG phải lỗi —
    // hiện màn khoá thay vì đá về trang chủ, nếu không khách mời (và cả chủ thiệp)
    // không hiểu vì sao link chết.
    // Hết hạn gói (PLAN_EXPIRED) và hết lượt xem miễn phí (VIEW_LIMIT) cũng khoá y vậy,
    // chỉ khác câu chữ.
    if (error && CONFIG.lockCodes.includes(error.code)) {
      showLockedInvitation(error.info);
      return;
    }
    console.error("Lỗi load wedding data:", error);
    if (!isPreviewMode()) {
      window.location.href = "/";
    }
  }
}

// Màn "thiệp tạm khoá" phủ kín trang. Viết bằng inline style + biến --cx-* dùng
// chung: trang thiệp chỉ nạp styles/themes.css nên không có utility Tailwind, mà
// màn này phải hiện được trên MỌI theme.
function showLockedInvitation(info) {
  if (document.getElementById("cx-locked")) return;

  const pair = [info && info.groom_name, info && info.bride_name];
  const names = (isGroomSide() ? pair : pair.reverse())
    .filter(Boolean)
    .join(" & ");
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );

  const box = document.createElement("div");
  box.id = "cx-locked";
  box.style.cssText =
    "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;" +
    "justify-content:center;padding:24px;background:rgb(var(--cx-surface-rgb, 255 253 250));" +
    "color:rgb(var(--cx-body-rgb, 107 85 96));font-family:inherit;text-align:center";
  box.innerHTML =
    '<div style="max-width:360px">' +
    '<div style="width:64px;height:64px;margin:0 auto 20px;border-radius:999px;' +
    "display:flex;align-items:center;justify-content:center;" +
    'background:rgb(var(--cx-accent-rgb, 184 66 95) / 0.12)">' +
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" ' +
    'stroke="rgb(var(--cx-accent-rgb, 184 66 95))" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
    "</div>" +
    '<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3;font-weight:600;' +
    'color:rgb(var(--cx-heading-rgb, 74 44 53))">Thiệp đang tạm khoá</h1>' +
    (names
      ? '<p style="margin:0 0 12px;font-size:15px;' +
        'color:rgb(var(--cx-heading-rgb, 74 44 53))">' +
        esc(names) +
        "</p>"
      : "") +
    '<p style="margin:0;font-size:14px;line-height:1.6">' +
    (info && info.code === "PLAN_EXPIRED"
      ? "Thiệp đã hết thời hạn hiển thị nên tạm thời chưa mở cho khách mời. " +
        "Chủ thiệp cần nâng gói để mở lại."
      : info && info.code === "VIEW_LIMIT"
        ? "Thiệp đã hết lượt xem miễn phí nên tạm thời chưa mở cho khách mời. " +
          "Chủ thiệp cần nâng gói để mở lại."
        : "Thiệp đã hết hạn sử dụng nên tạm thời chưa mở cho khách mời. " +
          "Chủ thiệp cần kích hoạt để mở lại.") +
    "</p>" +
    // Lối ra duy nhất của màn phủ kín: không có nút này khách mời chỉ còn cách
    // đóng tab (nút Back đưa về chính link thiệp → lại màn khoá).
    '<a href="/" style="display:inline-flex;align-items:center;justify-content:center;' +
    "margin-top:24px;padding:10px 24px;border-radius:999px;font-size:14px;font-weight:600;" +
    "text-decoration:none;background:rgb(var(--cx-accent-rgb, 184 66 95));" +
    'color:rgb(var(--cx-on-accent-rgb, 255 255 255))">' +
    "Về trang chủ</a>" +
    "</div>";

  document.body.appendChild(box);
  document.body.style.overflow = "hidden";
}

// Dòng thay lời mời ở link chung (không biết khách là ai): báo tin, không mời đích danh.
const CX_VISITOR_LINE = "Chúng mình sắp cưới rồi!";

// Bỏ qua màn bìa: chỉ các khung của trang Thiết lập (Xem trực tiếp `source=live`,
// tab Giao diện `edit=1`) — ở đó khách đang chỉnh thân thiệp. Bản xem thử mẫu và
// ảnh chụp mẫu (scripts/capture.js) giữ nguyên bìa như thiệp thật.
function _cxSkipCover() {
  if (!isPreviewMode()) return false;
  const q = new URLSearchParams(window.location.search);
  return q.get("source") === "live" || q.get("edit") === "1";
}

// Bìa của link chung: không mời đích danh, dòng [data-cx-invite] thành lời báo tin.
// Dòng chủ thiệp đã sửa tay (data-cx-orig của applyTextOverrides) thì giữ chữ đã sửa.
function _cxGuestGeneric() {
  document.documentElement.classList.add("cx-guest-generic");
  document.querySelectorAll("[data-cx-invite]").forEach((el) => {
    if (el.hasAttribute("data-cx-orig")) return;
    el.textContent = CX_VISITOR_LINE;
  });
  // Chỉ mẫu CÓ màn bìa; mẫu chỉ có hero giữ khối lời mời ẩn như cũ.
  document.querySelector("#cover-screen #cover-guest-wrap")?.classList.remove("hidden");
}

// Tab "Ảnh bìa" của trang Thiết lập (khung `edit=1`, vốn bỏ qua bìa): hiện màn bìa ĐỨNG
// YÊN như link chung để bấm chỉnh từng chữ/chi tiết y như thân thiệp; trong lúc đó mọi cú
// chạm/vuốt "mở thiệp" trên bìa bị chặn. Trả false khi mẫu không có bìa.
let _cxCoverEditing = false;
const CX_COVER_EDIT_BLOCK = ["click", "touchstart", "touchend", "pointerdown", "pointerup", "wheel"];
function _cxCoverEditGuard(e) {
  if (_cxCoverEditing) e.stopPropagation();
}

function cxCoverEdit(on) {
  const cover = document.getElementById("cover-screen");
  const main = document.getElementById("main-card");
  if (!cover || !main || !_cxSkipCover()) return false;
  // Pha CAPTURE trên chính bìa: chạy SAU bộ chọn-để-chỉnh (capture ở document) nên cú
  // bấm vẫn chọn được chữ, nhưng không tới được nút/cử chỉ mở thiệp bên trong.
  if (!cover.dataset.cxEditGuard) {
    cover.dataset.cxEditGuard = "1";
    CX_COVER_EDIT_BLOCK.forEach((t) => cover.addEventListener(t, _cxCoverEditGuard, true));
  }
  _cxCoverEditing = !!on;
  if (on) _cxGuestGeneric();
  cover.classList.remove("closing");
  cover.style.display = on ? "" : "none";
  main.style.display = on ? "none" : "";
  if (!on) main.style.opacity = "1";
  // Thiệp thật không bao giờ hiện nút nhạc neo màn hình ở màn bìa.
  document.querySelectorAll("[data-cx-reveal-on-scroll]").forEach((el) => {
    el.style.visibility = on ? "hidden" : "";
  });
  window.scrollTo({ top: 0 });
  // Mẫu đo bìa lúc nạp (co tên cho vừa một dòng…) gặp bìa đang ẩn thì bỏ qua — phát
  // resize để chúng đo lại khi bìa vừa hiện, như lúc thiệp thật mở ra.
  requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  return true;
}
window.cxCoverEdit = cxCoverEdit;

function setupPersonalizedGreeting(
  weddingSlug,
  isGroom,
  openInvitationCallback,
) {
  if (_cxSkipCover()) {
    openInvitationCallback();
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const encryptedName = urlParams.get("name");
  const encryptedRelationship = urlParams.get("relationship");
  // Link chung (khách vãn lai) vẫn giữ màn bìa nhưng KHÔNG mời: dòng [data-cx-invite]
  // đổi thành lời cảm ơn; cờ .cx-guest-generic trên <html> để _common.css ẩn dòng tên
  // + [data-cx-invite-to], mẫu muốn tạo kiểu thêm cũng nhắm theo cờ này.
  const coverGuestName = document.getElementById("cover-guest-name");
  const generic = _cxGuestGeneric;

  // Bản xem thử giả lập màn khách mời bằng ?name=<tên>&rel=<xưng hô> (hoặc ?guest=;
  // chữ thường, không mã hoá) — chỉ đổ chữ, không đặt CX_GUEST nên không ghi gì lên DB.
  // Thiệp thật (không preview) vẫn chỉ nhận name/relationship đã mã hoá ở dưới.
  const demoGuest = isPreviewMode() && (urlParams.get("name") || urlParams.get("guest"));
  if (demoGuest) {
    if (coverGuestName) coverGuestName.textContent = demoGuest;
    const rel = urlParams.get("rel") || "";
    document.querySelectorAll("[data-cx-invite]").forEach((el) => {
      el.dataset.cxInvite ||= el.textContent.trim();
      el.textContent = `${el.dataset.cxInvite} ${rel}`.trim();
    });
    // Khối tên khách của nhiều mẫu ẩn sẵn, chỉ bật cho khách thật (CX_GUEST) —
    // bật luôn ở đây để bản giả lập hiện đúng như link riêng.
    const wrap = document.getElementById("cover-guest-wrap");
    wrap?.classList.remove("hidden");
    wrap?.classList.add("flex");
    return;
  }

  // Tên + xưng hô (Anh, Chị, Bạn…) nối vào lời mời riêng của từng mẫu
  // ("Trân trọng kính mời" / "Kính gửi") — không viết cứng chữ nào vào markup.
  const greet = (name, relationship) => {
    if (coverGuestName) coverGuestName.textContent = name;
    document.querySelectorAll("[data-cx-invite]").forEach((el) => {
      el.dataset.cxInvite ||= el.textContent.trim();
      el.textContent = `${el.dataset.cxInvite} ${relationship}`;
    });
    const rsvpSection = document.getElementById("rsvp-section");
    if (rsvpSection) {
      rsvpSection.style.display = "flex";
    }
  };

  if (isPreviewMode()) {
    generic();
    return;
  }

  // Link mã ngắn: cxGuestFromCode đã gán CX_GUEST và ghi "Đã xem" trong cùng lượt tra.
  // theme-boot gọi hàm này SAU khi tra xong nên nhánh đồng bộ là đường chính — mẫu bọc
  // hàm này (romantic-gold, noir-elegance…) kiểm CX_GUEST ngay sau lời gọi.
  if (urlParams.get("g")) {
    const apply = (res) => {
      if (!res) {
        generic();
        return;
      }
      greet(res.name, res.relationship || "");
      _cxShowConfirmed(res.confirmed);
    };
    if (_cxGuestCodeRes !== undefined) apply(_cxGuestCodeRes);
    else cxGuestFromCode(weddingSlug).then(apply);
    return;
  }

  // Link cũ (name/relationship mã hoá) đã gửi cho khách thật — giữ mãi nhánh này.
  if (!encryptedName || !encryptedRelationship) {
    generic();
    return;
  }

  try {
    const name = decryptData(encryptedName);
    const relationship = decryptData(encryptedRelationship);

    if (!name || !relationship) {
      generic();
      return;
    }

    // Khách của link này — confirmAttend() cần đúng cặp tên + xưng hô để tìm ra
    // hàng tương ứng trong bảng khách mời.
    window.CX_GUEST = { slug: weddingSlug, name, relationship };
    greet(name, relationship);
    _markViewed(window.CX_GUEST);
  } catch (error) {
    generic();
  }
}

function openInvitation(callback) {
  if (_cxCoverEditing) return;
  const cover = document.getElementById("cover-screen");
  const main = document.getElementById("main-card");

  if (!cover || !main) return;

  if (_cxSkipCover()) {
    cover.style.display = "none";
    main.style.display = "";
    main.style.opacity = "1";
    window.scrollTo({ top: 0 });
    if (callback) callback();
    return;
  }

  cover.classList.add("closing");
  setTimeout(() => {
    cover.style.display = "none";
    main.style.display = "";
    main.style.opacity = "0";
    main.style.transition = "opacity 0.5s ease";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        main.style.opacity = "1";
        if (callback) callback();
      });
    });
    window.scrollTo({ top: 0 });
  }, 600);
}

// Xác nhận tham dự — DÙNG CHUNG cho mọi mẫu thiệp: theme chỉ cần có
// #btn-attend / #btn-decline / #attend-msg rồi gọi confirmAttend(true|false).
// Kết quả ghi vào bảng khách mời (cột confirmed) khi khách vào bằng link cá nhân
// hoá; link chung không ứng với khách nào nên chỉ hiện lời cảm ơn. Bản xem thử
// chạy đủ luồng giao diện nhưng _saveRsvp không gọi API.
async function confirmAttend(attending, message) {
  const btnAttend = document.getElementById("btn-attend");
  const btnDecline = document.getElementById("btn-decline");
  const msg = document.getElementById("attend-msg");

  if (!btnAttend || !btnDecline || !msg) return;

  // Remove idle pulse
  btnAttend.classList.remove("btn-idle", "btn-selected");
  btnDecline.classList.remove("btn-idle", "btn-selected");
  btnAttend.style.cssText = "";
  btnDecline.style.cssText = "";

  if (attending) {
    btnAttend.style.background = "rgb(var(--cx-accent-rgb)/0.2)";
    btnAttend.style.borderColor = "rgb(var(--cx-accent-rgb))";
    btnAttend.classList.add("btn-selected");
    msg.textContent = "Cảm ơn bạn! Chúng tôi rất mong được gặp bạn 🌸";
  } else {
    btnDecline.style.background = "rgb(var(--cx-body-rgb)/0.1)";
    btnDecline.style.borderColor = "rgb(var(--cx-body-rgb))";
    btnDecline.classList.add("btn-selected");
    msg.textContent = "Cảm ơn bạn đã phản hồi. Chúc bạn nhiều sức khỏe!";
  }

  // Lời cảm ơn hiện CÙNG lúc giấu hai nút (sau khi gửi xong) — hiện trước là mục
  // đổi khổ hai lần, nội dung giật lên giật xuống.
  if (await _saveRsvp(attending, message, msg)) {
    _rsvpShow(msg, true);
    _hideRsvpButtons();
  }
}

// Ẩn/hiện phần tử của mục xác nhận. Phải kèm inline display: theme.css nạp SAU
// themes.css nên `.xx-btn { display: inline-flex }` của mẫu đè mất `.hidden`.
function _rsvpShow(el, on) {
  if (!el) return;
  el.classList.toggle("hidden", !on);
  if (on) el.style.removeProperty("display");
  else el.style.display = "none";
}

// Đã trả lời thì giấu cặp nút, chỉ để lại #attend-msg + nút "Đổi ý". Hàng bọc chỉ
// chứa hai nút thì giấu cả hàng cho khỏi hở một khoảng trống.
function _hideRsvpButtons() {
  const a = document.getElementById("btn-attend");
  const d = document.getElementById("btn-decline");
  if (!a || !d) return;
  const row = a.parentElement;
  if (row && row === d.parentElement && row.children.length === 2) {
    _rsvpShow(row, false);
  } else {
    _rsvpShow(a, false);
    _rsvpShow(d, false);
  }
  _showRsvpChange();
}

// Nút "Đổi ý" ngay dưới #attend-msg (helper tự chèn, mẫu không phải khai markup).
// Mẫu muốn đặt chỗ khác thì khai một ô [data-cx-rsvp-change]: nút vào ô đó, KHÔNG
// mang style inline (mẫu tự tạo kiểu #btn-rsvp-change), ô ẩn/hiện theo nút.
// Trả lời lại thì server ghi đè lần trước nên chỉ cần mở lại hai nút.
function _showRsvpChange() {
  const msg = document.getElementById("attend-msg");
  if (!msg) return;
  const slot = document.querySelector("[data-cx-rsvp-change]");
  const old = document.getElementById("btn-rsvp-change");
  if (old) {
    _rsvpShow(old, true);
    _rsvpShow(slot, true);
    return;
  }
  const b = document.createElement("x-button");
  b.setAttribute("variant", "bare");
  b.setAttribute("id", "btn-rsvp-change");
  b.setAttribute("class", "cx-t");
  b.setAttribute("onclick", "changeRsvp()");
  // Inline + token --cx-*: ăn theo bộ màu của mẫu mà không phải build CSS.
  if (!slot) b.setAttribute(
    "style",
    // Cao 44px = vùng chạm tối thiểu trên điện thoại; nhẹ hơn hai nút chính
    // (viền mảnh, nền trong) vì đây là hành động phụ.
    "align-self:center;margin:12px auto 0;min-height:44px;padding:0 20px;gap:8px;" +
      "font-size:13px;letter-spacing:.4px;line-height:1;" +
      "color:rgb(var(--cx-accent-rgb));" +
      "background:rgb(var(--cx-accent-rgb)/.05);" +
      "border:1px solid rgb(var(--cx-accent-rgb)/.3);" +
      "transition:background-color .2s ease,transform .15s ease",
  );
  b.innerHTML =
    '<i data-lucide="rotate-ccw" aria-hidden="true" style="width:14px;height:14px"></i>' +
    "<span>Đổi ý</span>";
  if (slot) {
    slot.appendChild(b);
    _rsvpShow(slot, true);
  } else msg.after(b);
  const btn = document.getElementById("btn-rsvp-change");
  if (btn) window.lucide?.createIcons({ root: btn });
}

function changeRsvp() {
  const a = document.getElementById("btn-attend");
  const d = document.getElementById("btn-decline");
  if (!a || !d) return;
  a.classList.remove("btn-selected");
  d.classList.remove("btn-selected");
  a.style.cssText = "";
  d.style.cssText = "";
  _rsvpShow(a, true);
  _rsvpShow(d, true);
  if (a.parentElement === d.parentElement) _rsvpShow(a.parentElement, true);
  _rsvpShow(document.getElementById("attend-msg"), false);
  _rsvpShow(document.getElementById("btn-rsvp-change"), false);
  _rsvpShow(document.querySelector("[data-cx-rsvp-change]"), false);
}

// Ghi "Đã xem" cho khách của link; khách đã xác nhận từ trước thì giấu luôn hai
// nút. Lỗi ở đây không được chặn thiệp — chỉ log.
async function _markViewed(g) {
  if (!g || !window.guestDAL?.viewPublic) return;
  try {
    const res = await window.guestDAL.viewPublic(g);
    if (!res?.matched) return;
    _cxShowConfirmed(res.confirmed);
    // Link cũ: lượt tra này về SAU khi mục lời chúc đã dựng → báo số lượt còn lại.
    window.cxWishSetLeft?.(res.wishes_left);
  } catch (error) {
    console.error("Lỗi đánh dấu đã xem:", error);
  }
}

function _cxShowConfirmed(confirmed) {
  if (!confirmed) return;
  const msg = document.getElementById("attend-msg");
  if (msg) {
    msg.textContent =
      confirmed === "Có tham dự"
        ? "Bạn đã xác nhận tham dự. Hẹn gặp bạn nhé 🌸"
        : "Bạn đã phản hồi không tham dự. Cảm ơn bạn!";
    _rsvpShow(msg, true);
  }
  _hideRsvpButtons();
}

// Gửi xác nhận lên server. Lỗi mạng thì báo ngay dưới hai nút — im lặng là chủ
// thiệp mất một lượt phản hồi mà không ai biết.
async function _saveRsvp(attending, message, msgEl) {
  // Bản xem thử: giả như đã gửi xong (trễ một nhịp cho giống mạng thật), không ghi DB.
  if (isPreviewMode()) {
    await new Promise((r) => setTimeout(r, 400));
    return true;
  }

  const g = window.CX_GUEST;
  if (!g || !g.slug || !g.name || !window.guestDAL) return false;

  try {
    await window.guestDAL.rsvpPublic({
      slug: g.slug,
      code: g.code,
      name: g.name,
      relationship: g.relationship,
      attending: !!attending,
      message,
    });
    return true;
  } catch (error) {
    console.error("Lỗi lưu xác nhận tham dự:", error);
    if (msgEl) {
      msgEl.textContent =
        "Chưa gửi được xác nhận, bạn thử lại giúp nhé (kiểm tra kết nối mạng).";
      _rsvpShow(msgEl, true);
    }
    return false;
  }
}

// Lưu mã QR: webview Zalo/Messenger không tải file, không share được file và
// nuốt window.open → hiện ảnh để khách nhấn giữ. Cùng luật với saveQR ở core/payment.js.
async function saveQR(id) {
  if (showPreviewAlert()) return;

  const img = document.getElementById(id);
  if (!img) return;

  const ua = navigator.userAgent;
  const inApp = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\//i.test(ua);
  if (inApp) return _cxQrHoldToSave(img.src);

  try {
    const response = await fetch(img.src);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg");
    const file = new File([blob], `${id}.${ext}`, { type: blob.type || "image/png" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "QR Mừng Cưới" });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) return _cxQrHoldToSave(img.src);
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Thu hồi ngay sau click() là trình duyệt chưa kịp đọc → tải hỏng.
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    _cxQrHoldToSave(img.src);
  }
}

// Tấm phủ hiện ảnh QR cỡ lớn để nhấn giữ → "Lưu ảnh". data-cx-allow-menu: no-inspect.js
// và khoá ảnh của theme-boot.js để yên menu nhấn giữ. Màu theo token lightbox của thiệp.
function _cxQrHoldToSave(src) {
  const ov = document.createElement("div");
  ov.style.cssText =
    "position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;background:rgb(var(--cx-lightbox-bg-rgb) / 0.9)";
  const pic = document.createElement("img");
  pic.src = src;
  pic.alt = "Mã QR mừng cưới";
  pic.setAttribute("data-cx-allow-menu", "");
  pic.style.cssText =
    "max-width:min(100%,360px);max-height:70%;object-fit:contain;border-radius:16px;background:rgb(var(--cx-qr-bg-rgb));-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto";
  const hint = document.createElement("p");
  hint.textContent = "Nhấn giữ ảnh rồi chọn “Lưu ảnh”";
  hint.style.cssText = "margin:0;font-size:14px;color:rgb(var(--cx-on-lightbox-rgb))";
  const close = document.createElement("x-button");
  close.setAttribute("variant", "bare");
  close.textContent = "Đóng";
  close.setAttribute(
    "style",
    "padding:8px 20px;border:1px solid rgb(var(--cx-on-lightbox-rgb) / 0.6);background:transparent;color:rgb(var(--cx-on-lightbox-rgb));font-size:14px",
  );
  ov.append(pic, hint, close);
  ov.addEventListener("click", (e) => {
    if (e.target !== pic) ov.remove();
  });
  document.body.appendChild(ov);
}

// Make functions global
window.loadWeddingData = loadWeddingData;
window.setupPersonalizedGreeting = setupPersonalizedGreeting;
window.openInvitation = openInvitation;
window.confirmAttend = confirmAttend;
window.changeRsvp = changeRsvp;
window.saveQR = saveQR;
