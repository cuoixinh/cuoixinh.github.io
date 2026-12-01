// Bộ phát chung của mọi mẫu slide (tao-slide/templates/<mẫu>/): dựng dự án bằng
// CXSlideEngine.build từ CX_SLIDE của mẫu, vẽ lên canvas theo đồng hồ riêng (tạm dừng = dừng
// đồng hồ), quay vòng, thanh điều khiển tự ẩn, nhạc nền + giọng đọc khách chọn, và XUẤT VIDEO
// (CXSlideExport) khi trang cha yêu cầu. ?embed=1 thì đợi trang /tao-slide/ gửi dữ liệu qua
// postMessage, mở thẳng thì dùng dữ liệu mẫu. Nạp CUỐI trang, sau index.js của mẫu.

(function () {
  const D = window.CX_SLIDE;
  if (!D || !window.CXSlideEngine) return;

  const E = window.CXSlideEngine;
  const W = D.w;
  const H = D.h;
  const EMBED = new URLSearchParams(location.search).get("embed") === "1" && window.parent !== window;
  const root = document.documentElement;
  const stage = document.getElementById("sl-stage");
  const backdrop = document.getElementById("sl-backdrop");
  const post = (msg) => EMBED && parent.postMessage(msg, location.origin);

  // ── Sân khấu: canvas đúng tỉ lệ mẫu, vừa khít cửa sổ, nét theo mật độ điểm ảnh ──
  root.classList.add("sl-root");
  const canvas = document.createElement("canvas");
  canvas.id = "sl-canvas";
  stage.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });
  function fit() {
    const s = Math.max(0.01, Math.min(innerWidth / W, innerHeight / H));
    stage.style.width = `${W * s}px`;
    stage.style.height = `${H * s}px`;
    // Trần 4K: màn hình to hơn cũng không vẽ nặng hơn mức xuất video.
    const px = Math.min(W * s * (devicePixelRatio || 1), 3840);
    canvas.width = Math.round(px);
    canvas.height = Math.round((px * H) / W);
    draw();
  }
  addEventListener("resize", fit);

  // ── Thanh điều khiển ──
  const ui = document.createElement("div");
  ui.id = "sl-ui";
  ui.innerHTML = `
    <div class="sl-segs"></div>
    <div class="sl-ctrl">
      <x-button variant="bare" icon-only class="sl-btn" data-sl="prev" aria-label="Cảnh trước" title="Cảnh trước (←)"><i data-lucide="skip-back"></i></x-button>
      <x-button variant="bare" icon-only class="sl-btn" data-sl="play" aria-label="Phát / tạm dừng" title="Phát / tạm dừng (phím cách)"><span class="sl-i-pause"><i data-lucide="pause"></i></span><span class="sl-i-play"><i data-lucide="play"></i></span></x-button>
      <x-button variant="bare" icon-only class="sl-btn" data-sl="next" aria-label="Cảnh sau" title="Cảnh sau (→)"><i data-lucide="skip-forward"></i></x-button>
      <x-button variant="bare" icon-only class="sl-btn sl-music" data-sl="music" aria-label="Bật / tắt nhạc" title="Bật / tắt nhạc (M)"><span class="sl-i-on"><i data-lucide="volume-2"></i></span><span class="sl-i-off"><i data-lucide="volume-x"></i></span></x-button>
      <x-button variant="bare" icon-only class="sl-btn sl-full" data-sl="full" aria-label="Toàn màn hình" title="Toàn màn hình (F)"><span class="sl-i-on"><i data-lucide="minimize"></i></span><span class="sl-i-off"><i data-lucide="maximize"></i></span></x-button>
    </div>`;
  document.body.appendChild(ui);
  window.lucide?.createIcons({ root: ui });
  // Chip gợi ý sửa ngay trên slide — chỉ hiện trong khung xem của trang /tao-slide/ (CSS theo
  // cờ .sl-can-edit), không bao giờ ở màn trình chiếu.
  const hint = document.createElement("div");
  hint.id = "sl-hint";
  hint.innerHTML = '<i data-lucide="mouse-pointer-click"></i><span>Bấm vào chữ hoặc ảnh để sửa</span>';
  document.body.appendChild(hint);
  window.lucide?.createIcons({ root: hint });

  // Uỷ quyền qua #sl-ui: <x-button> tự thay mình bằng <button> nên gắn thẳng là mất listener.
  ui.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sl]");
    if (!b) return;
    e.stopPropagation();
    act(b.dataset.sl);
  });

  function act(k) {
    wake();
    if (k === "prev") show(idx - 1);
    else if (k === "next") show(idx + 1);
    else if (k === "play") playing ? pause() : play();
    else if (k === "music") Music.toggle();
    else if (k === "full") full();
  }

  // Hiện thanh khi có thao tác, đang chạy thì tự ẩn sau một nhịp.
  let wakeT = 0;
  function wake() {
    root.classList.add("sl-ui-on");
    clearTimeout(wakeT);
    wakeT = setTimeout(() => root.classList.remove("sl-ui-on"), 2600);
  }
  // Trong khung xem của trang /tao-slide/ thanh điều khiển nằm ở trang cha (nổi đè lên khung):
  // báo lên cho nó hiện — chuột rê (cx-slide-wake, thưa lại 250ms) và cú chạm không trúng vùng sửa
  // (cx-slide-tap). Toàn màn thì khung tự lo bằng thanh của chính nó.
  const parentCtrl = () => EMBED && !fsEl() && !pseudoFull;
  let wokeAt = 0;
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    wake();
    pointer = toDesign(e);
    if (parentCtrl() && performance.now() - wokeAt > 250) {
      wokeAt = performance.now();
      post({ type: "cx-slide-wake" });
    }
  });
  document.documentElement.addEventListener("pointerleave", () => (pointer = null));
  // Chạm vào sân khấu: thanh đang ẩn thì hiện, đang hiện thì ẩn.
  addEventListener("pointerup", (e) => {
    if (ui.contains(e.target)) return;
    const h = canEdit() && P ? hit(toDesign(e)) : null;
    if (h) {
      wake();
      edit(h);
      return;
    }
    if (parentCtrl()) post({ type: "cx-slide-tap", mouse: e.pointerType === "mouse" });
    if (root.classList.contains("sl-ui-on")) {
      clearTimeout(wakeT);
      root.classList.remove("sl-ui-on");
    } else wake();
  });
  addEventListener("keydown", (e) => {
    // Esc chỉ phải tự lo khi trang cha phủ kín bằng CSS; toàn màn thật thì trình duyệt thoát.
    if (e.key === "Escape" && pseudoFull) return full();
    const k = { " ": "play", k: "play", ArrowRight: "next", PageDown: "next", ArrowLeft: "prev", PageUp: "prev", m: "music", f: "full" }[e.key];
    // Phím cách trên chính một nút đã thành cú bấm nút đó — đừng xử lý hai lần.
    if (!k || (e.key === " " && e.target.closest?.("button"))) return;
    e.preventDefault();
    act(k);
  });

  function sync() {
    root.classList.toggle("sl-paused", !playing);
    root.classList.toggle("sl-has-music", Music.has() || Voice.has());
    root.classList.toggle("sl-music-on", Music.isOn());
    root.classList.toggle("sl-can-full", CAN_FS || EMBED);
    root.classList.toggle("sl-is-full", !!fsEl() || pseudoFull);
    root.classList.toggle("sl-can-edit", canEdit());
    // Nút điều khiển riêng của khung chỉ khi mở thẳng hoặc đang toàn màn; còn lại trang cha có cụm
    // điều khiển nổi đè lên khung (nhận trạng thái qua cx-slide-ui, gửi lệnh qua cx-slide-act).
    root.classList.toggle("sl-own-ctrl", !EMBED || !!fsEl() || pseudoFull);
    post({ type: "cx-slide-ui", playing, music: Music.has() || Voice.has(), musicOn: Music.isOn() });
  }

  // ── Đồng hồ + vẽ ──
  let P = null; // dự án đang chiếu (CXSlideEngine.build)
  let t = 0; // giây, đếm từ đầu slide
  // Mở ra là ĐỨNG YÊN (không tự chạy): người xem bấm phát mới chạy. Lúc đứng, khung hiện cảnh
  // đầu đã hiện đủ chữ (settled) — cảnh ở giây 0 còn trống vì chữ chưa kịp hiện.
  let playing = false;
  let fresh = true; // chưa phát lần nào và chưa tua — lần phát đầu chạy lại từ giây 0
  let idx = -1;
  let last = 0;
  // Nhảy cảnh: khung cũ chụp lại rồi mờ dần đè lên cảnh mới (thay cho lớp cảnh-trước của engine).
  let snap = null;
  let snapAt = 0;
  let jumpIdx = -1;

  function local() {
    const tt = ((t % P.total) + P.total) % P.total;
    const i = E.indexAt(P, tt);
    return { i, lt: tt - P.starts[i] };
  }

  function draw() {
    if (!P) return;
    const { i, lt } = local();
    if (i !== jumpIdx) jumpIdx = -1;
    E.frame(ctx, P, t, { loop: true, noFade: i === jumpIdx });
    if (snap) {
      const p = (performance.now() - snapAt) / (P.fade * 1000);
      if (p >= 1) snap = null;
      else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - p;
        ctx.drawImage(snap, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
    }
    drawEdit();
    if (i !== idx) {
      idx = i;
      bar();
      report();
    }
    const fill = ui.querySelector(".sl-segs")?.children[i]?.firstElementChild;
    if (fill) fill.style.transform = `scaleX(${Math.min(1, lt / P.scenes[i].dur)})`;
  }

  let sentAt = 0;
  function tick(now) {
    if (playing && P && !exporting) t += Math.min(0.25, (now - last) / 1000);
    last = now;
    draw();
    if (P) {
      const tt = ((t % P.total) + P.total) % P.total;
      // Nhạc là đồng hồ chính: lệch nhỏ thì kéo đồng hồ slide về phía nhạc (không tua nhạc, tua
      // trên iPhone là hụt tiếng một nhịp rồi lại lệch — nghe giật giật).
      const drift = Music.tick(tt, playing && !exporting && Music.wanted());
      if (drift) t += drift * 0.15;
      Voice.tick(tt, playing && !exporting && Music.wanted());
      // Vị trí đang phát cho dòng thời gian của trang cha (~10 lần/giây).
      if (EMBED && now - sentAt > 100) {
        sentAt = now;
        post({ type: "cx-slide-time", t: tt, total: P.total, playing });
      }
    }
    requestAnimationFrame(tick);
  }

  // Tua tới giây `at` của slide (dòng thời gian ở trang cha).
  function seek(at, stop) {
    if (!P) return;
    if (stop) pause();
    fresh = false;
    t = Math.min(Math.max(0, Number(at) || 0), P.total - 0.01);
    Music.resync();
    snap = null;
    idx = -1;
    draw();
  }
  requestAnimationFrame((now) => {
    last = now;
    tick(now);
  });

  // Mốc trong cảnh i mà mọi chữ đã hiện đủ (cả đoạn đánh chữ) — đứng ở đó khi dừng để sửa chữ.
  const settled = (i) => P.starts[i] + Math.max(0, P.scenes[i].dur - 0.05);

  function show(i, rest) {
    if (!P) return;
    const n = P.scenes.length;
    i = ((i % n) + n) % n;
    snap = document.createElement("canvas");
    snap.width = canvas.width;
    snap.height = canvas.height;
    snap.getContext("2d").drawImage(canvas, 0, 0);
    snapAt = performance.now();
    jumpIdx = i;
    fresh = false;
    t = rest ? settled(i) : P.starts[i];
    Music.resync();
    idx = -1; // để draw() báo cảnh mới
    draw();
  }

  function pause() {
    if (!playing) return;
    playing = false;
    Music.pause();
    sync();
    report();
  }

  function play() {
    if (playing) return;
    if (fresh && P) t = 0;
    fresh = false;
    playing = true;
    Music.resync();
    Music.play();
    sync();
    report();
  }

  function bar() {
    const segs = ui.querySelector(".sl-segs");
    if (segs.childElementCount !== P.scenes.length) segs.innerHTML = P.scenes.map(() => "<i><b></b></i>").join("");
    Array.from(segs.children).forEach((n, k) => {
      n.classList.toggle("is-done", k < idx);
      n.firstElementChild.style.transform = "";
    });
  }

  // Trang cha vẽ "thứ tự trình chiếu" từ đây: danh sách cảnh mỗi lần dựng lại, và cảnh đang
  // chiếu mỗi lần đổi cảnh / tạm dừng.
  function report(all) {
    if (!P) return;
    const msg = { type: "cx-slide-state", index: idx, playing };
    if (all) {
      msg.scenes = P.scenes.map((s, k) => ({
        id: s.id,
        label: s.label || `Cảnh ${k + 1}`,
        dur: Math.round(s.dur * 1000),
        // Kiểu chuyển vào cảnh đang dùng và mặc định của mẫu (trang cha vẽ dấu chuyển cảnh).
        tr: s.tr || P.tr || "fade",
        tr0: s.tr0 || P.tr || "fade",
        // Khung thời lượng cho thanh kéo ở trang cha (ms): mặc định của mẫu, ngắn nhất, dài nhất.
        base: Math.round(s.base * 1000),
        min: Math.round(s.min * 1000),
        max: Math.round(s.max * 1000),
        texts: s.texts || [],
        // Ô ảnh của cảnh: mẫu khai `photos` (nhiều ô) hoặc `photo` (một ô).
        photos: s.photos || (s.photo ? [s.photo] : []),
      }));
      // Cảnh khách đã xoá (timing.off) — trang cha liệt kê để khôi phục.
      msg.hidden = (P.all || []).filter((s) => !P.scenes.includes(s)).map((s, k) => ({ id: s.id, label: s.label || `Cảnh ${k + 1}` }));
      // Có nhạc nền không ("file" = có, ghép được vào video xuất).
      msg.music = Music.has() ? "file" : "";
    }
    post(msg);
  }

  // ── Sửa ngay trên slide ──
  // Chỉ trong khung xem của trang /tao-slide/ (EMBED), không khi trình chiếu toàn màn hay đang
  // xuất video: rê chuột lên chữ/ảnh của cảnh đang chiếu thì vẽ khung nét đứt + nhãn, bấm
  // (hoặc chạm) thì dừng ở cảnh đó với chữ đã hiện đủ và báo trang cha mở đúng ô sửa
  // (cx-slide-edit). Khung vẽ thẳng lên canvas xem trước, KHÔNG qua engine nên video xuất ra
  // không dính. Vùng sửa lấy từ phần tử chữ có `key` và ảnh có `edit` (mẫu khai).
  const EDIT_RGB = "225, 29, 72"; // hồng nhấn của trang Cưới Xinh (iframe không nạp bảng màu app)
  const EDIT_LABEL = { text: "Sửa chữ", photo: "Đổi ảnh" };
  // Kích thước khung/nhãn khai theo PIXEL MÀN HÌNH rồi nhân `u` (đơn vị mẫu / 1px CSS) lúc vẽ:
  // khung xem nhỏ cỡ nào nhãn cũng đọc được, nét viền cũng đều.
  const EDIT_PAD = 6;
  const unit = () => W / (canvas.getBoundingClientRect().width || W);
  let pointer = null; // vị trí chuột theo toạ độ mẫu; null = chuột ngoài khung
  let hover = null;
  let hintUntil = 0; // tới mốc này thì viền mọi vùng sửa được nhấp nháy (lần nạp đầu)
  let hinted = false;
  let picked = null; // vùng vừa bấm, sáng đậm thêm một nhịp

  function canEdit() {
    return EMBED && !fsEl() && !pseudoFull && !exporting;
  }

  function toDesign(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  // Vùng sửa được của cảnh đang chiếu — bỏ phần tử chưa tới lượt hiện hoặc đã hết lượt (`until`).
  function editables() {
    const { i, lt } = local();
    const out = [];
    const walk = (el) => {
      if (el.anim && lt < (el.anim.d || 0)) return;
      if (el.until != null && lt >= el.until) return;
      if (el.kids) return el.kids.forEach(walk);
      if (el.type === "text" && el.key) out.push({ kind: "text", key: el.key, ...E.bounds(el) });
      else if (el.type === "image" && el.edit) out.push({ kind: "photo", key: el.edit, x: el.x, y: el.y, w: el.w, h: el.h });
    };
    P.scenes[i].els.forEach(walk);
    return out;
  }

  // Chữ ưu tiên hơn ảnh (chữ nhỏ, dễ trượt); trong cùng loại lấy vùng nhỏ nhất chứa điểm.
  function hit(pt) {
    if (!pt) return null;
    const p = EDIT_PAD * unit();
    const inside = (r) => pt.x >= r.x - p && pt.x <= r.x + r.w + p && pt.y >= r.y - p && pt.y <= r.y + r.h + p;
    const all = editables().filter(inside);
    const pick = (kind) =>
      all.filter((r) => r.kind === kind).sort((a, b) => a.w * a.h - b.w * b.h)[0] || null;
    return pick("text") || pick("photo");
  }

  function edit(h) {
    const i = local().i;
    show(i, true);
    pause();
    picked = { ...h, at: performance.now() };
    post({ type: "cx-slide-edit", index: i, kind: h.kind, key: h.key });
  }

  function _box(r, alpha, label, solid) {
    const u = unit();
    const pad = EDIT_PAD * u;
    const x = r.x - pad;
    const y = r.y - pad;
    const w = r.w + pad * 2;
    const h = r.h + pad * 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 6 * u);
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = `rgba(${EDIT_RGB}, ${solid ? 0.14 : 0.06})`;
    ctx.fill();
    ctx.setLineDash(solid ? [] : [6 * u, 4 * u]);
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = `rgba(${EDIT_RGB}, 0.9)`;
    ctx.stroke();
    if (label) {
      const text = `✎  ${EDIT_LABEL[r.kind]}`;
      ctx.setLineDash([]);
      ctx.font = `600 ${13 * u}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = tw + 20 * u;
      const ph = 24 * u;
      const gap = 4 * u;
      // Nhãn đứng trên khung; sát mép trên thì xuống dưới, tràn phải thì dồn vào.
      const lx = Math.min(Math.max(gap, x), W - pw - gap);
      const ly = y - ph - gap >= gap ? y - ph - gap : Math.min(H - ph - gap, y + h + gap);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(lx, ly, pw, ph, ph / 2);
      else ctx.rect(lx, ly, pw, ph);
      ctx.fillStyle = `rgb(${EDIT_RGB})`;
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(text, lx + 10 * u, ly + ph / 2 + u);
    }
    ctx.restore();
  }

  function drawEdit() {
    const on = canEdit() && P;
    hover = on ? hit(pointer) : null;
    canvas.style.cursor = hover ? "pointer" : "";
    if (!on) return;
    const now = performance.now();
    const k = canvas.width / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (now < hintUntil && !hover) {
      const a = 0.35 + 0.35 * Math.sin(((now % 1300) / 1300) * Math.PI * 2);
      editables().forEach((r) => _box(r, a, false, false));
    }
    if (picked && now - picked.at < 900) _box(picked, 1 - (now - picked.at) / 900, false, true);
    if (hover) _box(hover, 1, true, false);
  }

  // Hệ số to dần / nhỏ dần (0..1) tại giây x của một đoạn dài len: fi giây đầu lên từ 0, fo giây
  // cuối về 0; hai dốc dài quá đoạn thì thu cùng tỉ lệ. Bộ xuất (_mix ở slide-export.js) dựng y vậy.
  function fadeGain(x, len, fi, fo) {
    if (!(len > 0)) return 0;
    const k = fi + fo > len ? len / (fi + fo) : 1;
    let g = 1;
    if (fi > 0 && x < fi * k) g = x / (fi * k);
    if (fo > 0 && len - x < fo * k) g = Math.min(g, (len - x) / (fo * k));
    return Math.min(1, Math.max(0, g));
  }
  // Đường âm lượng của một đoạn: các điểm {t: giây trong FILE, g: 0..1} nối thẳng, ngoài hai đầu giữ
  // mức điểm đầu/cuối; không có điểm = 1. Bộ xuất (_envAt ở slide-export.js) dựng y vậy.
  function envGain(env, t) {
    if (!Array.isArray(env) || !env.length) return 1;
    if (t <= env[0].t) return env[0].g;
    for (let k = 1; k < env.length; k++) {
      const a = env[k - 1];
      const b = env[k];
      if (t <= b.t) return b.t > a.t ? a.g + ((b.g - a.g) * (t - a.t)) / (b.t - a.t) : b.g;
    }
    return env[env.length - 1].g;
  }
  const envList = (v) =>
    (Array.isArray(v) ? v : [])
      .map((p) => ({ t: Math.max(0, Number(p?.t) || 0), g: Math.min(1, Math.max(0, Number(p?.g) || 0)) }))
      .sort((a, b) => a.t - b.t);

  // ── Giọng đọc: đoạn ghi âm khách tải lên ở tab Giọng đọc của trang cha. Mỗi đoạn đặt ở một mốc
  // của slide (start, giây), cắt đầu `in` + dài `len`, âm lượng `vol` (0..1), to dần `fi` / nhỏ
  // dần `fo` (giây), tắt `mute`; phát
  // KHỚP đồng hồ slide (lệch quá 0,35 giây thì tua lại) và nhạc nền hạ còn `duck` khi có giọng.
  // Bật/tắt tiếng dùng chung cờ của nhạc (nút loa, cú chạm đầu tiên).
  const Voice = (() => {
    let clips = [];
    const els = new Map(); // id → {url, el}
    let duck = 1;
    let level = 1;
    let quiet = false; // trang cha đang thu âm: im cả giọng lẫn nhạc cho micro khỏi thu lẫn
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const unit = (v) => Math.min(1, Math.max(0, n(v)));
    function set(list, d) {
      const keep = new Set();
      clips = (Array.isArray(list) ? list : [])
        .filter((v) => v?.id && v.blob instanceof Blob)
        .map((v) => {
          const id = String(v.id);
          keep.add(id);
          if (!els.has(id)) {
            const url = URL.createObjectURL(v.blob);
            const el = new Audio(url);
            el.preload = "auto";
            els.set(id, { url, el });
          }
          return { id, blob: v.blob, start: Math.max(0, n(v.start)), in: Math.max(0, n(v.in)), len: Math.max(0, n(v.len)), vol: unit(v.vol ?? 1), fi: Math.max(0, n(v.fi)), fo: Math.max(0, n(v.fo)), mute: !!v.mute, env: envList(v.env) };
        });
      els.forEach((x, id) => {
        if (keep.has(id)) return;
        x.el.pause();
        URL.revokeObjectURL(x.url);
        els.delete(id);
      });
      duck = d == null ? 1 : unit(d);
    }
    // tt = giây trong slide; run = đang phát và đang bật tiếng.
    function tick(tt, run) {
      let any = false;
      clips.forEach((c) => {
        const x = els.get(c.id);
        if (!x) return;
        if (run && !quiet && !c.mute && tt >= c.start && tt < c.start + c.len) {
          any = true;
          const want = c.in + (tt - c.start);
          const off = Math.abs(x.el.currentTime - want);
          // Lúc bắt đầu đoạn thì đặt đúng chỗ; đang phát thì chỉ tua khi lệch xa và cách lần tua
          // trước ≥ 1 giây — iPhone mất vài trăm ms mới phát tiếp sau khi tua, tua dồn là giật.
          const now = performance.now();
          if (!x.el.seeking && (x.el.paused ? off > 0.05 : off > 0.6 && now - (x.at || 0) > 1000)) {
            x.at = now;
            try {
              x.el.currentTime = want;
            } catch (e) {}
          }
          x.el.volume = Math.min(1, c.vol * fadeGain(tt - c.start, c.len, c.fi, c.fo) * envGain(c.env, want));
          if (x.el.paused) x.el.play().catch(Music.refused);
        } else if (!x.el.paused) x.el.pause();
      });
      // Nhạc hạ / lên dần trong khoảng nửa giây.
      const target = quiet ? 0 : any ? duck : 1;
      level += (target - level) * 0.12;
      if (Math.abs(target - level) < 0.01) level = target;
      Music.level(level);
    }
    return {
      set,
      tick,
      quiet: (on) => (quiet = !!on),
      has: () => clips.some((c) => !c.mute),
      duck: () => duck,
      exportList: () => clips.map((c) => ({ blob: c.blob, start: c.start, in: c.in, len: c.len, vol: c.vol, fi: c.fi, fo: c.fo, mute: c.mute, env: c.env })),
    };
  })();

  // ── Nhạc nền: CHỈ nhạc khách chọn ở tab Âm thanh (file từ máy hoặc bài thư viện) — không lấy nhạc
  // của thiệp (thường là YouTube, không ghép được vào video). Mặc định BẬT; trình duyệt chặn tự
  // phát tiếng (chưa có cú chạm nào) thì cờ `blocked` giữ im, nút loa hiện tắt, và cú chạm/phím
  // đầu tiên trong khung phát luôn. Phát KHỚP đồng hồ slide trong đoạn `cut` {start, in,
  // len|null, fi, fo} như giọng đọc (bài lặp; len null = tới hết slide; fi/fo = giây to dần / nhỏ dần).
  const Music = (() => {
    let cut = { start: 0, in: 0, len: null, fi: 0, fo: 0, vol: 1, env: [] };
    let audio = null;
    let fileUrl = "";
    let fileBlob = null; // file nhạc khách tải lên (trang cha gửi Blob) — bộ xuất đọc thẳng
    let loaded = null; // khoá nguồn đang nạp: nạp lại đúng nguồn đó thì giữ nguyên, nhạc không chạy lại từ đầu
    let want = true;
    let touched = false;
    let blocked = false; // trình duyệt từ chối phát (chưa có cú chạm) — chờ cú chạm đầu tiên
    let vol = 1; // mức nhạc hiện tại (Voice hạ xuống khi có giọng đọc)
    let env = 1; // hệ số to dần / nhỏ dần ở hai mép đoạn
    let resync = true; // vừa tua / nhảy cảnh / bấm phát: tick sau đặt nhạc khớp đúng đồng hồ
    let lastCT = -1; // canh nhạc kẹt: đang phát mà currentTime đứng yên quá STALL_MS thì nạp lại
    let movedAt = 0;
    let revivedAt = 0;
    const STALL_MS = 2000;
    const apply = () => {
      if (audio) audio.volume = Math.min(1, Math.max(0, vol * env));
    };

    function reset() {
      audio?.pause();
      if (fileBlob && fileUrl) URL.revokeObjectURL(fileUrl);
      audio = fileBlob = null;
      fileUrl = "";
    }

    // url: file nhạc thư viện; file = {id, blob} nhạc khách tải lên (thắng url). Rỗng = không nhạc.
    function load(url, file) {
      url = String(url || "").trim();
      const key = file?.blob ? `file:${file.id}` : url;
      if (key === loaded) return sync();
      loaded = key;
      reset();
      if (file?.blob) {
        fileBlob = file.blob;
        fileUrl = URL.createObjectURL(file.blob);
      } else if (url) fileUrl = url;
      if (fileUrl) {
        audio = new Audio(fileUrl);
        audio.loop = true;
        audio.preload = "auto";
        apply();
      }
      if (want) play();
      sync();
    }

    function play() {
      if (!want || !playing || exporting) return;
      audio?.play().catch(refused);
    }

    // play() bị từ chối vì chưa có cú chạm: thôi gọi lại mỗi khung hình, nút loa về trạng thái tắt.
    function refused(e) {
      if (e?.name !== "NotAllowedError" || blocked) return;
      blocked = true;
      sync();
    }

    function pause() {
      audio?.pause();
    }

    // Cú chạm đầu tiên (trừ chính nút nhạc — nút đó tự quyết) mở khoá tiếng; khách đã tự tắt
    // bằng nút loa thì giữ tắt.
    function first(e) {
      if (touched || (!audio && !Voice.has())) return;
      if (e.target?.closest?.('[data-sl="music"]')) return;
      touched = true;
      blocked = false;
      play();
      sync();
    }
    addEventListener("pointerdown", first, true);
    addEventListener("keydown", first, true);

    // tt = giây trong slide; run = đang phát và đang bật tiếng. Ngoài đoạn thì im. Trả độ lệch
    // (giây, nhạc − slide) để đồng hồ slide bám theo; chỉ tua nhạc khi vừa tua/nhảy cảnh hoặc
    // lệch quá 1,5 giây (tính vòng lặp của bài).
    function tick(tt, run) {
      if (!audio) return 0;
      const end = cut.len == null ? (P ? P.total : Infinity) : cut.start + cut.len;
      if (!run || tt < cut.start || tt >= end) {
        if (!audio.paused) audio.pause();
        resync = true;
        return 0;
      }
      const e = cut.vol * fadeGain(tt - cut.start, end - cut.start, cut.fi, cut.fo) * envGain(cut.env, cut.in + tt - cut.start);
      if (Math.abs(e - env) >= 0.005 || (e !== env && (e === 0 || e === 1))) {
        env = e;
        apply();
      }
      let drift = 0;
      const d = audio.duration;
      if (Number.isFinite(d) && d > 0 && !audio.seeking) {
        const want = (cut.in + tt - cut.start) % d;
        let off = audio.currentTime - want;
        if (off > d / 2) off -= d;
        else if (off < -d / 2) off += d;
        if (Math.abs(off) > (resync ? 0.05 : 1.5)) {
          try {
            audio.currentTime = want;
          } catch (e) {}
        } else if (!audio.paused && audio.readyState >= 3) drift = off;
        resync = false;
      }
      // iPhone đôi khi kẹt hẳn sau một lần tua (seeking mãi không xong, nhất là file blob:) — nạp
      // lại CHÍNH thẻ đó (thẻ mới phải có cú chạm mới phát được) rồi tua lại.
      const now = performance.now();
      const ct = audio.currentTime;
      if (audio.paused || ct !== lastCT) {
        lastCT = ct;
        movedAt = now;
      } else if (now - movedAt > STALL_MS && now - revivedAt > STALL_MS * 2) {
        revivedAt = movedAt = now;
        resync = true;
        audio.load();
      }
      if (audio.paused && !blocked) audio.play().catch(refused);
      return drift;
    }

    return {
      load,
      play,
      pause,
      tick,
      resync: () => (resync = true),
      setCut(c) {
        const n = (v) => Math.max(0, Number(v) || 0);
        // vol: mức của track Nhạc nền (đã tính tắt tiếng / solo ở trang cha); env: đường âm lượng.
        cut = { start: n(c?.start), in: n(c?.in), len: c?.len == null ? null : n(c.len), fi: n(c?.fi), fo: n(c?.fo), vol: c?.vol == null ? 1 : Math.min(1, n(c.vol)), env: envList(c?.env) };
      },
      exportCut: () => ({ ...cut }),
      has: () => !!audio,
      isOn: () => (!!audio || Voice.has()) && want && !blocked,
      wanted: () => want && !blocked,
      refused,
      // Bấm phát từ trang cha (dòng thời gian Giọng đọc) cũng là lúc bật tiếng.
      enable() {
        touched = true;
        blocked = false;
        want = true;
        play();
        sync();
      },
      level(v) {
        if (Math.abs(v - vol) < 0.005) return;
        vol = v;
        apply();
      },
      // Nguồn cho bộ xuất: Blob nếu là file tải lên (CSP chặn fetch URL blob:), không thì URL.
      exportSrc: () => fileBlob || fileUrl,
      // Đang bị chặn thì nút loa (đang hiện tắt) là cú bật.
      toggle() {
        touched = true;
        want = blocked || !want;
        blocked = false;
        want ? play() : pause();
        sync();
      },
    };
  })();

  // ── Toàn màn hình ──
  // Trong khung của trang /tao-slide/ thì nhờ trang cha phóng cả iframe (cú bấm ở đây
  // cũng kích hoạt trang cha); iPhone không có Fullscreen API → trang cha phủ kín bằng CSS.
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const CAN_FS =
    !!(root.requestFullscreen || root.webkitRequestFullscreen) &&
    !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  let pseudoFull = false;

  function full() {
    if (EMBED) {
      post({ type: "cx-slide-full" });
      return;
    }
    if (!CAN_FS) return;
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const r = (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      r?.catch?.(() => {});
    }
  }
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("webkitfullscreenchange", sync);

  // ── Xuất video ──
  // Trang cha gửi {type:"cx-slide-export", height: 1080|2160|"tiktok"}; tiến độ báo ngược bằng cx-slide-export-state
  // (run · done kèm Blob · error · cancel). Lúc xuất đồng hồ xem trước đứng, nhạc tắt.
  let exporting = null;

  async function exportVideo(height) {
    if (exporting || !P || !window.CXSlideExport) return;
    exporting = new AbortController();
    sync();
    const wasPlaying = playing;
    Music.pause();
    post({ type: "cx-slide-export-state", state: "run", p: 0 });
    // Lý do video thiếu tiếng: "codec" (máy không mã hoá được tiếng) · "decode" (không đọc được
    // file nhạc / giọng) · "music" (có giọng nhưng không đọc được file nhạc) · "voice" (có đoạn
    // giọng đọc hỏng bị bỏ) · "" (đủ tiếng, hoặc slide không có tiếng nào).
    let mute = "";
    try {
      const blob = await CXSlideExport.run(P, {
        height,
        audioUrl: Music.exportSrc(),
        musicCut: Music.exportCut(),
        voices: Voice.exportList(),
        duck: Voice.duck(),
        signal: exporting.signal,
        onProgress: (p) => post({ type: "cx-slide-export-state", state: "run", p }),
        onAudio: (a) => {
          if (!a.ok) mute = a.reason;
          else if (a.lost) mute = "voice";
          else if (Music.exportSrc() && !a.music) mute = "music";
        },
      });
      post({ type: "cx-slide-export-state", state: "done", blob, mute });
      if (!EMBED) _download(blob, height === "tiktok" ? "slide-cuoi-tiktok.mp4" : `slide-cuoi-${height}p.mp4`);
    } catch (e) {
      post({
        type: "cx-slide-export-state",
        state: e.code === "ABORTED" ? "cancel" : "error",
        code: e.code || "",
        message: String(e.message || e),
      });
    } finally {
      exporting = null;
      sync();
      if (wasPlaying) Music.play();
    }
  }

  function _download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // Khổ nào máy mã hoá được — trang cha khoá lựa chọn 4K khi máy không làm nổi.
  async function caps() {
    const X = window.CXSlideExport;
    const ok = X?.supported() ? await Promise.all([X.pickCodec(1080, W / H), X.pickCodec(2160, W / H), X.pickCodec("tiktok")]) : [];
    const audio = X?.audioCodec ? await X.audioCodec().catch(() => "") : "";
    post({ type: "cx-slide-caps", h1080: !!ok[0], h2160: !!ok[1], tiktok: !!ok[2], audio });
  }

  // ── Dữ liệu ──
  let gen = 0;

  let cur = null; // thiệp đang chiếu
  // Nhạc khách chọn ở tab Nhạc của trang cha: {id, blob} (file từ máy) · {url} (thư viện) ·
  // null = không có nhạc.
  let musicPick = null;
  function setMusic(m) {
    musicPick = m?.blob instanceof Blob && m.id ? { id: String(m.id), blob: m.blob } : m?.url ? { url: String(m.url) } : null;
    Music.setCut(m?.cut);
  }
  function applyMusic() {
    if (musicPick?.blob) Music.load("", musicPick);
    else if (musicPick?.url) Music.load(musicPick.url);
    else Music.load("");
  }
  let texts = {}; // chữ người dùng sửa ở trang cha, theo khoá khối của mẫu
  let timing = {}; // thời lượng khách kéo ở trang cha: {scale, scenes: {id cảnh: giây}}

  // Đổi thời lượng: đặt lại mốc các cảnh, đứng nguyên ở cảnh đang chiếu (đang dừng thì ở trạng
  // thái chữ đã hiện đủ, đang chạy thì giữ vị trí trong cảnh).
  function setTiming(m) {
    timing = m && typeof m === "object" ? m : {};
    if (!P || exporting) return;
    const { i: i0, lt: lt0 } = local();
    const id = P.scenes[i0]?.id;
    E.retime(P, timing);
    // Giữ cảnh đang chiếu theo id (xoá / khôi phục cảnh làm lệch số thứ tự); cảnh đó vừa bị xoá thì
    // đứng ở cảnh kế chỗ nó.
    let i = P.scenes.findIndex((s) => s.id === id);
    const lt = i < 0 ? 0 : lt0;
    if (i < 0) i = Math.min(i0, P.scenes.length - 1);
    t = playing ? P.starts[i] + Math.min(lt, P.scenes[i].dur - 0.05) : settled(i);
    idx = -1;
    draw();
    report(true);
  }
  let photos = {}; // id cảnh → {src: blob URL, focal} của ảnh khách tải lên ở trang cha
  const photoUrls = new Map(); // id ảnh (trang cha đặt) → blob URL, để khỏi tạo lại mỗi lần gửi

  // m = {id cảnh: {id, blob, focal}}. Blob qua postMessage là bản sao mới mỗi lần nên nhận ảnh theo
  // `id`; URL của ảnh không còn dùng thì nhả.
  function setPhotos(m) {
    const next = {};
    const keep = new Set();
    Object.entries(m && typeof m === "object" ? m : {}).forEach(([k, v]) => {
      if (!v?.id || !(v.blob instanceof Blob)) return;
      if (!photoUrls.has(v.id)) photoUrls.set(v.id, URL.createObjectURL(v.blob));
      const f = v.focal;
      const focal = Number.isFinite(f?.x) && Number.isFinite(f?.y) ? { x: f.x, y: f.y } : null;
      next[k] = { src: photoUrls.get(v.id), focal };
      keep.add(v.id);
    });
    photoUrls.forEach((url, id) => {
      if (keep.has(id)) return;
      URL.revokeObjectURL(url);
      photoUrls.delete(id);
    });
    photos = next;
  }

  // keep = cảnh nên đứng lại sau khi dựng (sửa chữ thì ở nguyên cảnh đang sửa, không chạy lại).
  async function load(w, keep) {
    const my = ++gen;
    cur = w || {};
    const proj = await E.build(D, cur, texts, photos, timing);
    if (my !== gen) return;
    P = proj;
    const k = Number.isInteger(keep) && keep >= 0 && keep < P.scenes.length ? keep : -1;
    t = k < 0 ? (playing ? 0 : settled(0)) : playing ? P.starts[k] : settled(k);
    idx = -1;
    snap = null;
    const bg = w.cover_image_url || (w.gallery_images || [])[0];
    backdrop.style.backgroundImage = bg ? `url(${JSON.stringify(getImageUrl(bg))})` : "";
    applyMusic();
    fit();
    report(true);
    sync();
    // Mẫu không có chữ nào (chỉ ảnh) thì chip gợi ý chỉ nói tới ảnh.
    const anyText = P.all.some((s) => s.texts?.length);
    hint.querySelector("span").textContent = anyText ? "Bấm vào chữ hoặc ảnh để sửa" : "Bấm vào ảnh để đổi ảnh";
    if (EMBED && !hinted) {
      hinted = true;
      hintUntil = performance.now() + 2600;
    }
  }

  async function demo() {
    const my = ++gen;
    // preview-data.js đọc ảnh/chữ mẫu theo tên mẫu THIỆP lấy từ URL — trang slide không
    // nằm dưới /public/themes/ nên khai thẳng tên đó (CX_SLIDE.demo).
    if (D.demo) window.currentThemeName = () => D.demo;
    const w = typeof cxPreviewWedding === "function" ? await cxPreviewWedding() : { is_active: true };
    if (my === gen) load(w);
  }

  addEventListener("message", (e) => {
    if (e.source !== window.parent || e.origin !== location.origin) return;
    const m = e.data || {};
    if (m.type === "cx-slide-data") {
      texts = m.texts && typeof m.texts === "object" ? m.texts : {};
      timing = m.timing && typeof m.timing === "object" ? m.timing : {};
      Voice.set(m.voice?.clips, m.voice?.duck);
      setPhotos(m.photos);
      setMusic(m.music);
      m.wedding ? load(m.wedding) : demo();
    } else if (m.type === "cx-slide-texts" && cur) {
      texts = m.texts && typeof m.texts === "object" ? m.texts : {};
      if (!exporting) load(cur, Number.isInteger(m.index) ? m.index : idx);
    } else if (m.type === "cx-slide-music-cut") {
      // Kéo khối nhạc trên dòng thời gian: chỉ đổi đoạn phát, không nạp lại bài.
      if (!exporting) Music.setCut(m.cut);
    } else if (m.type === "cx-slide-music") {
      if (exporting) return;
      setMusic(m.music);
      if (cur) {
        applyMusic();
        report(true);
      }
    } else if (m.type === "cx-slide-photos" && cur) {
      if (exporting) return;
      setPhotos(m.photos);
      load(cur, Number.isInteger(m.index) ? m.index : idx);
    } else if (m.type === "cx-slide-voice") {
      if (exporting) return;
      Voice.set(m.voice?.clips, m.voice?.duck);
      sync();
    } else if (m.type === "cx-slide-quiet") {
      Voice.quiet(m.on);
    } else if (m.type === "cx-slide-seek") {
      if (!exporting) seek(m.t, !!m.pause);
    } else if (m.type === "cx-slide-play") {
      if (exporting || !P) return;
      if (m.on) {
        Music.enable();
        play();
      } else pause();
    } else if (m.type === "cx-slide-timing") {
      setTiming(m.timing);
    } else if (m.type === "cx-slide-go" && Number.isInteger(m.index)) {
      show(m.index, !!m.pause);
      if (m.pause) pause();
    }
    else if (m.type === "cx-slide-export" && (m.height === 1080 || m.height === 2160 || m.height === "tiktok")) exportVideo(m.height);
    else if (m.type === "cx-slide-export-cancel") exporting?.abort();
    else if (m.type === "cx-slide-act" && ["prev", "next", "music"].includes(m.k)) {
      if (!exporting && P) act(m.k);
    }
    else if (m.type === "cx-slide-full-state") {
      pseudoFull = !!m.on;
      sync();
    }
  });

  fit();
  sync();
  if (EMBED) {
    post({ type: "cx-slide-ready" });
    caps();
  } else demo();
})();
