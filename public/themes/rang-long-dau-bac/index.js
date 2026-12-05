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

  // Hiệu ứng khi cuộn tới, phối nhiều kiểu để không lặp: tiêu đề/nhãn NGẮN giãn chữ từ khít ra chuẩn
  // ("track" — chỉ dùng cho dòng không tự xuống hàng, giãn chữ ở đoạn dài làm số dòng đổi giữa chừng);
  // đoạn văn bay từ mép trái/phải vào ("fly-l"/"fly-r", hai cột nhà trai–nhà gái bay ngược chiều, thẻ tiệc
  // đảo chiều so với thẻ lễ); chữ viết tay hiện từ nhoè ("blur"); khối trồi lên ("rise"); album: ảnh cắt
  // dán bay vào theo phía nó nằm, ảnh nhỏ bên phải nở ra; phong bì gắn is-on để hai polaroid rút lên khỏi túi.
  // Phần tử vào khung nhìn cùng lượt chạy nối tiếp theo thứ tự trên thiệp.
  const _MOTION = [
    [
      "track",
      ".rl-count-title, .rl-side-label, .rl-duo-name, .rl-ev-name, .rl-ev-date, .rl-gift-title, .rl-gift-side, .rl-foot-date",
    ],
    [
      "fly-l",
      ".rl-invite-lead, .rl-parent-col:first-child .rl-parent, .rl-ev-time, .rl-ev-addr, .rl-rsvp-lead, .rl-foot-names",
        "#gallery-grid .rl-gal:nth-child(2n)",
    ],
    [
      "fly-r",
      ".rl-parent-col:last-child .rl-parent, .rl-ev-lunar, .rl-foot-text",
    ],
    ["blur", ".rl-ev-venue, .rl-album-title, .rl-album-lead, .rl-foot-thanks"],
    // Hai nút xác nhận KHÔNG vào đây: theme-boot gắn .btn-idle (animation lặp vô hạn) lên chúng.
    ["rise", ".rl-count-cell, .rl-duo-card, .rl-card, .rl-ev-map, #rl-gift-cta, .rl-gift-card, .rl-foot-calla"],
    ["zoom", "#section-save"],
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
    const flip = { "fly-l": "fly-r", "fly-r": "fly-l" };
    _MOTION.forEach(([k, sel]) =>
      document.querySelectorAll(sel.replace(/(^|,\s*)/g, "$1#main-card ")).forEach((el) => {
        if (!kindOf.has(el)) kindOf.set(el, flip[k] && el.closest("#section-party") ? flip[k] : k);
      }),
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

  // Album khảm: lưới 6 cột, mỗi hàng = nửa cột (ô 2 cột × 4 hàng là hình vuông). Ảnh xếp theo cụm ghép
  // khít, lặp theo _CYCLE; cụm to (L/R) đổi bên lần lượt. Cụm cuối chọn theo số ảnh còn lại để không thừa
  // tấm lẻ. Ô: [cột, hàng, số cột, số hàng] tính từ góc cụm. Chỉ số lightbox giữ đúng thứ tự album.
  const _BLOCKS = {
    bigL: { h: 10, cells: [[1, 1, 4, 10], [5, 1, 2, 5], [5, 6, 2, 5]] },
    bigR: { h: 10, cells: [[3, 1, 4, 10], [1, 1, 2, 5], [1, 6, 2, 5]] },
    quadL: { h: 12, cells: [[1, 1, 4, 12], [5, 1, 2, 4], [5, 5, 2, 4], [5, 9, 2, 4]] },
    quadR: { h: 12, cells: [[3, 1, 4, 12], [1, 1, 2, 4], [1, 5, 2, 4], [1, 9, 2, 4]] },
    pair: { h: 8, cells: [[1, 1, 3, 8], [4, 1, 3, 8]] },
    trio: { h: 6, cells: [[1, 1, 2, 6], [3, 1, 2, 6], [5, 1, 2, 6]] },
    one: { h: 12, cells: [[1, 1, 6, 12]] },
  };
  const _CYCLE = ["big", "pair", "quad", "trio"];
  const _END = [null, "one", "pair", "big", "quad"];
  function _albumPlan(n) {
    const out = [];
    let side = 0;
    for (let i = 0, rem = n; rem > 0; i++) {
      let k = _CYCLE[i % _CYCLE.length];
      const s = (_BLOCKS[k] || _BLOCKS[k + "L"]).cells.length;
      if (rem <= 4 && rem !== s) k = _END[rem];
      else if (rem - s === 1) k = "big";
      if (!_BLOCKS[k]) k += side++ % 2 ? "R" : "L";
      out.push(k);
      rem -= _BLOCKS[k].cells.length;
    }
    return out;
  }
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
    let row = 1;
    _albumPlan(urls.length).forEach((k, b) => {
      _BLOCKS[k].cells.forEach(([c, r, w, h]) => {
        const n = i++;
        const fp = focalPoints?.[images?.[n]];
        const el = document.createElement("div");
        el.className = "rl-gal";
        el.dataset.blk = b;
        el.style.gridArea = `${row + r - 1} / ${c} / span ${h} / span ${w}`;
        el.innerHTML = `<img src="${cxImgSrc(urls[n])}" alt="" loading="lazy" style="object-position:${cxFocal(fp)}">`;
        el.addEventListener("click", () => openLightbox(n));
        grid.appendChild(el);
      });
      row += _BLOCKS[k].h;
    });
    _albumDeal(grid);
  }

  // Hiệu ứng "chia bài": cụm ảnh cuộn tới thì các tấm gom thành một chồng nghiêng ở giữa cụm rồi lần lượt
  // bay về đúng ô. Vị trí đọc bằng offset* (không dính transform). Cụm bị nhảy qua (cuộn nhanh, nhảy
  // neo) cũng chạy ngay khi đã nằm trên mép dưới khung nhìn.
  let _dealOff = null;
  function _albumDeal(grid) {
    _dealOff?.();
    _dealOff = null;
    grid.classList.remove("rl-deal");
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const blocks = new Map();
    grid.querySelectorAll(".rl-gal").forEach((el) => {
      const b = el.dataset.blk;
      blocks.set(b, [...(blocks.get(b) || []), el]);
    });
    if (!blocks.size) return;
    grid.classList.add("rl-deal");
    const rnd = _rng(blocks.size * 7919 + 17);
    const deal = (tiles) => {
      const box = tiles.reduce(
        (a, t) => ({
          l: Math.min(a.l, t.offsetLeft),
          t: Math.min(a.t, t.offsetTop),
          r: Math.max(a.r, t.offsetLeft + t.offsetWidth),
          b: Math.max(a.b, t.offsetTop + t.offsetHeight),
        }),
        { l: 1e9, t: 1e9, r: -1e9, b: -1e9 },
      );
      const cx = (box.l + box.r) / 2;
      const cy = (box.t + box.b) / 2;
      const card = grid.clientWidth * 0.42;
      tiles.forEach((t, k) => {
        const s = Math.min(1, Math.max(0.45, card / t.offsetWidth));
        t.style.setProperty("--dx", `${f(cx - t.offsetLeft - t.offsetWidth / 2)}px`);
        t.style.setProperty("--dy", `${f(cy - t.offsetTop - t.offsetHeight / 2)}px`);
        t.style.setProperty("--dr", `${f((rnd() - 0.5) * 18)}deg`);
        t.style.setProperty("--ds", f(s * 100) / 100);
        t.style.setProperty("--dd", `${360 + k * 140}ms`);
        t.style.zIndex = tiles.length - k;
        t.classList.add("is-pile");
      });
      void grid.offsetWidth;
      tiles.forEach((t) => t.classList.add("is-dealt"));
      setTimeout(() => tiles.forEach((t) => (t.style.zIndex = "")), 1600 + tiles.length * 140);
    };
    let tick = 0;
    const sweep = () => {
      tick = 0;
      if (!grid.offsetParent) return;
      const lim = window.innerHeight * 0.82;
      blocks.forEach((tiles, b) => {
        if (tiles[0].getBoundingClientRect().top < lim) {
          blocks.delete(b);
          deal(tiles);
        }
      });
      if (!blocks.size) _dealOff?.();
    };
    const onScroll = () => (tick ||= requestAnimationFrame(sweep));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    _dealOff = () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      _dealOff = null;
    };
    onScroll();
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

  // ── Bộ vẽ SVG dùng chung: mỗi SVG một tiền tố id riêng (P) — hai SVG trùng id mà bản đầu nằm trong khối
  // đang ẩn (bìa đã mở) thì Chrome tô rỗng bản sau. Màu đi qua lớp .rl-s-* / .rl-pp-* ở theme.css.
  const f = (n) => n.toFixed(1);
  let _gid = 0;
  let P = "";
  const u = (k) => `url(#${P}${k})`;
  const _lg = (id, x1, y1, x2, y2, stops) =>
    `<linearGradient id="${P}${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
    stops.map(([o, c, a = 1]) => `<stop offset="${o}" class="rl-s-${c}"${a < 1 ? ` stop-opacity="${a}"` : ""}/>`).join("") +
    "</linearGradient>";
  function _rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── Giấy phong bì: thân, túi bốn mảnh gấp, nắp — giấy đỏ rượu (--rl-wine) vân lanh, sáng chéo từ
  // trên trái, mép giấy bắt sáng, bóng đổ mềm; mặt trong lót giấy hoa văn. Lớp nào vẽ vào [data-rl-paper].
  function _paperDefs() {
    return (
      "<defs>" +
      // Giấy vân lanh: hai lớp sợi mảnh (ngang + dọc) dệt chéo nhau, nhân nhẹ vào màu giấy (trung bình ≈ 1
      // nên tông giấy giữ nguyên) — chỉ thấy rõ khi nhìn gần, như giấy phong bì linen.
      `<filter id="${P}tx" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.012 0.9" numOctaves="2" seed="3" stitchTiles="stitch" result="h"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.9 0.012" numOctaves="2" seed="7" stitchTiles="stitch" result="v"/>` +
      `<feComposite in="h" in2="v" operator="arithmetic" k2="0.5" k3="0.5" result="w"/>` +
      `<feColorMatrix in="w" values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1" result="g"/>` +
      `<feComposite in="SourceGraphic" in2="g" operator="arithmetic" k1="0.36" k2="0.82" result="m"/>` +
      `<feComposite in="m" in2="SourceAlpha" operator="in"/></filter>` +
      `<filter id="${P}sd" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow class="rl-pp-sd" dx="0" dy="2" stdDeviation="2.2"/></filter>` +
      `<filter id="${P}su" x="-10%" y="-30%" width="120%" height="140%"><feDropShadow class="rl-pp-su" dx="0" dy="-1.2" stdDeviation="1.6"/></filter>` +
      _lg("lit", 0, 0, 1, 1, [[0, "hi", 0.16], [0.45, "hi", 0], [0.55, "ink", 0], [1, "ink", 0.24]]) +
      _lg("fl", 0, 0, 0, 1, [[0, "ink", 0.1], [0.5, "hi", 0.02], [1, "hi", 0.1]]) +
      _lg("fold", 0, 1, 0, 0, [[0, "ink", 0.38], [0.45, "ink", 0.08], [1, "ink", 0]]) +
      _lg("side", 0, 0, 1, 0, [[0, "hi", 0.1], [1, "hi", 0]]) +
      _lg("sider", 1, 0, 0, 0, [[0, "ink", 0.16], [1, "ink", 0.02]]) +
      _lg("bot", 0, 0, 0, 1, [[0, "hi", 0.12], [1, "ink", 0.06]]) +
      `<pattern id="${P}ln" width="18" height="18" patternUnits="userSpaceOnUse">` +
      `<rect width="18" height="18" class="rl-pp-liner"/>` +
      `<g class="rl-pp-motif" transform="translate(9 9)"><ellipse rx="1.3" ry="2.7" transform="translate(0 -2.6)"/>` +
      `<ellipse rx="1.3" ry="2.7" transform="rotate(90) translate(0 -2.6)"/><ellipse rx="1.3" ry="2.7" transform="rotate(180) translate(0 -2.6)"/>` +
      `<ellipse rx="1.3" ry="2.7" transform="rotate(270) translate(0 -2.6)"/></g>` +
      `<circle cx="9" cy="9" r="1.1" class="rl-pp-motif-c"/><circle cx="0" cy="0" r="0.9" class="rl-pp-motif"/>` +
      `<circle cx="18" cy="0" r="0.9" class="rl-pp-motif"/><circle cx="0" cy="18" r="0.9" class="rl-pp-motif"/><circle cx="18" cy="18" r="0.9" class="rl-pp-motif"/></pattern>` +
      "</defs>"
    );
  }
  // Một mảnh giấy: màu nền có vân sần + lớp ánh sáng.
  const _sheet = (d, light) =>
    `<path class="rl-pp" filter="${u("tx")}" d="${d}"/>` + (light ? `<path fill="${u(light)}" d="${d}"/>` : "");

  // Thân sau (nhìn vào lòng phong bì): giấy sẫm vì nằm trong bóng, lót giấy hoa văn cách mép.
  function _pBack(W, H, inset) {
    const box = `M0 0 H${W} V${H} H0 Z`;
    const ln = `M${inset} 0 H${W - inset} V${H} H${inset} Z`;
    return (
      _sheet(box, "lit") +
      `<path fill="${u("ln")}" d="${ln}"/><path class="rl-pp-lnedge" d="M${inset} ${H} V0 M${W - inset} 0 V${H}"/>` +
      `<path class="rl-pp-deep" d="${box}"/>`
    );
  }
  // Túi trước: hai cánh hông gặp nhau ở đáy chữ V (vY), cánh đáy phủ lên với mũi bo tròn (tipY).
  function _pPocket(W, H, vY, tipY) {
    const c = W / 2;
    const left = `M0 0 L${c} ${vY} L0 ${H} Z`;
    const right = `M${W} 0 L${c} ${vY} L${W} ${H} Z`;
    const bot = `M0 ${H} L${c - 16} ${tipY + 10} Q${c} ${tipY - 2} ${c + 16} ${tipY + 10} L${W} ${H} Z`;
    return (
      `<path class="rl-pp" d="M0 0 L${c} ${vY} L${W} 0 V${H} H0 Z"/>` +
      `<g filter="${u("su")}">${_sheet(left, "side")}${_sheet(right, "sider")}` +
      `<path class="rl-pp-edge" d="M0 0 L${c} ${vY} L${W} 0"/></g>` +
      `<g filter="${u("su")}">${_sheet(bot, "bot")}<path class="rl-pp-edge" d="M0 ${H} L${c - 16} ${tipY + 10} Q${c} ${tipY - 2} ${c + 16} ${tipY + 10} L${W} ${H}"/></g>`
    );
  }
  // Nắp đang đóng (mặt ngoài): tam giác chúc xuống, mũi bo, đổ bóng xuống túi.
  function _pFlapOut(W, tipY) {
    const c = W / 2;
    const d = `M0 0 H${W} L${c + 18} ${tipY - 10} Q${c} ${tipY + 3} ${c - 18} ${tipY - 10} Z`;
    return `<g filter="${u("sd")}">${_sheet(d, "fl")}<path class="rl-pp-edge" d="M0 0 L${c - 18} ${tipY - 10} Q${c} ${tipY + 3} ${c + 18} ${tipY - 10} L${W} 0"/></g>`;
  }
  // Nắp đã mở (mặt trong, chĩa lên): viền giấy + lót hoa văn, sẫm dần về nếp gập ở đáy.
  function _pFlapIn(W, H, tipH) {
    const c = W / 2;
    const top = H - tipH;
    const d = `M0 ${H} L${c - 18} ${top + 10} Q${c} ${top - 3} ${c + 18} ${top + 10} L${W} ${H} Z`;
    const i = 13;
    const ln = `M${i} ${H} L${c - 12} ${top + i + 10} Q${c} ${top + i + 1} ${c + 12} ${top + i + 10} L${W - i} ${H} Z`;
    return (
      _sheet(d, "lit") +
      `<path fill="${u("ln")}" d="${ln}"/><path class="rl-pp-lnedge" d="${ln}"/>` +
      `<path fill="${u("fold")}" d="${d}"/>`
    );
  }
  const _PAPER = {
    "cv-back": [300, 220, () => _pBack(300, 220, 12)],
    "cv-front": [300, 220, () => _pPocket(300, 220, 114, 128)],
    "cv-flap": [300, 220, () => _pFlapOut(300, 136)],
    "cv-flap-in": [300, 220, () => _pFlapIn(300, 220, 136)],
    "env-flap": [280, 140, () => _pFlapIn(280, 140, 136)],
    "env-back": [280, 200, () => _pBack(280, 200, 12)],
    "env-front": [280, 164, () => _pPocket(280, 164, 56, 80)],
  };
  document.querySelectorAll("[data-rl-paper]").forEach((el) => {
    const p = _PAPER[el.getAttribute("data-rl-paper")];
    if (!p) return;
    P = "rlp" + ++_gid + "-";
    el.innerHTML = `<svg viewBox="0 0 ${p[0]} ${p[1]}" preserveAspectRatio="none" aria-hidden="true">${_paperDefs()}${p[2]()}</svg>`;
  });

  // Vòng ngọc trai quanh chữ lồng: hạt rải đều theo chiều dài elip (không theo góc — theo góc thì dồn ở hai
  // đầu), mỗi hạt có ánh xà cừ + bóng nhỏ; trong là một nét chỉ mảnh.
  function _monoRing() {
    P = "rlm" + ++_gid + "-";
    const cx = 32, cy = 40, rx = 28, ry = 36;
    const pts = [];
    let len = 0;
    for (let i = 0; i <= 720; i++) {
      const t = (i / 720) * Math.PI * 2;
      const p = [cx + rx * Math.sin(t), cy - ry * Math.cos(t)];
      if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      pts.push([p[0], p[1], len]);
    }
    const n = 38;
    let k = 0;
    let beads = "";
    for (let j = 0; j < n; j++) {
      const at = (len * j) / n;
      while (pts[k][2] < at) k++;
      beads += `<circle cx="${f(pts[k][0])}" cy="${f(pts[k][1])}" r="2.25"/>`;
    }
    return (
      '<svg viewBox="0 0 64 80" aria-hidden="true"><defs>' +
      `<radialGradient id="${P}pearl" cx="0.38" cy="0.32" r="0.7"><stop offset="0" class="rl-s-hi"/><stop offset="0.55" class="rl-s-pearl"/>` +
      `<stop offset="1" class="rl-s-pearldk"/></radialGradient>` +
      `<filter id="${P}ps" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow class="rl-pp-sd" dx="0" dy="0.7" stdDeviation="0.5"/></filter></defs>` +
      `<ellipse class="rl-mono-line" cx="${cx}" cy="${cy}" rx="${rx - 5}" ry="${ry - 5}"/>` +
      `<g fill="${u("pearl")}" filter="${u("ps")}">${beads}</g></svg>`
    );
  }

  // ── Hoa trang trí: loa kèn tím, hải quỳ tím, nụ tròn, chùm baby trắng, nụ chùm, lá, bạch đàn, dây rủ ──
  // Từng bông vẽ ở gốc (0,0) rồi xoay/đặt; mỗi bố cục đặt tay toạ độ viewBox, hạt giống cố định cho phần rải.
  function _floraDefs() {
    return (
      "<defs>" +
      _lg("cal", 0, 1, 0.35, 0, [[0, "sage"], [0.13, "plumdk"], [0.55, "plum"], [1, "lav"]]) +
      _lg("cali", 0.2, 1, 0.7, 0, [[0, "plumdk"], [0.35, "plum"], [1, "lavhi"]]) +
      _lg("calw", 0, 1, 0.35, 0, [[0, "sage"], [0.16, "sagehi"], [0.42, "cream"], [1, "hi"]]) +
      _lg("calwi", 0.2, 1, 0.7, 0, [[0, "sagehi"], [0.45, "cream"], [1, "hi"]]) +
      _lg("sh", 0, 0, 1, 0, [[0, "ink", 0.42], [0.42, "ink", 0], [0.72, "hi", 0], [0.86, "hi", 0.24], [1, "hi", 0]]) +
      _lg("pet", 0, 1, 0, 0, [[0, "plumdk"], [0.5, "plum"], [1, "lav"]]) +
      _lg("pet2", 0, 1, 0, 0, [[0, "plum"], [0.6, "lav"], [1, "lavhi"]]) +
      _lg("leaf", 0, 0, 1, 0.3, [[0, "sagedk"], [0.5, "sage"], [1, "sagehi"]]) +
      _lg("euc", 0, 0, 1, 1, [[0, "sagehi"], [1, "sage"]]) +
      _lg("rib", 0, 0, 1, 1, [[0, "hi"], [0.55, "cream"], [1, "lavhi"]]) +
      _lg("bud", 0, 1, 0, 0, [[0, "plum"], [1, "lavhi"]]) +
      _lg("ball", 0.2, 0, 0.8, 1, [[0, "lavhi"], [0.5, "lav"], [1, "plum"]]) +
      `<radialGradient id="${P}ctr" cx="0.4" cy="0.38"><stop offset="0" class="rl-s-plum"/><stop offset="1" class="rl-s-ink"/></radialGradient>` +
      "</defs>"
    );
  }
  // Điểm trên đường cong bậc ba (để rải lá dọc dây).
  const _bz = (p, t) => {
    const m = 1 - t;
    const a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
    return [a * p[0] + b * p[2] + c * p[4] + d * p[6], a * p[1] + b * p[3] + c * p[5] + d * p[7]];
  };
  const _cb = (p) => `M${p[0]} ${p[1]} C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]} ${p[7]}`;

  // Cuống: nét đậm + một vệt sáng mảnh ở giữa cho tròn khối.
  const stem = (p, w = 2.6) =>
    `<path class="rl-fstem" stroke-width="${w}" d="${_cb(p)}"/><path class="rl-fstem-hi" stroke-width="${f(w * 0.32)}" d="${_cb(p)}"/>`;

  // Loa kèn (nhìn nghiêng): ống mảnh từ cuống, mo hoa loe rộng — mép trước cuộn ra thành dải lòng hoa,
  // vách sau vươn thành mũi nhọn vểnh; lòng hoa sáng dần từ họng sẫm, nhuỵ vàng ở giữa. Gốc (0,0), dài ~118.
  function calla(x, y, ang, s, white) {
    const lipF = "M-30 -70 C-22 -62 -4 -56 8 -60 C12 -61 14 -63 16 -66";
    const body = `M0 0 C-4 -18 -7 -38 -8 -52 C-10 -60 -20 -64 ${lipF.slice(1)} C12 -50 7 -24 0 0 Z`;
    const inner = `${lipF} C24 -78 28 -100 20 -118 C6 -104 -14 -86 -30 -70 Z`;
    const roll = `${lipF} C6 -55 -16 -56 -30 -70 Z`;
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang}) scale(${s})">` +
      `<path fill="${u(white ? "calw" : "cal")}" d="${body}"/><path fill="${u("sh")}" d="${body}"/>` +
      `<path fill="${u(white ? "calwi" : "cali")}" d="${inner}"/>` +
      `<path class="rl-fback${white ? " rl-fline--w" : ""}" d="M20 -118 C6 -104 -14 -86 -30 -70"/>` +
      `<ellipse class="rl-fthroat${white ? " rl-fthroat--w" : ""}" cx="-6" cy="-65" rx="7" ry="3.6" transform="rotate(-14 -6 -65)"/>` +
      `<path class="rl-fspadix" d="M-5 -66 C-5 -72 -4 -79 -1 -86"/>` +
      `<path fill="${u(white ? "calwi" : "cali")}" d="${roll}"/><path class="rl-frim${white ? " rl-fline--w" : ""}" d="${lipF}"/>` +
      `<path class="rl-fvein" d="M1 -6 C3 -24 4 -40 4 -54"/></g>`
    );
  }
  // Nụ loa kèn: mo hoa còn cuộn kín, một nét xoắn chạy lên ngọn.
  function callaBud(x, y, ang, s, white) {
    const d = "M0 0 C-5 -12 -8 -32 -6 -48 C-4 -60 0 -70 3 -80 C7 -68 9 -52 8 -36 C7 -18 4 -6 0 0 Z";
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang}) scale(${s})">` +
      `<path fill="${u(white ? "calw" : "cal")}" d="${d}"/><path fill="${u("sh")}" d="${d}"/>` +
      `<path class="rl-frim" d="M-6 -46 C-2 -52 4 -56 7 -50 M-4 -58 C-1 -66 2 -72 3 -80"/></g>`
    );
  }
  // Cánh hoa đầu tròn rộng, gốc ở (0,0) hướng lên.
  function _petal(r, wf = 1) {
    const w = r * 0.62 * wf;
    return (
      `M0 0 C${f(-w * 0.8)} ${f(-r * 0.2)} ${f(-w * 1.05)} ${f(-r * 0.72)} ${f(-w * 0.55)} ${f(-r * 0.97)} ` +
      `C${f(-w * 0.2)} ${f(-r * 1.08)} ${f(w * 0.2)} ${f(-r * 1.08)} ${f(w * 0.55)} ${f(-r * 0.97)} ` +
      `C${f(w * 1.05)} ${f(-r * 0.72)} ${f(w * 0.8)} ${f(-r * 0.2)} 0 0 Z`
    );
  }
  // Hải quỳ tím: ba vòng cánh sẫm dần vào trong, nhuỵ đen có vòng nhị.
  function bloom(x, y, r, rot = 0, seed = 1) {
    const rn = _rng(seed);
    let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})">`;
    const ring = (n, rr, g, off, wf) => {
      for (let i = 0; i < n; i++) {
        const a = off + (i * 360) / n + (rn() - 0.5) * 16;
        out += `<path class="rl-fpetl" fill="${u(g)}" d="${_petal(rr * (0.9 + rn() * 0.18), wf)}" transform="rotate(${f(a)})"/>`;
      }
    };
    ring(7, r, "pet", 0, 1);
    ring(6, r * 0.74, "pet2", 26, 0.95);
    ring(5, r * 0.48, "pet", 52, 0.9);
    out += `<circle r="${f(r * 0.27)}" fill="${u("ctr")}"/>`;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rn() * 0.2;
      const rr = r * (0.3 + rn() * 0.08);
      out += `<circle class="rl-fstm" cx="${f(Math.cos(a) * rr)}" cy="${f(Math.sin(a) * rr)}" r="${f(r * 0.045)}"/>`;
    }
    return out + `<circle class="rl-fglint" cx="${f(-r * 0.08)}" cy="${f(-r * 0.09)}" r="${f(r * 0.07)}"/></g>`;
  }
  // Nụ tròn (mao lương chưa nở): khối cầu cánh cuộn + hai lá đài.
  function ball(x, y, r, rot = 0) {
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})">` +
      `<path fill="${u("leaf")}" d="M0 ${f(r * 0.7)} C${f(-r * 0.9)} ${f(r * 0.5)} ${f(-r * 1.1)} ${f(-r * 0.1)} ${f(-r * 0.8)} ${f(-r * 0.3)} C${f(-r * 0.5)} ${f(r * 0.2)} ${f(-r * 0.3)} ${f(r * 0.5)} 0 ${f(r * 0.7)} Z"/>` +
      `<ellipse rx="${f(r * 0.82)}" ry="${f(r * 0.9)}" fill="${u("ball")}"/>` +
      `<path class="rl-fcurl" d="M${f(-r * 0.6)} ${f(-r * 0.1)} C${f(-r * 0.3)} ${f(-r * 0.5)} ${f(r * 0.3)} ${f(-r * 0.5)} ${f(r * 0.6)} ${f(-r * 0.05)}"/>` +
      `<path class="rl-fcurl" d="M${f(-r * 0.4)} ${f(r * 0.3)} C${f(-r * 0.1)} 0 ${f(r * 0.2)} 0 ${f(r * 0.45)} ${f(r * 0.3)}"/>` +
      `<path fill="${u("leaf")}" d="M0 ${f(r * 0.7)} C${f(r * 0.9)} ${f(r * 0.5)} ${f(r * 1.1)} ${f(-r * 0.1)} ${f(r * 0.8)} ${f(-r * 0.3)} C${f(r * 0.5)} ${f(r * 0.2)} ${f(r * 0.3)} ${f(r * 0.5)} 0 ${f(r * 0.7)} Z"/></g>`
    );
  }
  // Chùm hoa baby: cuống mảnh rẽ hai cấp, đầu cuống là cụm hoa li ti trắng có tâm xanh.
  function sprig(x, y, ang, len, seed, n = 5) {
    const r = _rng(seed);
    let stems = "";
    let dots = "";
    const floret = (cx, cy, k) => {
      for (let j = 0; j < k; j++) {
        const px = cx + (r() - 0.5) * 8;
        const py = cy + (r() - 0.5) * 7;
        const rr = 1.2 + r() * 1.1;
        dots += `<circle class="rl-fwh" cx="${f(px)}" cy="${f(py)}" r="${f(rr)}"/><circle class="rl-fwhc" cx="${f(px)}" cy="${f(py)}" r="${f(rr * 0.32)}"/>`;
      }
    };
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1 || 1)) - 0.5) * 80 + (r() - 0.5) * 16;
      const l = len * (0.6 + r() * 0.4);
      const rad = ((a - 90) * Math.PI) / 180;
      const ex = Math.cos(rad) * l;
      const ey = Math.sin(rad) * l;
      stems += `<path class="rl-fstem-thin" d="M0 0 Q${f(ex * 0.35 + (r() - 0.5) * 6)} ${f(ey * 0.6)} ${f(ex)} ${f(ey)}"/>`;
      for (let b = 0; b < 2; b++) {
        const sa = rad + (b ? 0.5 : -0.5) + (r() - 0.5) * 0.3;
        const sl = l * (0.22 + r() * 0.12);
        const sx = ex * 0.78 + Math.cos(sa) * sl;
        const sy = ey * 0.78 + Math.sin(sa) * sl;
        stems += `<path class="rl-fstem-thin" d="M${f(ex * 0.78)} ${f(ey * 0.78)} L${f(sx)} ${f(sy)}"/>`;
        floret(sx, sy, 2);
      }
      floret(ex, ey, 3);
    }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})">${stems}${dots}</g>`;
  }
  // Nụ chùm (hoa ngàn sao tím): nụ giọt nước so le dọc cành cong, nhỏ dần và xanh dần về ngọn.
  function spike(x, y, ang, len, n = 10) {
    let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})"><path class="rl-fstem-thin" d="M0 0 Q4 ${f(-len * 0.5)} 0 ${f(-len)}"/>`;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const yy = -len * (0.18 + t * 0.84);
      const s = 3.8 - t * 2.6;
      const side = i % 2 ? 1 : -1;
      const xx = side * s * 0.7 + 2 * Math.sin(t * 3);
      out +=
        `<path fill="${u(t > 0.7 ? "leaf" : "bud")}" transform="translate(${f(xx)} ${f(yy)}) rotate(${side * 28})" ` +
        `d="M0 ${f(s)} C${f(-s * 0.9)} ${f(s * 0.4)} ${f(-s * 0.7)} ${f(-s * 0.7)} 0 ${f(-s * 1.2)} C${f(s * 0.7)} ${f(-s * 0.7)} ${f(s * 0.9)} ${f(s * 0.4)} 0 ${f(s)} Z"/>`;
    }
    return out + "</g>";
  }
  // Lá thuôn hơi cong: tô chuyển màu theo bề ngang, gân giữa sáng.
  function leaf(x, y, ang, len, w = 0.3, bend = 0.12) {
    const h = len * w;
    const b = len * bend;
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})">` +
      `<path fill="${u("leaf")}" d="M0 0 C${f(-h)} ${f(-len * 0.25)} ${f(-h * 0.8 + b)} ${f(-len * 0.75)} ${f(b)} ${f(-len)} ` +
      `C${f(h * 0.9 + b)} ${f(-len * 0.7)} ${f(h)} ${f(-len * 0.25)} 0 0 Z"/>` +
      `<path class="rl-fmid" d="M0 0 Q${f(b * 0.4)} ${f(-len * 0.55)} ${f(b)} ${f(-len)}"/></g>`
    );
  }
  // Bạch đàn lá tròn: cành mảnh, lá tròn so le nhỏ dần về ngọn.
  function euc(p, n, seed) {
    const r = _rng(seed);
    let out = `<path class="rl-fstem-thin rl-fstem-euc" d="${_cb(p)}"/>`;
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (i / n) * 0.88;
      const [px, py] = _bz(p, t);
      const [qx, qy] = _bz(p, Math.min(1, t + 0.01));
      const dir = Math.atan2(qy - py, qx - px);
      const s = 8 - t * 3.4;
      const side = i % 2 ? 1 : -1;
      const nx = -Math.sin(dir) * side;
      const ny = Math.cos(dir) * side;
      const cx = px + nx * s * 1.15;
      const cy = py + ny * s * 1.15;
      out +=
        `<path class="rl-fstem-thin" d="M${f(px)} ${f(py)} L${f(px + nx * s * 0.3)} ${f(py + ny * s * 0.3)}"/>` +
        `<ellipse class="rl-feuc" fill="${u("euc")}" cx="${f(cx)}" cy="${f(cy)}" rx="${f(s)}" ry="${f(s * 0.82)}" transform="rotate(${f((dir * 180) / Math.PI + (r() - 0.5) * 30)} ${f(cx)} ${f(cy)})"/>`;
    }
    return out;
  }
  // Dây rủ (smilax): nét cong mảnh, lá nhỏ so le theo hướng dây.
  function vine(p, n, seed) {
    const r = _rng(seed);
    let out = `<path class="rl-fstrand" d="${_cb(p)}"/>`;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const [x0, y0] = _bz(p, t);
      const [x1, y1] = _bz(p, t + 0.01);
      const dir = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      const side = i % 2 ? 1 : -1;
      out += leaf(x0, y0, dir + 90 + side * (50 + r() * 20), 7 + r() * 5 - t * 3, 0.42, 0.1);
    }
    return out;
  }

  // Nơ lụa buộc cành: dải quấn ngang, hai quai, hai đuôi cắt chéo; trục quai theo trục x của nhóm.
  function ribbon(x, y, ang, s) {
    const loop = (k) =>
      `<path fill="${u("rib")}" class="rl-frib" d="M0 -1 C${-10 * k} -14 ${-27 * k} -13 ${-26 * k} -2 C${-25 * k} 8 ${-11 * k} 6 0 2 Z"/>` +
      `<path class="rl-fribin" d="M${-4 * k} -1 C${-12 * k} -8 ${-21 * k} -8 ${-21 * k} -2 C${-20 * k} 3 ${-12 * k} 3 ${-4 * k} 1 Z"/>`;
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang}) scale(${s})">` +
      `<path fill="${u("rib")}" class="rl-frib" d="M-2 3 C-6 14 -9 26 -17 36 L-11 35 L-9 40 C-4 28 -1 16 1 4 Z"/>` +
      `<path fill="${u("rib")}" class="rl-frib" d="M2 3 C6 15 9 28 16 40 L11 38 L8 43 C4 30 1 16 -1 4 Z"/>` +
      loop(1) + loop(-1) +
      `<rect fill="${u("rib")}" class="rl-frib" x="-4.5" y="-5.5" width="9" height="10" rx="3"/></g>`
    );
  }

  const _ARR = {
    // Góc trên-trái phong bì: hai loa kèn vươn lên, hải quỳ + nụ ở giữa, baby trắng, bạch đàn, dây rủ dài.
    corner: {
      vb: "0 0 200 260",
      draw: () =>
        vine([88, 130, 74, 170, 98, 208, 82, 256], 9, 3) +
        vine([98, 134, 112, 170, 100, 206, 116, 244], 7, 5) +
        vine([80, 128, 58, 158, 66, 194, 48, 228], 6, 7) +
        euc([90, 128, 66, 124, 44, 130, 24, 118], 6, 11) +
        euc([100, 124, 124, 122, 146, 130, 166, 122], 5, 13) +
        leaf(92, 130, 200, 64, 0.22) +
        leaf(80, 126, 236, 56, 0.28, -0.12) +
        stem([94, 128, 92, 100, 84, 76, 70, 58]) +
        stem([98, 128, 102, 98, 112, 76, 126, 60], 2.2) +
        spike(86, 120, -42, 60) +
        spike(110, 122, 32, 50, 8) +
        calla(70, 58, -18, 0.66) +
        calla(126, 60, 24, 0.56) +
        sprig(90, 118, -12, 44, 7, 6) +
        sprig(112, 110, 42, 36, 19, 4) +
        sprig(70, 126, -74, 32, 31, 4) +
        ball(118, 92, 7.5, 20) +
        bloom(78, 106, 20, 10, 2) +
        bloom(106, 100, 15, 40, 4) +
        bloom(94, 126, 12, 70, 6),
    },
    // Cạnh phải phong bì: chùm hoa ngang, một loa kèn rủ xuống.
    side: {
      vb: "0 0 170 210",
      draw: () =>
        vine([84, 110, 98, 142, 86, 172, 102, 206], 7, 17) +
        euc([80, 100, 58, 106, 40, 100, 20, 112], 5, 19) +
        leaf(80, 104, 230, 54, 0.26) +
        leaf(96, 100, 120, 48, 0.3, -0.1) +
        stem([88, 102, 110, 116, 126, 134, 132, 152], 2.4) +
        calla(134, 150, 160, 0.56) +
        spike(70, 96, -70, 54, 9) +
        sprig(84, 92, 20, 42, 43, 6) +
        sprig(70, 104, -120, 30, 57, 4) +
        calla(58, 72, -56, 0.44) +
        ball(66, 92, 6.5, -30) +
        bloom(100, 86, 18, 25, 8) +
        bloom(76, 80, 13, 0, 10) +
        bloom(92, 108, 11, 60, 12),
    },
    // Chùm nhỏ góc dưới-trái phong bì.
    posy: {
      vb: "0 0 140 140",
      draw: () =>
        euc([66, 80, 48, 92, 34, 104, 20, 122], 4, 23) +
        leaf(60, 80, 220, 44, 0.3) +
        leaf(68, 82, 140, 38, 0.3, -0.1) +
        sprig(62, 74, -20, 38, 71, 6) +
        spike(72, 70, 50, 40, 8) +
        ball(86, 64, 6, 30) +
        bloom(58, 64, 15, 15, 14) +
        bloom(80, 78, 10, 50, 16),
    },
    // Bìa: cành loa kèn tím nằm chéo — hai bông, một nụ, baby trắng, lá dài; cuống vắt qua mép phong bì.
    calla: {
      vb: "0 0 300 170",
      draw: () =>
        stem([84, 78, 140, 102, 200, 128, 298, 166], 3) +
        stem([104, 70, 150, 94, 206, 120, 292, 156], 2.6) +
        stem([122, 88, 160, 104, 210, 128, 286, 160], 2) +
        leaf(178, 118, 106, 70, 0.14, 0.07) +
        leaf(200, 124, 62, 50, 0.17, -0.1) +
        sprig(100, 84, -150, 30, 83, 5) +
        sprig(116, 84, -96, 26, 87, 4) +
        callaBud(122, 88, -60, 0.62) +
        calla(84, 78, -62, 0.78) +
        calla(104, 70, -36, 0.6) +
        ribbon(178, 115, -67, 1.05),
    },
    // Chân thiệp: một cành loa kèn trắng nằm ngang.
    whitecalla: {
      vb: "0 0 200 64",
      draw: () =>
        stem([10, 48, 60, 54, 104, 52, 136, 42], 2) +
        stem([40, 52, 76, 50, 98, 42, 112, 30], 1.6) +
        leaf(86, 52, 72, 34, 0.2, 0.1) +
        leaf(60, 53, 110, 24, 0.22, -0.1) +
        callaBud(112, 30, 36, 0.36, true) +
        calla(136, 44, 62, 0.54, true),
    },
  };

  function _flowerSVG(key) {
    const a = _ARR[key];
    if (!a) return "";
    P = "rlg" + ++_gid + "-";
    return `<svg viewBox="${a.vb}" aria-hidden="true">${_floraDefs()}${a.draw()}</svg>`;
  }

  document.querySelectorAll("[data-rl-flower]").forEach((el) => {
    el.innerHTML = _flowerSVG(el.getAttribute("data-rl-flower"));
  });
})();
