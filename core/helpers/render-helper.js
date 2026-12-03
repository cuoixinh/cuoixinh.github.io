// ============================================================
// RENDER-HELPER.JS - Common rendering functions for all templates
// ============================================================

// Chấm mốc của hai dòng thời gian (chuyện tình yêu + lịch trình ngày cưới).
// Màu lấy từ bộ biến --cx-* của thiệp (styles/_common.css), theme ghi đè trong
// theme.css của mình.
const CX_TL_DOT =
  '<div class="absolute left-[-6px] top-[3px] w-[10px] h-[10px] rounded-full border-2 border-white bg-[rgb(var(--cx-accent-rgb))] shadow-[0_0_0_2px_rgb(var(--cx-accent-rgb))]"></div>';

const WEEKDAYS = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];

function renderCeremonyDate(ceremonyDate, ceremonyTime, ceremonyLunar) {
  if (ceremonyDate) {
    const d = new Date(ceremonyDate);
    setText("invite-day", d.getDate());
    setText(
      "invite-month-year",
      `Tháng ${d.getMonth() + 1} · ${d.getFullYear()}`,
    );
    setText("invite-weekday", WEEKDAYS[d.getDay()]);
  }
  setText("invite-time", ceremonyTime, "--:--");
  setText("invite-lunar", ceremonyLunar, "--------------------");
}

function renderPartyDate(
  partyDate,
  partyTime,
  partyLunar,
  partyLocation,
  format = "full",
) {
  if (format === "full") {
    // Template1 format: "18:00 - 20.10.2024"
    if (partyDate && partyTime) {
      const d = new Date(partyDate);
      setText(
        "party-datetime",
        `${partyTime} - ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`,
      );
    } else {
      setText("party-datetime", "--:-- - --.--.----");
    }
    setText("party-lunar", partyLunar ? `(${partyLunar})` : "(----)");
  } else {
    // Template2 format: separate day, month-year, weekday, time
    if (partyDate) {
      const d = new Date(partyDate);
      setText("party-day", d.getDate());
      setText(
        "party-month-year",
        `Tháng ${d.getMonth() + 1} · ${d.getFullYear()}`,
      );
      setText("party-weekday", WEEKDAYS[d.getDay()]);
    }
    setText("party-time", partyTime, "18:00");
    setText(
      "party-lunar",
      partyLunar ? `${partyLunar}` : "--------------------",
    );
  }

  setText("party-location", partyLocation, "------------------------");
}

/** Áp dụng điểm lấy nét (toạ độ %) cho ảnh; bỏ qua nếu không có. */
function applyFocalPoint(elementId, focalPoint) {
  if (
    !focalPoint ||
    typeof focalPoint.x !== "number" ||
    typeof focalPoint.y !== "number"
  )
    return;
  const el = document.getElementById(elementId);
  if (el) el.style.objectPosition = `${focalPoint.x}% ${focalPoint.y}%`;
}

// Danh xưng bố/mẹ do thiệp tự thêm — dữ liệu chỉ lưu tên trần; khách lỡ gõ sẵn "Ông/Bà" thì gỡ để khỏi lặp.
// Dòng bố/mẹ = <span>danh xưng</span> + " " + <span>tên</span>. Chỉ span tên khoá (bound); danh
// xưng sửa được ở tab Giao diện (vd "Bố/Mẹ") qua text_overrides theo selector `#id > span:nth-child(1)`
// — giữ nguyên thứ tự hai span này, đảo là chữ đã sửa rơi nhầm chỗ.
function renderParentLine(id, title, name) {
  const el = document.getElementById(id);
  if (!el) return;
  const bare = String(name || "").trim().replace(/^(ông|bà)\s+/i, "");
  el.textContent = "";
  if (!bare) return;
  const t = document.createElement("span");
  t.textContent = title;
  const n = document.createElement("span");
  n.textContent = bare;
  n.setAttribute("data-cx-bound", "1");
  el.append(t, " ", n);
}

// Bố/mẹ, địa chỉ khách cố ý xoá (bố/mẹ đã mất…) thì để TRỐNG, không vẽ gạch giữ chỗ.
function renderCoupleInfo(wedding) {
  // Groom info
  renderParentLine("groom-father", "Ông", wedding.groom_father);
  renderParentLine("groom-mother", "Bà", wedding.groom_mother);
  setText("groom-address", wedding.groom_address);
  setText("groom-name-label", wedding.groom_name, "----------");

  // Bride info
  renderParentLine("bride-father", "Ông", wedding.bride_father);
  renderParentLine("bride-mother", "Bà", wedding.bride_mother);
  setText("bride-address", wedding.bride_address);
  setText("bride-name-label", wedding.bride_name, "----------");

  // Photos - check if template uses setImageWithRing or setAttr
  const groomPhoto = document.getElementById("groom-photo");
  const bridePhoto = document.getElementById("bride-photo");

  if (groomPhoto) {
    if (typeof setImageWithRing === "function") {
      setImageWithRing("groom-photo", wedding.groom_image_url);
    } else {
      setAttr("groom-photo", "src", getImageUrl(wedding.groom_image_url));
    }
    applyFocalPoint("groom-photo", wedding.image_focal_points?.groom_image_url);
  }

  if (bridePhoto) {
    if (typeof setImageWithRing === "function") {
      setImageWithRing("bride-photo", wedding.bride_image_url);
    } else {
      setAttr("bride-photo", "src", getImageUrl(wedding.bride_image_url));
    }
    applyFocalPoint("bride-photo", wedding.image_focal_points?.bride_image_url);
  }
}

function renderQRCodes(wedding) {
  // Groom QR
  setText("groom-bank-label", wedding.groom_name, "----------");
  setText("groom-bank-name", wedding.groom_bank_name, "----------------");
  setText("groom-bank-number", wedding.groom_bank_number, "------------");
  setText("groom-bank-owner", wedding.groom_bank_owner, "--------------------");
  setAttr("groom-qr-img", "src", getImageUrl(wedding.groom_qr_url));
  applyFocalPoint("groom-qr-img", wedding.image_focal_points?.groom_qr_url);

  // Bride QR
  setText("bride-bank-label", wedding.bride_name, "----------");
  setText("bride-bank-name", wedding.bride_bank_name, "----------------");
  setText("bride-bank-number", wedding.bride_bank_number, "------------");
  setText("bride-bank-owner", wedding.bride_bank_owner, "--------------------");
  setAttr("bride-qr-img", "src", getImageUrl(wedding.bride_qr_url));
  applyFocalPoint("bride-qr-img", wedding.image_focal_points?.bride_qr_url);

  // Gói chỉ mở một bên (Free / Cơ bản) chỉ có QR của bên đó (server gỡ thông tin bên kia) → ẩn hẳn thẻ bên kia.
  const openSide = wedding.open_side || wedding.free_side;
  if (openSide) _cxHideGiftSide(openSide === "groom" ? "bride" : "groom");
  // Chủ thiệp tick "Chỉ hiển thị QR của thiệp tương ứng" → thiệp mỗi bên chỉ còn QR bên đó.
  else if (wedding.gift_own_side === true || wedding.gift_own_side === "true")
    _cxHideGiftSide(isGroomSide() ? "bride" : "groom");
}

// Thẻ QR của một bên = tổ tiên cao nhất của ảnh QR bên đó mà KHÔNG chứa ảnh QR bên kia
// (đúng với mọi mẫu, không phụ thuộc markup). Thẻ còn lại được canh giữa, giữ khổ một
// cột theo gap + số cột THẬT của mẫu — chạy lúc #main-card có thể còn display:none nên
// không đo px được, chỉ đọc khai báo CSS. Mẫu muốn thẻ lẻ khổ khác thì khai
// `--cx-gift-solo-w` (thẻ còn lại mang cờ `.cx-gift-solo`).
function _cxHideGiftSide(side) {
  const img = document.getElementById(`${side}-qr-img`);
  const other = document.getElementById(`${side === "groom" ? "bride" : "groom"}-qr-img`);
  if (!img || !other) return;
  let card = img;
  while (card.parentElement && !card.parentElement.contains(other)) card = card.parentElement;
  let keep = other;
  while (keep.parentElement && keep.parentElement !== card.parentElement) keep = keep.parentElement;
  const row = card.parentElement;
  card.style.display = "none";
  if (!row || keep.parentElement !== row) return;
  keep.classList.add("cx-gift-solo");
  const cs = getComputedStyle(row);
  const gap = parseFloat(cs.columnGap) || 0;
  const oneCol = (n) => `calc((100% - ${gap * (n - 1)}px) / ${n})`;
  if (cs.display.includes("grid")) {
    const n = _cxGridCols(cs.gridTemplateColumns);
    if (n < 2) return; // xếp dọc (vd mobile) — bỏ một thẻ là xong
    keep.style.gridColumn = "1 / -1";
    keep.style.justifySelf = "center";
    keep.style.width = `var(--cx-gift-solo-w, ${oneCol(n)})`;
  } else if (cs.display.includes("flex") && !cs.flexDirection.startsWith("column")) {
    row.style.justifyContent = "center";
    keep.style.maxWidth = `var(--cx-gift-solo-w, ${oneCol(2)})`;
  }
}

// Số cột của một giá trị grid-template-columns (dạng đã đo "120px 120px" hoặc dạng khai
// "repeat(2, minmax(0, 1fr))") — đếm token cấp cao nhất, repeat(N, …) tính N lần.
function _cxGridCols(tpl) {
  if (!tpl || tpl === "none") return 1;
  let n = 0, depth = 0, tok = "";
  const flush = () => {
    const m = tok.match(/^repeat\(\s*(\d+)/);
    if (tok) n += m ? Number(m[1]) : tok.startsWith("[") ? 0 : 1;
    tok = "";
  };
  for (const ch of tpl) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === " " && depth === 0) flush();
    else tok += ch;
  }
  flush();
  return n;
}

function renderMap(mapEmbedUrl, locationName) {
  // extractMapEmbedUrl đã lọc theo allowlist host → "" là "không có bản đồ hợp lệ",
  // gán vào src/href lúc đó là mở đường cho `javascript:` và iframe lừa đảo.
  const mapEmbed = extractMapEmbedUrl(mapEmbedUrl);

  if (mapEmbed) {
    const iframe = document.getElementById("map-thumbnail-iframe");
    if (iframe) iframe.src = mapEmbed;

    const link = document.getElementById("map-link");
    // iframe nhận link nhúng, nút mở bản đồ nhận link Maps thường.
    if (link) link.href = cxMapOpenUrl(mapEmbed);
  }

  setText("map-location-name", locationName, "------------------------");
}

function _cxMapNorm(v) {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}
function _cxMapAt(d, t) {
  return d ? Date.parse(d + "T" + (t || "00:00")) || 0 : 0;
}

// Một nơi của thiệp: label (nhãn trên thiệp) · url (link nhúng đã lọc) · loc (tên nơi)
// · date/time/lunar (ô gốc, mẫu tự vẽ dùng để in) · at (mốc giờ để xếp).
function _cxPartySpot(w, side, label) {
  const date = w[side + "_party_date"] || "";
  const time = w[side + "_party_time"] || "";
  return {
    label,
    url: extractMapEmbedUrl(w[side + "_party_map_embed_url"]),
    loc: w[side + "_party_location"] || "",
    date,
    time,
    lunar: w[side + "_party_lunar"] || "",
    at: _cxMapAt(date, time),
  };
}

// Lễ của một bên: nhà gái bật vu quy thì là vu quy. Ngày lấy từ ô GỐC — link nhà gái
// đã bị cxVuQuyAsCeremony ghi ngày vu quy đè lên ceremony_date (bản gốc ở cx_ceremony_*).
function _cxCerSpot(w, side) {
  const vuQuy = side === "bride" && cxEnabled(w.vu_quy_enabled);
  const orig = w.cx_ceremony_date !== undefined;
  const cerDate = orig ? w.cx_ceremony_date : w.ceremony_date;
  const date = (vuQuy ? w.vu_quy_date || cerDate : cerDate) || "";
  const time = (vuQuy ? w.vu_quy_time : w.ceremony_time) || "";
  return {
    label: vuQuy ? "Lễ Vu Quy" : w.ceremony_name || "Lễ Thành Hôn",
    url: extractMapEmbedUrl(vuQuy ? w.vu_quy_map_embed_url : w.ceremony_map_embed_url),
    loc: (vuQuy ? w.vu_quy_location : w.ceremony_location) || "",
    date,
    time,
    lunar: (vuQuy && w.vu_quy_date ? w.vu_quy_lunar : orig ? w.cx_ceremony_lunar : w.ceremony_lunar) || "",
    at: _cxMapAt(date, time),
  };
}

function _cxSameSpot(a, b) {
  const loc = _cxMapNorm(a.loc);
  return (!!a.url && a.url === b.url) || (!!loc && loc === _cxMapNorm(b.loc));
}

// Các nơi khách của MỘT bên được mời tới: tiệc bên đó + lễ (nhà gái bật vu quy thì
// là vu quy), lễ và tiệc trùng nơi thì một. partyLabel = nhãn của tiệc; mergedLabel
// (nếu có) = nhãn của nơi lễ và tiệc trùng nhau.
function _cxSideSpots(w, side, partyLabel, mergedLabel) {
  const party = _cxPartySpot(w, side, partyLabel);
  const cer = _cxCerSpot(w, side);
  const norm = _cxMapNorm;
  const same =
    cer.url === party.url || (norm(cer.loc) && norm(cer.loc) === norm(party.loc));

  // Thật sự cùng một nơi (không tính trường hợp cả hai chưa ghim bản đồ).
  const merged = _cxSameSpot(cer, party);
  const relabel = (s) => (merged && mergedLabel ? { ...s, label: mergedLabel } : s);

  // Tắt mục Tiệc thì chỉ còn nơi làm lễ — khách không được mời tới tiệc.
  if (!cxEnabled(w.enable_party)) return [cer];
  if (cer.url && same && !party.url) return [relabel(cer)];
  if (cer.url && !same)
    return !party.url && !norm(party.loc) ? [cer]
      : party.at && cer.at && party.at < cer.at ? [party, cer] : [cer, party];
  return [relabel(party)];
}

// Chế độ "bản đồ cả hai bên" (weddings.map_both_sides): nơi của bên đang xem đứng
// trước rồi tới bên kia; bỏ nơi trùng (cùng link bản đồ hoặc cùng tên) và nơi trống.
// Lễ và tiệc của một nhà trùng nơi thì gộp một, nhãn "Nhà trai"/"Nhà gái".
// Tiệc báo hỷ: cxPartyOnly đã đổi tiệc bên đang xem thành "lễ" + tắt mục Tiệc, nên
// lấy thẳng tiệc của hai nhà từ cột gốc.
function _cxBothSpots(w, side) {
  const other = side === "groom" ? "bride" : "groom";
  const house = (s) => (s === "groom" ? "Nhà trai" : "Nhà gái");
  const partyOnly = w.enable_ceremony === false || w.enable_ceremony === "false";
  const all = partyOnly
    ? [_cxPartySpot(w, side, house(side)), _cxPartySpot(w, other, house(other))]
    : [
        ..._cxSideSpots(w, side, `Tiệc cưới ${house(side).toLowerCase()}`, house(side)),
        ..._cxSideSpots(w, other, `Tiệc cưới ${house(other).toLowerCase()}`, house(other)),
      ];
  const out = [];
  all.forEach((s) => {
    if (!s.url && !_cxMapNorm(s.loc)) return;
    if (!out.some((o) => _cxSameSpot(s, o))) out.push(s);
  });
  return out.length ? out : _cxSideSpots(w, side, "Tiệc cưới");
}

function cxMapBothSides(w) {
  return w?.map_both_sides === true || w?.map_both_sides === "true";
}

// Cho mẫu TỰ VẼ địa điểm (không qua renderVenueMaps): các nơi của nhà bên kia mà thiệp
// bên đang xem chưa có, theo đúng luật gộp của _cxBothSpots. Tắt map_both_sides → [].
// Mẫu vẽ thêm mỗi nơi một thẻ (label · ngày giờ · loc · nút bản đồ theo url).
function cxOtherSideSpots(w, side) {
  if (!cxMapBothSides(w)) return [];
  const partyOnly = w.enable_ceremony === false || w.enable_ceremony === "false";
  // Nơi bên đang xem đã tự vẽ: lễ (tiệc báo hỷ thì cxPartyOnly đã đặt tiệc vào đây) + tiệc.
  const own = [partyOnly ? _cxPartySpot(w, side, "") : _cxCerSpot(w, side)];
  if (!partyOnly && cxEnabled(w.enable_party)) own.push(_cxPartySpot(w, side, ""));
  return _cxBothSpots(w, side).filter(
    (s) => (s.url || _cxMapNorm(s.loc)) && !own.some((o) => _cxSameSpot(s, o)),
  );
}

// Mục Địa điểm: các nơi của bên đang xem (_cxSideSpots), hoặc của cả hai bên khi chủ
// thiệp bật map_both_sides. Một nơi thì một bản đồ như cũ; nhiều nơi thì nhân cặp
// #map-location-name + #map-link thành bản đồ thứ hai, thứ ba…, xếp theo giờ, mỗi bản
// đồ một nhãn. Mọi mẫu để #map-link CUỐI mục và cả hai có id, nên chèn quanh chúng
// không làm lệch selector :nth-child của text_overrides.
// Phần tử nào trong mục mang data-cx-map-dual thì đổi sang chữ đó khi có từ hai bản đồ.
// Bản sao mang id đuôi "-2", "-3"…: theme.css nhắm theo id thì phải khai thêm các id
// đó; mục mang cờ .cx-map-dual để mẫu nào chật chỗ tự thu gọn các bản đồ.
function renderVenueMaps(w, side) {
  const section = document.getElementById("section-map");
  section?.querySelectorAll("[data-cx-map2]").forEach((n) => n.remove());

  const spots = cxMapBothSides(w) ? _cxBothSpots(w, side) : _cxSideSpots(w, side, "Tiệc cưới");

  const main = spots[0];
  renderMap(main.url, main.loc);
  cxToggle("map-thumbnail-iframe", !!main.url);
  cxToggle("map-placeholder", !main.url);
  const link = document.getElementById("map-link");
  link?.classList.toggle("pointer-events-none", !main.url);

  const dual = spots.length > 1;
  section?.classList.toggle("cx-map-dual", dual);
  section?.querySelectorAll("[data-cx-map-dual]").forEach((el) => {
    if (el.dataset.cxMapOne === undefined) el.dataset.cxMapOne = el.textContent;
    el.textContent = dual ? el.dataset.cxMapDual : el.dataset.cxMapOne;
  });
  const name = document.getElementById("map-location-name");
  if (!dual || !link || !name) return false;

  const tag = (text) => {
    const t = document.createElement("div");
    t.className = "cx-map-tag";
    t.dataset.cxMap2 = "";
    t.textContent = text;
    return t;
  };
  // Bản sao: đổi id (thêm đuôi "-2", "-3"…) cho khỏi trùng, bỏ lớp hiệu ứng cuộn —
  // observer của theme-boot chỉ theo dõi bản gốc nên bản sao mang "reveal" sẽ tàng hình mãi.
  const copy = (el, suf) => {
    const c = el.cloneNode(true);
    c.dataset.cxMap2 = "";
    [c, ...c.querySelectorAll("*")].forEach((n) => {
      if (n.id) n.id += suf;
      n.classList.remove("reveal", "from-bottom", "from-left", "from-right");
    });
    return c;
  };
  name.before(tag(main.label));
  let last = link;
  spots.slice(1).forEach((spot, i) => {
    const suf = "-" + (i + 2);
    const name2 = copy(name, suf);
    name2.textContent = spot.loc || "------------------------";
    const link2 = copy(link, suf);
    link2.classList.toggle("pointer-events-none", !spot.url);
    link2.href = cxMapOpenUrl(spot.url) || "#";
    const frame2 = link2.querySelector("iframe");
    if (frame2) {
      frame2.src = spot.url || "about:blank";
      frame2.classList.toggle("hidden", !spot.url);
    }
    link2.querySelector("#map-placeholder" + suf)?.classList.toggle("hidden", !!spot.url);
    const tag2 = tag(spot.label);
    tag2.classList.add("cx-map-tag-next");
    last.after(tag2, name2, link2);
    last = link2;
  });
  return true;
}

// Cặp tên theo bên đang xem: thiệp nhà gái tên cô dâu đứng TRƯỚC, nhà trai ngược lại.
// Dùng cho chữ ghép sẵn ("A & B", chữ lồng). Trả [trước, sau].
function cxCouple(groomVal, brideVal) {
  return isGroomSide() ? [groomVal, brideVal] : [brideVal, groomVal];
}

// Xếp lại một CẶP ô tên đã điền (gọi SAU setText) để tên của bên đang xem đứng trước.
// KHÔNG đổi thứ tự DOM (selector :nth-child của text_overrides sẽ lệch): hai khối
// chỉ chứa chữ tên ("A & B") thì tráo chữ; tên đi kèm nhãn/ảnh (mỗi tên một
// khối) thì tráo `order` của hai khối — cha phải là flex/grid. Gọi lại lần hai không đổi gì.
// Ô tên chuẩn (cover-*-name, couple-names-*, invite-*) theme-boot.js tự xếp; mẫu có
// cặp ô riêng thì tự gọi trong renderWedding.
function cxCoupleOrder(groomId, brideId) {
  const g = document.getElementById(groomId);
  const b = document.getElementById(brideId);
  if (!g || !b || g === b || g.hasAttribute("data-cx-couple")) return;
  g.setAttribute("data-cx-couple", "");
  let p = g.parentElement;
  while (p && !p.contains(b)) p = p.parentElement;
  if (!p) return;
  const branch = (el) => {
    while (el.parentElement !== p) el = el.parentElement;
    return el;
  };
  const gb = branch(g);
  const bb = branch(b);
  const cs = getComputedStyle(p);
  const flex = /flex|grid/.test(cs.display);
  const reversed = flex && /reverse/.test(cs.flexDirection);
  const groomFirst =
    !!(gb.compareDocumentPosition(bb) & Node.DOCUMENT_POSITION_FOLLOWING) !== reversed;
  if (groomFirst === isGroomSide()) return;
  // Khối chỉ chứa đúng cái tên (cùng lắm thêm dấu "&") → tráo chữ là đủ, giữ nguyên bố cục.
  const strip = (s) => s.replace(/[\s&+]/g, "");
  const bare = (br, el) => !br.querySelector("img") && strip(br.textContent) === strip(el.textContent);
  if (bare(gb, g) && bare(bb, b)) {
    const t = g.textContent;
    g.textContent = b.textContent;
    b.textContent = t;
    return;
  }
  // Khối tên là cả một mục/thân thiệp thì để yên: order ở đó do khối văn bản/lời chúc giữ.
  if (!flex || p.id === "main-card" || gb.tagName === "SECTION") return;
  const kids = [...p.children];
  kids.forEach((k, i) => {
    if (!k.style.order) k.style.order = String(i);
  });
  const o = gb.style.order;
  gb.style.order = bb.style.order;
  bb.style.order = o;
}

function renderCover(wedding) {
  const coverBgImg = document.getElementById("cover-bg-img");
  if (coverBgImg) {
    setAttr("cover-bg-img", "src", getImageUrl(wedding.cover_image_url));
    applyFocalPoint(
      "cover-bg-img",
      wedding.image_focal_points?.cover_image_url,
    );
  }

  setText("cover-groom-name", wedding.groom_name, "----------");
  setText("cover-bride-name", wedding.bride_name, "----------");
}

function renderHero(wedding, useRing = true) {
  if (useRing && typeof setImageWithRing === "function") {
    setImageWithRing("main-photo", wedding.cover_image_url);
  } else {
    setAttr("main-photo", "src", getImageUrl(wedding.cover_image_url));
  }
  applyFocalPoint("main-photo", wedding.image_focal_points?.cover_image_url);

  setText("couple-names-groom", wedding.groom_name, "----------");
  setText("couple-names-bride", wedding.bride_name, "----------");
}

function renderStoryQuote(quote) {
  if (quote) setText("story-quote", `"${quote}"`);
}

function renderLoveStory(events) {
  const section = document.getElementById("love-story");
  if (!section) return;
  if (!Array.isArray(events) || events.length === 0) {
    section.style.display = "none";
    return;
  }
  section.style.display = "";
  const list = document.getElementById("love-story-list");
  if (!list) return;
  list.innerHTML = events
    .map((ev, i) => {
      const imgSrc = ev.image_url ? cxImgSrc(ev.image_url) : null;
      const pbClass = i === events.length - 1 ? "pb-1" : "pb-5";
      const focalStyle = ev.focal_point
        ? ` style="object-position:${cxFocal(ev.focal_point)}"`
        : "";
      return `
    <div class="relative pl-[14px] ${pbClass} text-left">
      ${CX_TL_DOT}
      ${ev.date ? `<div class="text-[0.7rem] font-bold tracking-[0.06em] mb-0.5 cx-ac">${escapeHtml(ev.date)}</div>` : ""}
      ${ev.title ? `<div class="text-[0.95rem] font-semibold font-cormorant mb-1 cx-hd">${escapeHtml(ev.title)}</div>` : ""}
      ${ev.content ? `<div class="text-[0.82rem] leading-[1.65] cx-hd${imgSrc ? " mb-2" : ""}">${escapeHtml(ev.content)}</div>` : ""}
      ${imgSrc ? `<img src="${cxImgSrc(imgSrc)}" alt=""${focalStyle} class="w-full max-w-[280px] rounded-[10px] object-cover aspect-video" loading="lazy" />` : ""}
    </div>`;
    })
    .join("");
}

/**
 * Sắp xếp các NHÓM lịch trình — dùng chung cho mọi mẫu, kể cả mẫu tự vẽ kiểu khác
 * (chỉ phần sort, markup vẫn của mẫu). Nhận `[{date, items}]`, trả bản đã xếp:
 * nhóm tăng dần theo `date` (ISO yyyy-mm-dd, nhóm không có ngày xuống cuối; cùng
 * ngày thì nhóm có mốc sớm hơn đứng trước), trong nhóm tăng dần theo `time`.
 * Nhóm rỗng bị bỏ. Mốc thiếu giờ luôn xuống cuối nhóm.
 * Lịch trình kiểu NGÀY (mốc mang cx_day/cx_date, cxTimelineForSide ở wedding-helper.js)
 * bỏ hai nhóm lễ/tiệc mẫu truyền vào, gom lại theo đúng ngày khách đã khai.
 */
function cxSortTimelineGroups(groups) {
  const _t = (v) => String(v || "").trim();
  const all = groups.flatMap((g) => (Array.isArray(g.items) ? g.items : []));
  if (all.some((i) => i && i.cx_date !== undefined)) {
    const days = new Map();
    all.forEach((i) => {
      const k = `${_t(i.cx_date)}|${_t(i.cx_day)}`;
      if (!days.has(k)) days.set(k, { label: _t(i.cx_day), date: _t(i.cx_date), items: [] });
      days.get(k).items.push(i);
    });
    groups = [...days.values()];
  }
  const byTime = (arr) =>
    [...arr].sort((a, b) => {
      const x = _t(a.time), y = _t(b.time);
      return !x ? 1 : !y ? -1 : x.localeCompare(y);
    });
  return groups
    .filter((g) => Array.isArray(g.items) && g.items.length)
    .map((g) => ({ ...g, items: byTime(g.items) }))
    .sort((a, b) => {
      const da = _t(a.date), db = _t(b.date);
      if (da !== db) return !da ? 1 : !db ? -1 : da.localeCompare(db);
      const ta = _t(a.items[0]?.time), tb = _t(b.items[0]?.time);
      return !ta ? 1 : !tb ? -1 : ta.localeCompare(tb);
    });
}

/**
 * Dòng thời gian ngày cưới. `side` = "groom" | "bride" — mục type "party" chỉ
 * hiện cho nhà trai, "bride-party" chỉ hiện cho nhà gái, "ceremony" hiện cả hai.
 * Vẽ vào #timeline-list-render, gom theo hai nhóm Tiệc Cưới / lễ chính.
 */
function renderTimeline(items, side, partyDate, ceremonyDate, ceremonyName) {
  const list = document.getElementById("timeline-list-render");
  if (!list) return;
  list.innerHTML = "";
  if (!Array.isArray(items) || items.length === 0) return;

  const relevant = items.filter((item) => {
    const t = item.type || "ceremony";
    if (t === "ceremony") return true;
    if (side === "groom" && t === "party") return true;
    if (side === "bride" && t === "bride-party") return true;
    return false;
  });
  if (relevant.length === 0) return;

  const groups = cxSortTimelineGroups([
    {
      label: "Tiệc Cưới",
      date: partyDate,
      items: relevant.filter((i) => (i.type || "ceremony") !== "ceremony"),
    },
    {
      label: ceremonyName || "Lễ Thành Hôn",
      date: ceremonyDate,
      items: relevant.filter((i) => (i.type || "ceremony") === "ceremony"),
    },
  ]);

  const _fmtDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      return new Date(dateStr + "T00:00:00").toLocaleDateString("vi-VN", {
        weekday: "short",
        day: "numeric",
        month: "numeric",
        year: "numeric",
      });
    } catch (e) {
      return dateStr;
    }
  };

  function _renderGroup(label, dateStr, groupItems) {
    if (!groupItems.length) return "";
    const dateLabel = _fmtDate(dateStr);
    const rows = groupItems
      .map((item, i) => {
        const pbClass = i === groupItems.length - 1 ? "pb-1" : "pb-4";
        return `
        <div class="relative pl-[14px] ${pbClass} text-left">
          ${CX_TL_DOT}
          <div class="text-[0.7rem] font-bold tracking-[0.06em] mb-0.5 cx-ac">${escapeHtml(item.time || "")}</div>
          <div class="text-[0.95rem] font-cormorant leading-snug cx-hd">${escapeHtml(item.title || "")}</div>
        </div>`;
      })
      .join("");
    return `
      <div class="mb-6 last:mb-0">
        <div class="flex items-center gap-2 mb-3">
          <span class="text-[11px] uppercase tracking-widest font-inter cx-bd">${escapeHtml(label)}</span>
          ${dateLabel ? `<span class="text-[10px] font-inter cx-bd">· ${escapeHtml(dateLabel)}</span>` : ""}
        </div>
        <div class="flex flex-col border-l-2 ml-[5px] border-[rgb(var(--cx-line-rgb))]">
          ${rows}
        </div>
      </div>`;
  }

  list.innerHTML = groups
    .map((g) => _renderGroup(g.label, g.date, g.items))
    .join("");
}

// escapeHtml() dùng chung từ core/utils.js (nạp trước file này ở mọi trang).

function setupMiniCalendar(ceremonyDate, partyDate) {
  if (ceremonyDate && partyDate) {
    const d1 = new Date(ceremonyDate);
    const d2 = new Date(partyDate);
    updateWeddingDates([
      {
        year: d1.getFullYear(),
        month: d1.getMonth() + 1,
        day: d1.getDate(),
      },
      {
        year: d2.getFullYear(),
        month: d2.getMonth() + 1,
        day: d2.getDate(),
      },
    ]);
    renderMiniCalendar();
  }
}

/**
 * Bật trình phát nhạc. `enabled` = cờ enable_music, bỏ trống coi như bật; dữ
 * liệu từ form là chuỗi "true"/"false" nên phải so cả hai kiểu.
 */
function setupMusic(musicUrl, enabled) {
  const musicToggleBtn = document.getElementById("music-toggle");
  const on = enabled !== false && enabled !== "false" && !!musicUrl;

  // Công cụ "Trình phát nhạc" (tab Giao diện) cần biết thiệp có nhạc hay chưa để
  // quyết định vẽ trình phát hay vẽ ô nhắc "chưa có nhạc nền" — mà nó chạy sau
  // renderWedding nên không tự hỏi lại dữ liệu được.
  window.__cxMusicOn = on;

  if (on) {
    initYouTubeMusic(musicUrl);
    if (musicToggleBtn) {
      // Thanh ngang là flex-col; các mẫu gọn (.cx-mw) tự khai display trong CSS
      // nên trả về chuỗi rỗng, ép "flex" là đè mất bố cục của chúng.
      musicToggleBtn.style.display = musicToggleBtn.classList.contains("cx-mw")
        ? ""
        : "flex";
    }
  } else {
    if (musicToggleBtn) {
      musicToggleBtn.style.display = "none";
    }
  }
}

/**
 * Đổ dữ liệu vào khối "tóm tắt thiệp" của trình phát nhạc. Theme đánh dấu ô
 * bằng data-cx-summary (đều không bắt buộc): groom-photo/bride-photo,
 * groom-name/bride-name, event-name, event-date (ngày LỄ, dd.mm.yyyy),
 * event-weekday, event-time, event-location.
 * Ô rỗng nằm trong thẻ [data-cx-summary-row] thì ẩn cả hàng.
 * Đổ cho mọi trình phát đang có trên trang, không riêng cái của theme.
 */
function renderMusicSummary(wedding, opts = {}, scope) {
  if (!wedding) return;
  // Nhớ lại để dựng trình phát muộn vẫn có dữ liệu. Cờ này cũng là câu trả lời
  // cho "theme có cung cấp tóm tắt không?" — theme không gọi thì công cụ bỏ luôn
  // phần kéo xuống thay vì bày ra một khối rỗng.
  if (!scope) window.__cxMusicSummary = { wedding, opts };

  const roots = scope
    ? [scope]
    : Array.from(document.querySelectorAll('[data-cx-music="root"]')).concat(
        Array.from(document.querySelectorAll("#music-toggle")),
      );
  if (!roots.length) return;

  const _all = (role) => {
    const out = [];
    roots.forEach((r) =>
      out.push(...r.querySelectorAll('[data-cx-summary="' + role + '"]')),
    );
    return out;
  };

  const _setText = (role, value) => {
    _all(role).forEach((el) => {
      const row = el.closest("[data-cx-summary-row]");
      if (row) row.classList.toggle("hidden", !value);
      el.textContent = value || "";
    });
  };

  const _setPhoto = (role, filename, focal) => {
    _all(role).forEach((el) => {
      el.src = getImageUrl(filename);
      if (focal && typeof focal.x === "number" && typeof focal.y === "number") {
        el.style.objectPosition = `${focal.x}% ${focal.y}%`;
      }
    });
  };

  const focals = wedding.image_focal_points || {};
  _setPhoto("groom-photo", wedding.groom_image_url, focals.groom_image_url);
  _setPhoto("bride-photo", wedding.bride_image_url, focals.bride_image_url);
  _setText("groom-name", wedding.groom_name);
  _setText("bride-name", wedding.bride_name);

  _setText("event-name", opts.ceremonyName || wedding.ceremony_name || "");
  _setText("event-time", opts.ceremonyTime || wedding.ceremony_time || "");
  _setText(
    "event-location",
    opts.ceremonyLocation || wedding.ceremony_location || "",
  );

  const date = wedding.ceremony_date;
  if (date) {
    const d = new Date(date);
    _setText(
      "event-date",
      `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`,
    );
    _setText("event-weekday", WEEKDAYS[d.getDay()]);
  } else {
    _setText("event-date", "");
    _setText("event-weekday", "");
  }
}

// Make functions global
window.WEEKDAYS = WEEKDAYS;
window.renderCeremonyDate = renderCeremonyDate;
window.renderPartyDate = renderPartyDate;
window.renderCoupleInfo = renderCoupleInfo;
window.renderQRCodes = renderQRCodes;
window.renderMap = renderMap;
window.cxCouple = cxCouple;
window.cxCoupleOrder = cxCoupleOrder;
window.renderCover = renderCover;
window.renderHero = renderHero;
window.renderStoryQuote = renderStoryQuote;
window.renderLoveStory = renderLoveStory;
window.renderTimeline = renderTimeline;
window.cxSortTimelineGroups = cxSortTimelineGroups;
window.setupMiniCalendar = setupMiniCalendar;
window.setupMusic = setupMusic;
window.renderMusicSummary = renderMusicSummary;
// Đổ lại tóm tắt cho một trình phát vừa được dựng thêm (công cụ ở tab Giao diện).
window.replayMusicSummary = function (scope) {
  const a = window.__cxMusicSummary;
  if (a && scope) renderMusicSummary(a.wedding, a.opts, scope);
};
