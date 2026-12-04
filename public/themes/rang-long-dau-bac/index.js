// Răng Long Đầu Bạc — nền trắng, đỏ rượu + tím loa kèn; chữ in Noto Serif Display + chữ viết tay PinyonScript.
// Bìa phong bì niêm chữ lồng, ảnh bìa tràn màn, phong bì mở nắp kèm hai polaroid, đếm ngược, thẻ lễ/tiệc khung
// hoa văn, album hai cột, chân thiệp đỏ rượu. Không có Lịch trình và Chuyện tình. Hoa vẽ SVG ngay trong file này.

(function () {
  window.CX_THEME = {
    id: "rang-long-dau-bac",
    wishesMode: "card",
    giftBox: "none",
    music: { variant: "mini", chrome: "fixed-corner", art: "none" },

    // Bộ màu MẶC ĐỊNH của mẫu — bản khai máy đọc được của đúng những giá trị
    // :root trong theme.css (nguồn sự thật). Trang Thiết lập đọc nó để hiện mục
    // "Mặc định"; theme_setting.palette ghi đè lên trên lúc chạy.
    // Sinh lại bằng: node scripts/check-theme-palette.mjs --write
    palette: {
      heading: "#4a3b42",
      body: "#6f6469",
      accent: "#5c1526",
      accent_soft: "#d9c4cb",
      on_accent: "#ffffff",
      on_image: "#ffffff",
      on_lightbox: "#ffffff",
      card_bg: "#ffffff",
      page_bg: "#ede9eb",
      surface: "#f6f4f5",
      band: "#faf8f9",
      panel: "#ffffff",
      panel_warm: "#f3eff1",
      cover: "#f7f5f6",
      cover_mid: "#efebed",
      cover_veil: "#efebed",
      lightbox_bg: "#000000",
      line: "#cfc6ca",
      shadow: "#2a1a20",
      scrim: "#000000",
      deco: "#4b1e4f",
      deco_soft: "#8c6a98",
      deco_2: "#fbfaf7",
      deco_2_soft: "#7f9150",
      shine_from: "#5c1526",
      shine_mid: "#8c6a98",
      shine_to: "#f6f4f5",
    },

    swatches: ["#5c1526", "#4a3b42", "#6f6469", "#4b1e4f", "#8c6a98", "#d9c4cb", "#cfc6ca", "#f6f4f5", "#ffffff"],

    wishes: { bubble: "surface", text: "body", accent: "accent", btn: "accent" },

    // Hiệu ứng cuộn do _motion() của mẫu lo; selector rỗng = tắt hiện dần theo mục của theme-boot.
    reveal: ["#rl-no-reveal"],

    skipSteps: ["timeline", "love_story"],
    loveStory: "short",
    onOpen: () => document.getElementById("section-hero")?.classList.add("is-on"),
  };

  const _isGroom = isGroomSide();
  const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  function renderWedding(w) {
    if (!w || !w.is_active) return;
    const side = _isGroom ? "groom" : "bride";
    const gallery = (w.gallery_images || []).filter(Boolean);
    const gfp = w.image_focal_points?.gallery_images || {};

    // Ảnh màn đầu nhận src TRƯỚC setupMusic (YouTube API đi sau).
    renderCover(w);
    renderHero(w, false);
    setText("rl-cover-date", _dmy(w.ceremony_date), "--.--.----");
    setText("rl-hero-date", _dmy(w.ceremony_date), "--.--.----");
    _monogram(w);
    _setPhoto("rl-cv-photo", gallery[0], gfp, w);
    setupMusic(w.music_url, w.enable_music);

    // --- Phong bì + đếm ngược + ảnh tràn khổ ---
    _setPhoto("rl-env-photo-1", gallery[0], gfp, w);
    _setPhoto("rl-env-photo-2", gallery[1] || gallery[0], gfp, w);
    _setPhoto("rl-save-photo", gallery[2] || gallery[0], gfp, w);

    // --- Lời mời + gia đình ---
    setText("invite-groom", w.groom_name, "----------");
    setText("invite-bride", w.bride_name, "----------");
    renderCoupleInfo(w);
    cxToggle("section-family", cxEnabled(w.enable_family));
    cxCoupleOrder("groom-father", "bride-father");

    // --- Lễ: nhà gái bật Vu Quy thì thay tên lễ + giờ + nơi ---
    const isVuQuy = !_isGroom && cxEnabled(w.vu_quy_enabled);
    const ceremonyName = isVuQuy ? "Lễ Vu Quy" : w.ceremony_name || "Lễ Thành Hôn";
    const ceremonyTime = isVuQuy ? w.vu_quy_time : w.ceremony_time;
    const ceremonyLoc = isVuQuy ? w.vu_quy_location : w.ceremony_location || "";
    setText("ceremony-event-name", ceremonyName);
    renderCeremonyDate(w.ceremony_date, ceremonyTime, "");
    setText("rl-cer-date", _dmy(w.ceremony_date), "--.--.----");
    setText("invite-lunar", w.ceremony_lunar ? `(${w.ceremony_lunar})` : "");
    cxToggle("invite-lunar", !!w.ceremony_lunar);
    _renderPlace(ceremonyLoc, "rl-cer-venue", "ceremony-location-text", "ceremony-location-wrap");
    _mapButton("rl-cer-map", isVuQuy ? w.vu_quy_map_embed_url : w.ceremony_map_embed_url);
    _countdown(w.ceremony_date, ceremonyTime);

    renderMusicSummary(w, { ceremonyName, ceremonyTime, ceremonyLocation: ceremonyLoc });

    // --- Tiệc ---
    const partyDate = w[`${side}_party_date`];
    const partyLunar = w[`${side}_party_lunar`];
    const pd = partyDate ? new Date(partyDate) : null;
    setText("party-time", w[`${side}_party_time`], "--:--");
    setText("party-weekday", pd && !isNaN(pd) ? WEEKDAYS[pd.getDay()] : "", "------");
    setText("rl-party-date", _dmy(partyDate), "--.--.----");
    setText("party-lunar", partyLunar ? `(${partyLunar})` : "");
    cxToggle("party-lunar", !!partyLunar);
    _renderPlace(w[`${side}_party_location`], "rl-party-venue", "party-location", "rl-party-loc-wrap");
    _mapButton("rl-party-map", w[`${side}_party_map_embed_url`]);
    cxToggle("section-party", cxEnabled(w.enable_party));
    _renderOtherSide(w, side);

    // --- Album ---
    if (cxEnabled(w.enable_photos)) renderGallery(w.gallery_images, gfp);
    else cxToggle("section-photos", false);

    // --- Xác nhận tham dự + nút tới quà mừng ---
    const giftOn = cxEnabled(w.enable_gift);
    const rsvp = document.getElementById("rsvp-section");
    if (rsvp) rsvp.style.display = cxEnabled(w.rsvp_enabled) ? "flex" : "none";
    if (w.rsvp_message) setText("rsvp-custom-message", w.rsvp_message);
    cxToggle("rl-gift-cta", giftOn);
    // theme-boot giấu khối xác nhận với khách vãn lai SAU renderWedding → xét lại ở nhịp sau.
    setTimeout(() => {
      const box = document.querySelector(".rl-rsvp-box");
      const rsvpOn = rsvp && rsvp.style.display !== "none" && !box?.classList.contains("hidden");
      cxToggle("section-rsvp", !!rsvpOn || giftOn);
    });

    // --- Quà mừng cưới ---
    renderQRCodes(w);
    cxToggle("section-gift", giftOn);
    // QR chỉ lộ khi khách bấm nút quà; khung xem của trang Thiết lập (bỏ qua bìa) thì mở sẵn để chủ thiệp thấy.
    _giftOpen(_cxSkipCover());

    // --- Lời cảm ơn ---
    const [fa, fb] = cxCouple(w.groom_name, w.bride_name);
    setText("rl-foot-groom", fa, "----------");
    setText("rl-foot-bride", fb, "----------");
    setText("rl-foot-date", _dmy(w.ceremony_date), "--.--.----");
    if (w.footer_text) setText("footer-text", w.footer_text);
    cxToggle("section-footer", cxEnabled(w.enable_footer));

    _motion();
  }

  window.renderWedding = renderWedding;

  // Bấm bìa: nhạc mượn NGAY cú chạm này (iOS chỉ cho phát khi có cú chạm), rồi chạy cảnh nắp lật,
  // ảnh rút ra khỏi phong bì; xong mới openInvitation() (gọi lại không bật nhạc lần hai).
  const _OPEN_MS = 1700;
  let _opening = false;
  window.rlOpenCover = function (cover) {
    // Tab "Ảnh bìa" của trang Thiết lập: bìa đứng yên để chỉnh, bấm không được mở.
    if (_opening || (typeof _cxCoverEditing !== "undefined" && _cxCoverEditing)) return;
    _opening = true;
    window.cxMusicOnOpen?.();
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return window.openInvitation();
    cover.classList.add("is-opening");
    setTimeout(() => window.openInvitation(), _OPEN_MS);
  };

  // Nút "Gửi quà mừng cưới": bấm lần đầu mở mục QR (ngay chỗ cũ) rồi cuộn tới, bấm lại thì gấp vào.
  function _giftOpen(on) {
    document.getElementById("section-gift")?.classList.toggle("is-closed", !on);
    document.getElementById("rl-gift-cta")?.setAttribute("aria-expanded", String(on));
  }
  window.rlGoGift = function () {
    const sec = document.getElementById("section-gift");
    if (!sec) return;
    const open = sec.classList.contains("is-closed");
    _giftOpen(open);
    if (open) requestAnimationFrame(() => sec.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // Xác nhận tham dự qua helper chung, rồi đổi lời cảm ơn của helper sang xưng "mình / tụi mình" — "bạn" cho hợp giọng mẫu.
  const _RL_ATTEND_MSG = {
    "Cảm ơn bạn! Chúng tôi rất mong được gặp bạn 🌸": "Cảm ơn bạn! Tụi mình rất mong được gặp bạn 🌸",
    "Cảm ơn bạn đã phản hồi. Chúc bạn nhiều sức khỏe!": "Cảm ơn bạn đã báo cho tụi mình. Chúc bạn thật nhiều sức khỏe!",
  };
  window.rlAttend = async function (yes) {
    await confirmAttend(yes);
    const m = document.getElementById("attend-msg");
    if (m && _RL_ATTEND_MSG[m.textContent]) m.textContent = _RL_ATTEND_MSG[m.textContent];
  };

  // Đếm ngược tới giờ lễ; qua giờ thì đứng ở 00. Một đồng hồ duy nhất dù renderWedding chạy lại.
  let _cdTimer = 0;
  function _countdown(dateStr, timeStr) {
    clearInterval(_cdTimer);
    const d = dateStr ? new Date(`${String(dateStr).slice(0, 10)}T${/^\d{1,2}:\d{2}/.test(timeStr || "") ? timeStr.padStart(5, "0").slice(0, 5) : "00:00"}:00`) : null;
    if (!d || isNaN(d)) {
      cxToggle("section-countdown", false);
      return;
    }
    cxToggle("section-countdown", true);
    const p = (n) => String(n).padStart(2, "0");
    const tick = () => {
      let s = Math.max(0, Math.floor((d - Date.now()) / 1000));
      const days = Math.floor(s / 86400);
      s %= 86400;
      setText("rl-cd-d", p(days));
      setText("rl-cd-h", p(Math.floor(s / 3600)));
      setText("rl-cd-m", p(Math.floor((s % 3600) / 60)));
      setText("rl-cd-s", p(s % 60));
    };
    tick();
    _cdTimer = setInterval(tick, 1000);
  }

  // Hiệu ứng khi cuộn tới: chữ hiện dần từ nhoè sang nét ("blur"), khối/ảnh trồi lên ("rise"),
  // ảnh album nở ra ("zoom"); phong bì thì gắn is-on để hai polaroid rút lên khỏi túi.
  // Phần tử vào khung nhìn cùng lượt chạy nối tiếp theo thứ tự trên thiệp.
  const _MOTION = [
    [
      "blur",
      ".rl-count-title, .rl-invite-lead, .rl-side-label, .rl-parent, .rl-ev-name, .rl-ev-time, .rl-ev-date, .rl-ev-lunar, " +
        ".rl-ev-venue, .rl-ev-addr, .rl-album-title, .rl-album-lead, .rl-rsvp-lead, .rl-gift-title, .rl-foot-names, .rl-foot-date, " +
        ".rl-foot-text, .rl-foot-thanks",
    ],
    // Hai nút xác nhận KHÔNG vào đây: theme-boot gắn .btn-idle (animation lặp vô hạn) lên chúng.
    ["rise", ".rl-count-cell, .rl-duo-card, .rl-card, .rl-ev-map, #rl-gift-cta, .rl-gift-card, .rl-foot-calla"],
    ["zoom", "#gallery-grid .rl-gal, #section-save"],
    ["on", ".rl-env"],
  ];
  let _motionOn = false;
  function _motion() {
    if (_motionOn || typeof IntersectionObserver !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      document.querySelectorAll("#main-card .rl-env").forEach((el) => el.classList.add("is-on"));
      return;
    }
    _motionOn = true;
    const kindOf = new Map();
    _MOTION.forEach(([k, sel]) =>
      document.querySelectorAll(sel.replace(/(^|,\s*)/g, "$1#main-card ")).forEach((el) => kindOf.set(el, k)),
    );
    const wait = new Set(kindOf.keys());
    const run = (list) => {
      list.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      list.forEach((el, n) => {
        if (!wait.delete(el)) return;
        io.unobserve(el);
        el.style.animationDelay = Math.min(n, 8) * 120 + "ms";
        el.classList.add("is-" + kindOf.get(el));
      });
      if (!wait.size) window.removeEventListener("scroll", onScroll);
    };
    const io = new IntersectionObserver(
      (entries) => run(entries.filter((e) => e.isIntersecting && e.boundingClientRect.height).map((e) => e.target)),
      { threshold: 0, rootMargin: "0px 0px -10% 0px" },
    );
    // Lưới đỡ: WebKit có lúc không gọi lại IntersectionObserver → phần tử kẹt ẩn. Mỗi nhịp cuộn
    // quét lại, phần tử nào đã lên tới 90% khung nhìn thì cho chạy.
    let tick = 0;
    const sweep = () => {
      tick = 0;
      const lim = window.innerHeight * 0.9;
      const due = [];
      wait.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height && r.top < lim) due.push(el);
      });
      if (due.length) run(due);
    };
    const onScroll = () => (tick ||= requestAnimationFrame(sweep));
    kindOf.forEach((k, el) => {
      if (k !== "on") el.classList.add("rl-mo");
      io.observe(el);
    });
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Chữ lồng trên phong bì: chữ đầu tiếng cuối (tên gọi) hai người, bên đang xem đứng trước.
  function _monogram(w) {
    const ini = (n) => (String(n || "").trim().split(/\s+/).pop() || "").charAt(0).toUpperCase();
    const [a, b] = cxCouple(ini(w.groom_name), ini(w.bride_name));
    const html = a && b ? `<span>${escapeHtml(a)}</span><span>${escapeHtml(b)}</span>` : "";
    document.querySelectorAll("[data-rl-mono]").forEach((el) => {
      el.innerHTML = _monoRing() + html;
    });
  }

  // Vòng ngọc trai quanh chữ lồng: nét đứt đầu tròn = chuỗi hạt.
  function _monoRing() {
    return (
      '<svg viewBox="0 0 64 80" aria-hidden="true">' +
      '<ellipse class="rl-mono-pearl" cx="32" cy="40" rx="28.5" ry="36.5"/>' +
      '<ellipse class="rl-mono-line" cx="32" cy="40" rx="24.5" ry="32.5"/></svg>'
    );
  }

  // Ảnh lấy từ album; album trống thì dùng ảnh bìa.
  function _setPhoto(id, file, gfp, w) {
    const el = document.getElementById(id);
    if (!el) return;
    const src = file || w.cover_image_url;
    el.src = src ? getImageUrl(src) : PIXEL;
    el.style.objectPosition = cxFocal(file ? gfp[file] : w.image_focal_points?.cover_image_url);
  }

  function _dmy(d) {
    if (!d) return "";
    const t = new Date(d);
    if (isNaN(t)) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(t.getDate())}.${p(t.getMonth() + 1)}.${t.getFullYear()}`;
  }

  // Địa điểm "Tư gia nhà trai — Số 18 …": phần trước dấu gạch thành dòng chữ viết tay
  // "Tại Tư Gia Nhà Trai", phần sau là địa chỉ chữ hoa. Không có dấu gạch thì chỉ có dòng địa chỉ.
  function _placeParts(loc) {
    const s = String(loc || "").trim();
    const m = s.match(/^(.{2,60}?)\s+[—–-]\s+(.+)$/);
    const title = (m ? m[1] : "")
      .toLowerCase()
      .replace(/(^|\s)(\p{L})/gu, (_, sp, c) => sp + c.toUpperCase());
    return {
      s,
      venue: title ? (/^tại\s/i.test(title) ? title : "Tại " + title) : "",
      addr: m ? m[2] : s,
    };
  }

  function _renderPlace(loc, venueId, addrId, wrapId) {
    const p = _placeParts(loc);
    setText(venueId, p.venue);
    cxToggle(venueId, !!p.venue);
    setText(addrId, p.addr);
    cxToggle(wrapId, !!p.s);
  }

  function _mapButton(id, raw) {
    const a = document.getElementById(id);
    if (!a) return;
    const url = extractMapEmbedUrl(raw);
    a.href = url ? cxMapOpenUrl(url) : "#";
    cxToggle(id, !!url);
  }

  // Chủ thiệp bật "bản đồ cả hai bên": thêm thẻ cho từng nơi của nhà bên kia mà thiệp
  // này chưa có (cxOtherSideSpots đã gộp nơi trùng), nối CUỐI .rl-events để không làm
  // lệch :nth-child của text_overrides. Chữ trong thẻ thêm không sửa trực tiếp được.
  function _renderOtherSide(w, side) {
    const box = document.querySelector("#main-card .rl-events");
    if (!box) return;
    box.querySelectorAll("[data-rl-other]").forEach((n) => n.remove());
    cxOtherSideSpots(w, side).forEach((s) => {
      const d = s.date ? new Date(s.date) : null;
      const wd = d && !isNaN(d) ? WEEKDAYS[d.getDay()] : "";
      const p = _placeParts(s.loc);
      const card = document.createElement("section");
      card.className = "rl-card";
      card.dataset.rlOther = "";
      card.innerHTML = `
        <div class="rl-orn" data-rl-orn></div>
        <div class="rl-ev-name cx-h rl-caps">${escapeHtml(s.label)}</div>
        ${s.time || wd ? `<div class="rl-ev-time cx-t rl-caps">Vào lúc ${escapeHtml(s.time || "--:--")} - ${escapeHtml(wd || "------")}</div>` : ""}
        ${_dmy(s.date) ? `<div class="rl-ev-date cx-h">${_dmy(s.date)}</div>` : ""}
        ${s.lunar ? `<div class="rl-ev-lunar cx-t rl-caps">(${escapeHtml(s.lunar)})</div>` : ""}
        ${p.venue ? `<div class="rl-ev-venue rl-s cx-h">${escapeHtml(p.venue)}</div>` : ""}
        ${p.s ? `<div class="rl-ev-addr cx-t rl-caps">${escapeHtml(p.addr)}</div>` : ""}
        ${s.url ? `<a class="rl-ev-map cx-t rl-caps" href="${escapeHtml(cxMapOpenUrl(s.url))}" target="_blank" rel="noopener">Xem bản đồ</a>` : ""}`;
      box.appendChild(card);
      _ornament(card.querySelector("[data-rl-orn]"));
    });
  }

  // Album hai cột ảnh đứng; số ảnh lẻ thì tấm cuối nằm giữa. Chỉ số lightbox giữ đúng thứ tự album.
  function renderGallery(images, focalPoints) {
    const grid = document.getElementById("gallery-grid");
    if (!grid) return;
    const urls = images?.length
      ? images.map(getImageUrl)
      : Array(6)
          .fill(null)
          .map(() => createPlaceholderSVG("Chưa có ảnh"));
    lightboxImages.length = 0;
    lightboxImages.push(...urls);
    grid.innerHTML = "";
    urls.forEach((url, i) => {
      const fp = focalPoints?.[images?.[i]];
      const cell = document.createElement("div");
      cell.className = "rl-gal";
      cell.innerHTML = `<img src="${cxImgSrc(url)}" alt="" loading="lazy" style="object-position:${cxFocal(fp)}">`;
      cell.addEventListener("click", () => openLightbox(i));
      grid.appendChild(cell);
    });
  }

  // ── Khung hoa văn của thẻ lễ/tiệc: bốn góc dây leo mảnh, màu qua token --cx-line ──
  function _ornament(el) {
    if (!el) return;
    const corner =
      '<path d="M2 46 C2 20 20 2 46 2"/><path d="M10 46 C10 26 26 10 46 10"/>' +
      '<path d="M18 34 C22 24 28 20 36 18 C30 24 28 30 30 38 C26 34 22 33 18 34 Z" class="rl-orn-leaf"/>' +
      '<circle cx="46" cy="2" r="1.6" class="rl-orn-dot"/><circle cx="2" cy="46" r="1.6" class="rl-orn-dot"/>' +
      '<path d="M46 10 C58 10 66 6 72 2"/><path d="M10 46 C10 58 6 66 2 72"/>';
    const svg = (pos) => `<svg class="rl-orn-c rl-orn-${pos}" viewBox="0 0 74 74" aria-hidden="true">${corner}</svg>`;
    el.innerHTML = svg("tl") + svg("tr") + svg("bl") + svg("br");
  }
  document.querySelectorAll("[data-rl-orn]").forEach(_ornament);

  // ── Hoa trang trí: loa kèn tím, hoa mẫu đơn tím, chùm baby trắng, nụ tím, lá và dây rủ ──
  // Mỗi bố cục đặt tay từng bông (toạ độ viewBox); hạt giống cố định chỉ để rải chấm hoa baby.
  function _rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f = (n) => n.toFixed(1);
  let _gid = 0;

  // Loa kèn: mo hoa hình phễu hẹp ở gốc, miệng loe xiên với mũi nhọn cong ra sau; vẽ ở gốc (0,0) chĩa lên
  // rồi xoay. Mặt trong miệng sáng hơn, họng sẫm, nhuỵ nhô lên giữa.
  function calla(x, y, ang, s, cls = "rl-fcal") {
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang}) scale(${s})">` +
      `<path class="${cls}" d="M0 0 C-5 -8 -9 -22 -10 -34 C-11 -44 -14 -51 -21 -57 C-12 -60 0 -62 13 -70 C9 -61 9 -50 8 -37 C7 -22 5 -8 0 0 Z"/>` +
      `<path class="${cls}-lip" d="M-21 -57 C-12 -52 1 -55 13 -70 C2 -66 -11 -62 -21 -57 Z"/>` +
      `<path class="${cls}-throat" d="M-10 -54 C-6 -50 0 -51 4 -56 C-1 -56 -6 -56 -10 -54 Z"/>` +
      `<path class="rl-fspx" d="M-2 -40 C-3 -46 -3 -51 -2 -56"/></g>`
    );
  }
  // Hoa tròn nhiều cánh (mẫu đơn / hải quỳ tím), nhuỵ sẫm.
  function bloom(x, y, r, rot = 0) {
    let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})">`;
    for (let i = 0; i < 7; i++)
      out += `<ellipse class="rl-fpet" cx="0" cy="${f(-r * 0.55)}" rx="${f(r * 0.5)}" ry="${f(r * 0.6)}" transform="rotate(${i * 51.4})"/>`;
    for (let i = 0; i < 5; i++)
      out += `<ellipse class="rl-fpet2" cx="0" cy="${f(-r * 0.32)}" rx="${f(r * 0.32)}" ry="${f(r * 0.4)}" transform="rotate(${i * 72 + 20})"/>`;
    out += `<circle class="rl-fctr" r="${f(r * 0.26)}"/>`;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      out += `<circle class="rl-fstm" cx="${f(Math.cos(a) * r * 0.3)}" cy="${f(Math.sin(a) * r * 0.3)}" r="${f(r * 0.05)}"/>`;
    }
    return out + "</g>";
  }
  // Chùm hoa baby trắng: cuống mảnh tỏa ra, đầu cuống là cụm chấm trắng.
  function sprig(x, y, ang, len, seed, n = 5) {
    const r = _rng(seed);
    let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})">`;
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1 || 1)) - 0.5) * 70 + (r() - 0.5) * 16;
      const l = len * (0.6 + r() * 0.4);
      const rad = ((a - 90) * Math.PI) / 180;
      const ex = Math.cos(rad) * l;
      const ey = Math.sin(rad) * l;
      out += `<path class="rl-fstem-thin" d="M0 0 Q${f(ex * 0.4 + (r() - 0.5) * 6)} ${f(ey * 0.6)} ${f(ex)} ${f(ey)}"/>`;
      for (let k = 0; k < 7; k++) {
        const dx = ex + (r() - 0.5) * 12;
        const dy = ey + (r() - 0.5) * 10;
        out += `<circle class="rl-fwh" cx="${f(dx)}" cy="${f(dy)}" r="${f(1.6 + r() * 2)}"/>`;
      }
    }
    return out + "</g>";
  }
  // Nụ tím xếp dọc một cành cong, nhỏ dần về ngọn.
  function spike(x, y, ang, len, n = 9) {
    let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})"><path class="rl-fstem-thin" d="M0 0 Q4 ${f(-len * 0.5)} 0 ${f(-len)}"/>`;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const yy = -len * (0.15 + t * 0.85);
      const s = 3.6 - t * 2.4;
      const side = i % 2 ? 1 : -1;
      out += `<ellipse class="rl-fbud" cx="${f(side * s * 0.8 + 2 * Math.sin(t * 3))}" cy="${f(yy)}" rx="${f(s * 0.75)}" ry="${f(s)}" transform="rotate(${side * 30} ${f(side * s * 0.8)} ${f(yy)})"/>`;
    }
    return out + "</g>";
  }
  function leaf(x, y, ang, len, w = 0.28) {
    const h = len * w;
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})">` +
      `<path class="rl-fleaf" d="M0 0 C${f(h)} ${f(-len * 0.3)} ${f(h * 0.8)} ${f(-len * 0.75)} 0 ${f(-len)} C${f(-h * 0.8)} ${f(-len * 0.75)} ${f(-h)} ${f(-len * 0.3)} 0 0 Z"/>` +
      `<path class="rl-fvein" d="M0 0 L0 ${f(-len * 0.92)}"/></g>`
    );
  }
  // Dây rủ: nét cong mảnh màu lá.
  const strand = (d) => `<path class="rl-fstrand" d="${d}"/>`;
  const stem = (d, cls = "rl-fstem") => `<path class="${cls}" d="${d}"/>`;

  const _ARR = {
    // Góc trên-trái phong bì: loa kèn vươn lên, chùm hoa tím giữa, baby trắng, dây rủ dài xuống dưới.
    corner: {
      vb: "0 0 200 260",
      draw: () =>
        strand("M86 132 C80 170 92 210 84 258") +
        strand("M96 136 C104 178 96 214 108 250") +
        strand("M78 128 C60 160 66 196 52 230") +
        leaf(90, 132, 200, 70, 0.22) +
        leaf(76, 126, 150, 60, 0.3) +
        leaf(104, 128, 40, 52, 0.3) +
        stem("M92 130 C90 100 84 70 70 44") +
        stem("M96 130 C100 96 112 66 128 40") +
        calla(70, 44, -22, 0.95) +
        calla(128, 40, 18, 0.8) +
        spike(84, 122, -40, 58) +
        spike(108, 124, 30, 48, 7) +
        sprig(88, 120, -10, 40, 7, 6) +
        sprig(112, 112, 40, 34, 19, 4) +
        bloom(76, 108, 20, 10) +
        bloom(104, 100, 16, 40) +
        bloom(92, 126, 13, 70) +
        sprig(66, 128, -70, 30, 31, 4),
    },
    // Cạnh phải phong bì: chùm hoa ngang, một loa kèn chĩa xuống.
    side: {
      vb: "0 0 170 200",
      draw: () =>
        strand("M84 110 C96 140 88 168 100 198") +
        leaf(80, 104, 230, 58, 0.26) +
        leaf(96, 100, 120, 50, 0.3) +
        stem("M86 100 C110 116 128 136 136 160") +
        calla(136, 160, 160, 0.78) +
        spike(70, 96, -70, 54, 8) +
        sprig(84, 92, 20, 40, 43, 6) +
        sprig(70, 104, -120, 30, 57, 4) +
        bloom(98, 86, 19, 25) +
        bloom(72, 80, 14, 0) +
        bloom(90, 108, 12, 60) +
        calla(60, 70, -60, 0.6),
    },
    // Chùm nhỏ góc dưới-trái phong bì.
    posy: {
      vb: "0 0 140 140",
      draw: () =>
        leaf(60, 80, 220, 46, 0.3) +
        leaf(66, 82, 140, 40, 0.3) +
        sprig(62, 74, -20, 36, 71, 6) +
        bloom(58, 64, 15, 15) +
        bloom(80, 76, 11, 50) +
        spike(70, 70, 50, 40, 7),
    },
    // Bìa: một cành loa kèn tím nằm chéo, cuống dài vắt qua mép phong bì.
    calla: {
      vb: "0 0 300 170",
      draw: () =>
        stem("M62 70 C110 94 180 122 296 160") +
        stem("M84 58 C134 86 192 114 288 150") +
        leaf(132, 98, 112, 46, 0.16) +
        spike(70, 72, -120, 42, 8) +
        calla(62, 70, -70, 1.25) +
        calla(84, 58, -48, 0.95) +
        sprig(74, 74, -150, 24, 83, 4),
    },
    // Chân thiệp: một cành loa kèn trắng nằm ngang.
    whitecalla: {
      vb: "0 0 200 60",
      draw: () => stem("M8 42 C60 48 110 46 150 34") + leaf(96, 46, 70, 34, 0.2) + calla(150, 34, 66, 0.62, "rl-fcalw"),
    },
  };

  function _flowerSVG(key) {
    const a = _ARR[key];
    if (!a) return "";
    // Gradient mỗi SVG một id riêng: hai SVG trùng id mà bản đầu nằm trong khối đang ẩn (bìa đã mở)
    // thì Chrome tô rỗng bản sau.
    const id = "rlg" + ++_gid;
    const defs =
      `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0.4" y2="0">` +
      `<stop offset="0" class="rl-gs-a"/><stop offset="0.7" class="rl-gs-b"/></linearGradient></defs>`;
    return `<svg viewBox="${a.vb}" aria-hidden="true" style="--rl-cal:url(#${id})">${defs}${a.draw()}</svg>`;
  }

  document.querySelectorAll("[data-rl-flower]").forEach((el) => {
    el.innerHTML = _flowerSVG(el.getAttribute("data-rl-flower"));
  });
})();
