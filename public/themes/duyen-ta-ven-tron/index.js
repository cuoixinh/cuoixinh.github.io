// Duyên Ta Vẹn Tròn — giấy kem, navy + vàng đồng, chữ in Noto Serif + chữ viết tay PinyonScript; phong bì sáp đen, ảnh polaroid,
// ảnh tràn khổ, lịch tháng, thẻ lễ/tiệc kiểu thiệp giấy, album cụm ảnh xen kẽ. Không có Lịch trình và Chuyện tình.
// Hoa cẩm tú cầu trang trí vẽ bằng SVG ngay trong file này (màu qua token --cx-deco*).

(function () {
  window.CX_THEME = {
    id: "duyen-ta-ven-tron",
    wishesMode: "card",
    giftBox: "none",
    music: { variant: "mini", chrome: "fixed-corner", art: "couple" },

    // Bộ màu MẶC ĐỊNH của mẫu — bản khai máy đọc được của đúng những giá trị
    // :root trong theme.css (nguồn sự thật). Trang Thiết lập đọc nó để hiện mục
    // "Mặc định"; theme_setting.palette ghi đè lên trên lúc chạy.
    // Sinh lại bằng: node scripts/check-theme-palette.mjs --write
    palette: {
      heading: "#223050",
      body: "#485268",
      accent: "#2a3a5e",
      accent_soft: "#d6c8a8",
      on_accent: "#ffffff",
      on_image: "#ffffff",
      on_lightbox: "#ffffff",
      card_bg: "#f6f1e8",
      page_bg: "#e6dece",
      surface: "#f0e9db",
      band: "#f5f0e6",
      panel: "#fcf9f3",
      panel_warm: "#eee6d6",
      cover: "#f6f1e8",
      cover_mid: "#eee7da",
      cover_veil: "#eee7da",
      lightbox_bg: "#000000",
      line: "#b8a070",
      shadow: "#302c28",
      scrim: "#000000",
      deco: "#b29254",
      deco_soft: "#e4d6b8",
      deco_2: "#f8f3e8",
      deco_2_soft: "#eae0c8",
      shine_from: "#2a3a5e",
      shine_mid: "#b29254",
      shine_to: "#f0e9db",
    },

    swatches: ["#2a3a5e", "#223050", "#485268", "#b29254", "#d6c8a8", "#f0e9db", "#f6f1e8", "#e4d6b8", "#ffffff"],

    wishes: { bubble: "panel", text: "body", accent: "heading", btn: "accent" },

    // Hiệu ứng cuộn do _motion() của mẫu lo (theo vai trò từng dòng); selector rỗng = tắt hiện dần theo mục.
    reveal: ["#dv-no-reveal"],
    revealItems: ["#gallery-grid .dv-gal"],

    skipSteps: ["timeline", "love_story"],
    loveStory: "short",
    onOpen: null,
  };

  const _isGroom = isGroomSide();

  function renderWedding(w) {
    if (!w || !w.is_active) return;
    const side = _isGroom ? "groom" : "bride";
    const gallery = (w.gallery_images || []).filter(Boolean);
    const gfp = w.image_focal_points?.gallery_images || {};

    // Ảnh màn đầu nhận src TRƯỚC setupMusic (YouTube API đi sau).
    renderCover(w);
    renderHero(w, false);
    _setPhoto("dv-hero-photo-2", gallery[1] || gallery[0], gfp, w);
    setText("dv-hero-date", _dmy(w.ceremony_date), "--.--.----");

    _monogram(w);
    _setPhoto("dv-cv-photo", null, gfp, w);
    setupMusic(w.music_url, w.enable_music);

    // --- Ảnh tràn khổ + lịch ---
    _setPhoto("dv-save-photo", gallery[2] || gallery[0], gfp, w);
    _renderCalendar(w, side);

    // --- Lời mời + gia đình ---
    setText("invite-groom", w.groom_name, "----------");
    setText("invite-bride", w.bride_name, "----------");
    renderCoupleInfo(w);
    cxToggle("section-family", cxEnabled(w.enable_family));

    // --- Lễ: nhà gái bật Vu Quy thì thay tên lễ + giờ + nơi ---
    const isVuQuy = !_isGroom && cxEnabled(w.vu_quy_enabled);
    const ceremonyName = isVuQuy ? "Lễ Vu Quy" : w.ceremony_name || "Lễ Thành Hôn";
    const ceremonyTime = isVuQuy ? w.vu_quy_time : w.ceremony_time;
    const ceremonyLoc = isVuQuy ? w.vu_quy_location : w.ceremony_location || "";
    setText("ceremony-event-name", ceremonyName);
    renderCeremonyDate(w.ceremony_date, ceremonyTime, "");
    setText("dv-cer-date", _dmy(w.ceremony_date), "--.--.----");
    setText("invite-lunar", w.ceremony_lunar ? `(${w.ceremony_lunar})` : "");
    cxToggle("invite-lunar", !!w.ceremony_lunar);
    _renderPlace(ceremonyLoc, "dv-cer-venue", "ceremony-location-text", "ceremony-location-wrap");
    _mapButton("dv-cer-map", isVuQuy ? w.vu_quy_map_embed_url : w.ceremony_map_embed_url);

    renderMusicSummary(w, { ceremonyName, ceremonyTime, ceremonyLocation: ceremonyLoc });

    // --- Tiệc ---
    const partyDate = w[`${side}_party_date`];
    const partyLunar = w[`${side}_party_lunar`];
    const pd = partyDate ? new Date(partyDate) : null;
    setText("party-section-label", "Tiệc Mừng " + ceremonyName);
    setText("party-time", w[`${side}_party_time`], "--:--");
    setText("party-weekday", pd && !isNaN(pd) ? WEEKDAYS[pd.getDay()] : "", "------");
    setText("dv-party-date", _dmy(partyDate), "--.--.----");
    setText("party-lunar", partyLunar ? `(${partyLunar})` : "");
    cxToggle("party-lunar", !!partyLunar);
    _renderPlace(w[`${side}_party_location`], "dv-party-venue", "party-location", "dv-party-loc-wrap");
    _mapButton("dv-party-map", w[`${side}_party_map_embed_url`]);
    cxToggle("section-party", cxEnabled(w.enable_party));
    _renderOtherSide(w, side);

    // --- Album ---
    if (cxEnabled(w.enable_photos)) renderGallery(w.gallery_images, gfp);
    else cxToggle("section-photos", false);

    // --- Xác nhận tham dự ---
    const rsvp = document.getElementById("rsvp-section");
    if (rsvp) rsvp.style.display = cxEnabled(w.rsvp_enabled) ? "flex" : "none";
    if (w.rsvp_message) setText("rsvp-custom-message", w.rsvp_message);
    // theme-boot giấu #rsvp-section với khách vãn lai SAU renderWedding → xét lại ở nhịp sau.
    setTimeout(() => {
      const on = rsvp && rsvp.style.display !== "none";
      cxToggle("section-rsvp", !!on);
    });

    // --- Quà mừng cưới ---
    renderQRCodes(w);
    cxToggle("section-gift", cxEnabled(w.enable_gift));

    // --- Lời cảm ơn: ảnh cuối album ---
    _setPhoto("dv-thanks-photo", gallery[gallery.length - 1], gfp, w);
    if (w.footer_text) setText("footer-text", w.footer_text);
    cxToggle("section-footer", cxEnabled(w.enable_footer));

    _motion();
  }

  window.renderWedding = renderWedding;

  // Bấm bìa: nhạc mượn NGAY cú chạm này (iOS chỉ cho phát khi có cú chạm), rồi chạy cảnh nắp lật,
  // ảnh rút ra khỏi phong bì; xong mới openInvitation() (gọi lại không bật nhạc lần hai).
  const _OPEN_MS = 1900;
  let _opening = false;
  window.dvOpenCover = function (cover) {
    // Tab "Ảnh bìa" của trang Thiết lập: bìa đứng yên để chỉnh, bấm không được mở.
    if (_opening || (typeof _cxCoverEditing !== "undefined" && _cxCoverEditing)) return;
    _opening = true;
    window.cxMusicOnOpen?.();
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return window.openInvitation();
    cover.classList.add("is-opening");
    setTimeout(() => window.openInvitation(), _OPEN_MS);
  };

  // Hiệu ứng khi cuộn tới — chỉ hai kiểu đan xen: dòng chữ in ngắn giãn khoảng cách chữ ("track"),
  // còn lại (chữ viết tay, địa chỉ, đoạn văn, thẻ, ảnh) hiện dần từ dưới lên ("rise"). Dòng "track"
  // mà đang xuống hai dòng thì đổi sang "rise" — giãn chữ làm nó nhảy dòng giữa chừng.
  // Phần tử vào khung nhìn cùng lượt chạy nối tiếp theo thứ tự trên thiệp.
  const _MOTION = [
    ["track", ".dv-hero .dv-kicker, .dv-pair-g, .dv-pair-b, .dv-side-label, .dv-parent, .dv-ev-name, .dv-ev-time, .dv-ev-date, .dv-ev-lunar"],
    [
      "rise",
      ".dv-hero .dv-names, .dv-quote, .dv-title, .dv-cal-title, .dv-invite-lead, .dv-pair-amp, .dv-ev-venue, .dv-ev-addr, " +
        ".dv-rsvp-lead, .dv-thanks-title, #footer-text, #section-save, .dv-cal-grid, .dv-duo, .dv-card, .dv-gift-card, .dv-rsvp-btns",
    ],
  ];
  const _oneLine = (el) => {
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
    return el.offsetHeight <= lh * 1.5;
  };
  let _motionOn = false;
  function _motion() {
    if (_motionOn || typeof IntersectionObserver !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    _motionOn = true;
    const kindOf = new Map();
    _MOTION.forEach(([k, sel]) =>
      document.querySelectorAll(sel.replace(/(^|,\s*)/g, "$1#main-card ")).forEach((el) => kindOf.set(el, k)),
    );
    const wait = new Set(kindOf.keys());
    // Chạy một lượt phần tử (đã sắp theo thứ tự trên thiệp: thẻ trước, chữ bên trong sau), nối tiếp nhau.
    const run = (list) => {
      list.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      list.forEach(({ el }, n) => {
        if (!wait.delete(el)) return;
        io.unobserve(el);
        let k = kindOf.get(el);
        if (k === "track" && !_oneLine(el)) k = "rise";
        el.style.animationDelay = Math.min(n, 8) * 110 + "ms";
        el.classList.add("is-" + k);
      });
      if (!wait.size) window.removeEventListener("scroll", onScroll);
    };
    const io = new IntersectionObserver(
      (entries) =>
        run(
          entries
            .filter((e) => e.isIntersecting && e.boundingClientRect.height)
            .map((e) => ({ el: e.target, r: e.boundingClientRect })),
        ),
      { threshold: 0, rootMargin: "0px 0px -8% 0px" },
    );
    // Lưới đỡ: WebKit (Safari, Chrome iOS) có lúc không gọi lại IntersectionObserver → phần tử kẹt ẩn.
    // Mỗi nhịp cuộn quét lại, phần tử nào đã lên tới 92% khung nhìn thì cho chạy.
    let tick = 0;
    const sweep = () => {
      tick = 0;
      const lim = window.innerHeight * 0.92;
      const due = [];
      wait.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height && r.top < lim) due.push({ el, r });
      });
      if (due.length) run(due);
    };
    const onScroll = () => (tick ||= requestAnimationFrame(sweep));
    kindOf.forEach((_, el) => {
      el.classList.add("dv-mo");
      io.observe(el);
    });
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Chữ lồng trên dấu sáp: chữ đầu của tiếng cuối (tên gọi) hai người, "A&T".
  function _monogram(w) {
    const ini = (n) => (String(n || "").trim().split(/\s+/).pop() || "").charAt(0).toUpperCase();
    const g = ini(w.groom_name);
    const b = ini(w.bride_name);
    const txt = g && b ? (_isGroom ? g + "&" + b : b + "&" + g) : "";
    document.querySelectorAll("[data-dv-mono]").forEach((el) => (el.textContent = txt));
  }

  // Ảnh lấy từ album; album trống thì dùng ảnh bìa.
  function _setPhoto(id, file, gfp, w) {
    const el = document.getElementById(id);
    if (!el) return;
    const src = file || w.cover_image_url;
    if (!src) return;
    el.src = getImageUrl(src);
    el.style.objectPosition = cxFocal(file ? gfp[file] : w.image_focal_points?.cover_image_url);
  }

  function _dmy(d) {
    if (!d) return "";
    const t = new Date(d);
    if (isNaN(t)) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(t.getDate())}.${p(t.getMonth() + 1)}.${t.getFullYear()}`;
  }

  // Địa điểm "Tư gia nhà trai — Số 124 …": phần trước dấu gạch thành dòng chữ viết tay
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

  // Chủ thiệp bật "bản đồ cả hai bên": thêm thẻ cho từng nơi của nhà bên kia mà thiệp
  // này chưa có (cxOtherSideSpots đã gộp nơi trùng), nối CUỐI .dv-events để không làm
  // lệch :nth-child của text_overrides. Chữ trong thẻ thêm không sửa trực tiếp được.
  function _renderOtherSide(w, side) {
    const box = document.querySelector("#main-card .dv-events");
    if (!box) return;
    box.querySelectorAll("[data-dv-other]").forEach((n) => n.remove());
    const pin =
      '<svg class="dv-ev-pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z" /><circle cx="12" cy="9" r="2.6" /></svg>';
    cxOtherSideSpots(w, side).forEach((s) => {
      const d = s.date ? new Date(s.date) : null;
      const wd = d && !isNaN(d) ? WEEKDAYS[d.getDay()] : "";
      const p = _placeParts(s.loc);
      const card = document.createElement("section");
      card.className = "dv-card";
      card.dataset.dvOther = "";
      card.innerHTML = `
        <div class="dv-ev-name cx-h">${escapeHtml(s.label)}</div>
        ${s.time || wd ? `<div class="dv-ev-time cx-t">Vào lúc ${escapeHtml(s.time || "--:--")} - ${escapeHtml(wd || "------")}</div>` : ""}
        ${_dmy(s.date) ? `<div class="dv-ev-date cx-h">${_dmy(s.date)}</div>` : ""}
        ${s.lunar ? `<div class="dv-ev-lunar cx-t">(${escapeHtml(s.lunar)})</div>` : ""}
        ${p.s ? `<div class="dv-loc-wrap">${pin}${p.venue ? `<div class="dv-ev-venue dv-s cx-h">${escapeHtml(p.venue)}</div>` : ""}<div class="dv-ev-addr cx-t">${escapeHtml(p.addr)}</div></div>` : ""}
        ${s.url ? `<a class="dv-ev-map cx-t" href="${escapeHtml(cxMapOpenUrl(s.url))}" target="_blank" rel="noopener">Xem bản đồ</a>` : ""}`;
      box.appendChild(card);
    });
  }

  function _mapButton(id, raw) {
    const a = document.getElementById(id);
    if (!a) return;
    const url = extractMapEmbedUrl(raw);
    a.href = url ? cxMapOpenUrl(url) : "#";
    cxToggle(id, !!url);
  }

  // Lịch tháng cưới, tuần bắt đầu Thứ Hai; ngày lễ khoanh tròn, ngày tiệc (cùng tháng) chấm nhỏ.
  function _renderCalendar(w, side) {
    const box = document.getElementById("mini-calendar");
    const t = w.ceremony_date ? new Date(w.ceremony_date) : null;
    if (!box || !t || isNaN(t)) {
      cxToggle("section-calendar", false);
      return;
    }
    const y = t.getFullYear();
    const m = t.getMonth();
    const party = cxEnabled(w.enable_party) && w[`${side}_party_date`];
    const pd = party ? new Date(party) : null;
    const partyDay =
      pd && !isNaN(pd) && pd.getFullYear() === y && pd.getMonth() === m && pd.getDate() !== t.getDate()
        ? pd.getDate()
        : 0;
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    let cells = "";
    for (let i = 0; i < lead; i++) cells += "<span></span>";
    for (let d = 1; d <= days; d++) {
      const cls = d === t.getDate() ? " is-wed" : d === partyDay ? " is-party" : "";
      cells += `<span class="dv-cal-d${cls}">${d}</span>`;
    }
    const head = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    box.innerHTML =
      `<div class="dv-cal-title dv-s cx-h">Tháng ${String(m + 1).padStart(2, "0")} - ${y}</div>` +
      `<div class="dv-cal-grid dv-cal-head cx-t dv-caps">${head.map((n) => `<span>${n}</span>`).join("")}</div>` +
      `<div class="dv-cal-grid cx-h">${cells}</div>`;
  }

  // Album: chia ảnh thành các khối xen kẽ theo vòng — rộng (1) · bộ ba (3) · cặp so le (2);
  // khối cuối thiếu ảnh thì lùi về khối nhỏ hơn. Chỉ số lightbox giữ đúng thứ tự album.
  const _GAL_CYCLE = [
    ["wide", 1],
    ["trio", 3],
    ["pair", 2],
  ];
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
    let i = 0;
    let c = 0;
    while (i < urls.length) {
      let [kind, n] = _GAL_CYCLE[c++ % _GAL_CYCLE.length];
      const left = urls.length - i;
      if (left < n) [kind, n] = left === 2 ? ["pair", 2] : ["wide", 1];
      const block = document.createElement("div");
      block.className = "dv-gb-" + kind;
      for (let k = 0; k < n; k++, i++) {
        const idx = i;
        const fp = focalPoints?.[images?.[idx]];
        const cell = document.createElement("div");
        cell.className = "dv-gal";
        cell.innerHTML = `<img src="${cxImgSrc(urls[idx])}" alt="" loading="lazy" style="object-position:${cxFocal(fp)}">`;
        cell.addEventListener("click", () => openLightbox(idx));
        block.appendChild(cell);
      }
      grid.appendChild(block);
    }
  }

  // ── Hoa cẩm tú cầu + loa kèn + dây rủ, vẽ SVG theo hạt giống cố định (mỗi biến thể một dáng) ──
  function _rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const _FLOWERS = [
    { seed: 11, callas: [[-28, 70], [-8, 92]], strands: [[-14, 18], [10, 13]], cluster: 36 },
    { seed: 23, callas: [[22, 84]], strands: [[-18, 22], [4, 16], [20, 11]], cluster: 40 },
    { seed: 37, callas: [[-20, 64], [14, 76]], strands: [[-6, 12]], cluster: 30 },
  ];

  function _flowerSVG(v) {
    const r = _rng(v.seed);
    const cx = 80;
    const cy = 120;
    const f = (n) => n.toFixed(1);
    let out = "";

    // Loa kèn: cuống cong lên, hoa hình phễu trắng có nhuỵ xanh.
    v.callas.forEach(([ang, len]) => {
      const a = ((ang - 90) * Math.PI) / 180;
      const ex = cx + Math.cos(a) * len;
      const ey = cy + Math.sin(a) * len;
      const mx = cx + Math.cos(a) * len * 0.5 + (ang < 0 ? -8 : 8);
      const my = cy + Math.sin(a) * len * 0.5;
      out += `<path class="dv-fstem" d="M${cx} ${cy} Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}"/>`;
      out +=
        `<g transform="translate(${f(ex)} ${f(ey)}) rotate(${ang + (ang < 0 ? -18 : 18)})">` +
        '<path class="dv-fp" d="M0 0 C-7 -6 -9 -20 -4 -32 C-1 -38 4 -40 8 -35 C11 -28 8 -11 0 0 Z"/>' +
        '<path class="dv-fsp" d="M0 -3 L1 -22"/></g>';
    });

    // Dây rủ: chuỗi hạt xanh nhỏ dần.
    v.strands.forEach(([dx, n]) => {
      for (let i = 0; i < n; i++) {
        const x = cx + dx + Math.sin(i * 0.45 + dx) * 3;
        const y = cy + 26 + i * 5.2;
        out += `<circle class="${i % 3 ? "dv-fd" : "dv-fl"}" cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(0.9, 2.6 - i * 0.09))}"/>`;
      }
    });

    // Lá dưới chùm hoa.
    out += `<path class="dv-fd" d="M${cx - 6} ${cy + 22} C${cx - 22} ${cy + 18} ${cx - 40} ${cy + 26} ${cx - 50} ${cy + 40} C${cx - 32} ${cy + 40} ${cx - 16} ${cy + 34} ${cx - 6} ${cy + 22} Z"/>`;
    out += `<path class="dv-fl" d="M${cx + 8} ${cy + 20} C${cx + 22} ${cy + 22} ${cx + 36} ${cy + 34} ${cx + 42} ${cy + 48} C${cx + 26} ${cy + 44} ${cx + 14} ${cy + 34} ${cx + 8} ${cy + 20} Z"/>`;

    // Chùm cẩm tú cầu: nền bóng + các bông 4 cánh rải đều trong hình tròn, bông dưới vẽ sau.
    const R = v.cluster;
    out += `<ellipse class="dv-fs" cx="${cx}" cy="${cy}" rx="${R}" ry="${f(R * 0.86)}"/>`;
    const florets = [];
    for (let i = 0; i < 64; i++) {
      const rad = R * Math.sqrt(r()) * 0.98;
      const th = r() * Math.PI * 2;
      florets.push({
        x: cx + Math.cos(th) * rad,
        y: cy + Math.sin(th) * rad * 0.86,
        rot: r() * 90,
        s: 0.85 + r() * 0.4,
        cream: r() < 0.35,
      });
    }
    florets.sort((p, q) => p.y - q.y);
    const petal = '<ellipse cx="0" cy="-4.4" rx="3.6" ry="4.6"/>';
    florets.forEach((p) => {
      out +=
        `<g class="${p.cream ? "dv-fc" : "dv-fp"}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)}) scale(${f(p.s)})">` +
        petal +
        `<g transform="rotate(90)">${petal}</g><g transform="rotate(180)">${petal}</g><g transform="rotate(270)">${petal}</g>` +
        '<circle class="dv-fd" r="0.9"/></g>';
    });

    return `<svg viewBox="0 0 160 220" aria-hidden="true">${out}</svg>`;
  }

  const _svgCache = {};
  document.querySelectorAll("[data-dv-flower]").forEach((el) => {
    const i = Number(el.getAttribute("data-dv-flower")) % _FLOWERS.length;
    el.innerHTML = _svgCache[i] || (_svgCache[i] = _flowerSVG(_FLOWERS[i]));
  });
})();
