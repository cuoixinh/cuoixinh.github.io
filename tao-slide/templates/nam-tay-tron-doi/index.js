// Slide sân khấu "Mẫu 05" (nam-tay-tron-doi): kiểu PHIM ĐIỆN ẢNH / trailer — khung anamorphic hai dải đen, hạt
// phim, vệt sáng hắt; 27 cảnh, 100 ô ảnh: cảnh chậm xen chuỗi cắt nhanh (10 ảnh/3 giây, nháy, tăng tốc). Chữ ngắn
// rải rác kiểu phim: phụ đề, chữ nhảy theo nhịp cắt, chữ lớn ngang ảnh, lời cạnh chân dung, tên đôi uyên ương.
// Ba tỉ lệ: 16:9 (1280×720, vùng hình 2.39:1), vuông 1:1 (`?ratio=1x1`), dọc 9:16 (`?ratio=9x16`, vùng hình 2:3)
// — bố cục tính theo vùng hình nên cảnh nào cũng giữ đúng khoá chữ + số ô ảnh ở mọi tỉ lệ.
// Dải đen/hạt phim/viền tối là lớp `fx` của bộ vẽ (phủ trên mọi cảnh, chuyển cảnh không kéo theo).

(function () {
  const RT = new URLSearchParams(location.search).get("ratio");
  const SQ = RT === "1x1";
  const TALL = RT === "9x16";
  const W = SQ || TALL ? 1080 : 1280;
  const H = TALL ? 1920 : SQ ? 1080 : 720;
  const BAR = TALL ? 150 : SQ ? 120 : 92;
  // Vùng hình giữa hai dải đen; LAND = vùng hình nằm ngang (chia ảnh theo cột, khung dọc chia theo hàng).
  const B = { x: 0, y: BAR, w: W, h: H - BAR * 2 };
  const LAND = B.w > B.h;
  const GAP = 6;
  const pad = TALL ? 72 : 96;
  const C = {
    black: "#000000",
    ivory: "#F1E9DC",
    smoke: "#B3A99C",
    empty: "#1A1816",
    shade: "rgba(0, 0, 0, 0.6)",
    leak: "rgba(255, 140, 64, 0.22)",
  };
  const NS = '"Noto Serif Display", "Times New Roman", serif';
  const BV = '"Be Vietnam Pro", "Helvetica Neue", sans-serif';
  const K = TALL ? 1.25 : 1;
  const F = {
    title: { family: NS, size: 72, weight: 200 },
    amp: { family: NS, size: 40, weight: 200, style: "italic" },
    intro: { family: NS, size: 62, weight: 200 },
    date: { family: BV, size: 18, weight: 300 },
    word: { family: NS, size: 320, weight: 900 },
    names: { family: NS, size: 26, weight: 200 },
    sub: { family: NS, size: 32, weight: 300, style: "italic" },
    kin: { family: NS, size: 80, weight: 300 },
    huge: { family: NS, size: 168, weight: 200, style: "italic" },
    side: { family: NS, size: 48, weight: 200, style: "italic" },
    role: { family: NS, size: 26, weight: 200, style: "italic" },
  };
  Object.values(F).forEach((f) => (f.size = Math.round(f.size * K)));
  // Nhịp trễ: 1 = 0.15 giây · at: trễ tính thẳng bằng giây (cảnh cắt nhanh canh theo giây).
  const A = (k, n, o) => ({ k, d: n * 0.15, ...o });
  const at = (k, d, o) => ({ k, d, ...o });

  window.CX_SLIDE = {
    id: "nam-tay-tron-doi",
    w: W,
    h: H,
    bg: C.black,
    fade: 1.2,
    demo: "moody-cinematic",
    fonts: [`200 72px ${NS}`, `italic 200 40px ${NS}`, `italic 300 32px ${NS}`, `300 80px ${NS}`, `900 320px ${NS}`, `300 18px ${BV}`],
    fx: { bars: { h: BAR }, vignette: { alpha: 0.55, inner: 0.5 }, grain: { alpha: 0.09, fps: 12 } },
    scenes: buildScenes,
  };

  const _day = (s) => (s ? new Date(s + "T00:00:00") : null);
  const _pad = (n) => String(n).padStart(2, "0");

  // Kho ảnh: album của thiệp quay vòng (thiếu ảnh thì lặp lại); album rỗng thì lấy ảnh bìa,
  // ảnh cô dâu/chú rể, ảnh chuyện tình.
  function _pool(w) {
    const fps = w.image_focal_points || {};
    const one = (field) => (w[field] ? { file: w[field], fp: fps[field] } : null);
    let all = (Array.isArray(w.gallery_images) ? w.gallery_images : [])
      .filter(Boolean)
      .map((file) => ({ file, fp: fps.gallery_images?.[file] }));
    if (!all.length) {
      const story = (Array.isArray(w.love_story) ? w.love_story : [])
        .filter((ev) => ev?.image_url)
        .map((ev) => ({ file: ev.image_url, fp: ev.focal_point }));
      all = [one("cover_image_url"), one("bride_image_url"), one("groom_image_url"), ...story].filter(Boolean);
    }
    let at = 0;
    const next = () => (all.length ? all[at++ % all.length] : { file: "", fp: null });
    return { next, own: (field) => one(field) || next() };
  }

  // Một cảnh đang dựng. Mọi chữ qua S.t (khoá `<sid>.<tên>`, sửa thành rỗng là bỏ khối), mọi ảnh qua
  // S.img (ô `<sid>.p<n>`) — thêm chữ hay ảnh không qua đây là chỗ đó không sửa được.
  function _stage(sid, label, L, pool) {
    const texts = [];
    const seen = new Set();
    const photos = [];
    const els = [];
    const S = {
      sid,
      t(name, def, style) {
        const key = `${sid}.${name}`;
        const own = L.texts?.[key];
        const text = typeof own === "string" ? own : String(def ?? "");
        if (!seen.has(key)) {
          seen.add(key);
          texts.push({ key, text, def: String(def ?? "") });
        }
        return text.trim() ? { ...style, text, key } : null;
      },
      img(n, rect, anim, ph) {
        const key = `${sid}.p${n}`;
        const src0 = ph || pool.next();
        const def = src0.file ? getImageUrl(src0.file) : "";
        const mine = L.photos?.[key];
        photos.push({ key, def, w: rect.w, h: rect.h });
        const el = {
          type: "image", kb: "in", ...rect, src: mine?.src || def, focal: mine ? mine.focal : src0.fp,
          empty: C.empty, edit: key, anim,
        };
        els.push(el);
        return el;
      },
      // Bản mờ của ảnh `of` phủ cả vùng hình phía sau (cùng ô ảnh: khách đổi ảnh là đổi cả hai).
      echo(of, alpha, anim) {
        els.splice(els.indexOf(of), 0, { ...of, ...B, kb: true, alpha, anim });
      },
      rect(r, fill, anim) {
        const el = { type: "rect", ...r, fill, anim };
        els.push(el);
        return el;
      },
      // Loé trắng phủ vùng hình từ giây t0, tắt dần trong ~0.3 giây.
      flash(t0) {
        [[0, 0.07, 0.9], [0.07, 0.16, 0.5], [0.16, 0.28, 0.2]].forEach(([a, b, o]) => {
          S.rect(B, `rgba(255, 250, 242, ${o})`, at("fade", t0 + a, { t: 0.01 })).until = t0 + b;
        });
      },
      // Bóng tối dưới chân vùng hình cho chữ trắng đứng trên ảnh.
      floor(f, alpha, anim) {
        const h = Math.round(B.h * f);
        els.push({ type: "grad", x: 0, y: B.y + B.h - h, w: W, h, stops: [[0, "rgba(0,0,0,0)"], [1, `rgba(0,0,0,${alpha})`]], anim });
      },
      // Bóng tối từ một mép bên (right: mép phải) phủ rộng f vùng hình.
      side(f, alpha, right, anim) {
        const w = Math.round(W * f);
        const dark = `rgba(0,0,0,${alpha})`;
        const stops = right ? [[0, "rgba(0,0,0,0)"], [1, dark]] : [[0, dark], [1, "rgba(0,0,0,0)"]];
        els.push({ type: "grad", dir: "right", x: right ? W - w : 0, y: B.y, w, h: B.h, stops, anim });
      },
      // Vệt sáng hắt (light leak) trôi chậm quanh (x, y).
      leak(x, y, r, phase = 0, anim = A("fade", 4, { t: 2.4 })) {
        const el = { type: "orb", x, y, r, color: C.leak, dx: r * 0.3, dy: r * 0.1, phase, pulse: 0.1, anim };
        els.push(el);
        return el;
      },
      // Cột chữ; vạch (`line`) đi theo `align` của cột vì bộ dàn chữ luôn đặt vạch sát mép trái.
      col(blocks, x, w, top, bottom, align) {
        const out = L.column(blocks.filter(Boolean), { x, w, top, bottom, fit: true });
        out.forEach((el) => {
          if (el.type !== "line") return;
          if (align === "right") el.x = x + w - el.w;
          else if (align === "center") el.x = x + (w - el.w) / 2;
        });
        els.push(...out);
        return out;
      },
      // Phụ đề: một dòng nghiêng ở chân vùng hình (có bóng tối nền), hiện từ giây d.
      // Trả mọi phần tử vừa thêm (để đặt `until`).
      sub(name, def, d, o = {}) {
        const from = els.length;
        S.floor(0.45, 0.7, at("fade", Math.max(0, d - 0.4), { t: 1.2 }));
        S.col(
          [S.t(name, def, { font: F.sub, color: C.ivory, lh: 1.3, ls: 1, align: "center", shadow: C.shade, anim: at("lines", d, { t: 1.2, step: 0.3 }) })],
          pad, W - pad * 2, o.top ?? B.y + B.h - (TALL ? 280 : 132), o.bottom ?? B.y + B.h - (TALL ? 80 : 30), "center",
        );
        return els.slice(from);
      },
      // Chữ nhảy theo nhịp cắt: chữ thứ i giật vào ở giây times[i], hết lượt khi chữ kế hiện; chữ cuối đứng lại.
      kin(words, times) {
        S.rect(B, "rgba(0, 0, 0, 0.34)", at("fade", 0, { t: 0.01 }));
        words.forEach((wd, i) => {
          const out = S.col(
            [S.t(`w${i + 1}`, wd, { font: F.kin, color: C.ivory, lh: 1.15, ls: 6, align: "center", shadow: C.shade, anim: at("zoom", times[i], { s0: 1.18, t: 0.4 }) })],
            pad, W - pad * 2, B.y, B.y + B.h, "center",
          );
          if (i < words.length - 1) out.forEach((el) => (el.until = times[i + 1]));
        });
      },
      // dip (giây): cả cảnh tối dần về đen trong quãng cuối — ngắt hồi như phim.
      done(dur, tr, dip) {
        if (dip) els.forEach((el) => (el.anim = { ...(el.anim || { k: "fade", d: 0, t: 0.01 }), out: dip }));
        return { id: sid, dur, label, tr, texts, photos, els };
      },
    };
    return S;
  }

  // ── Ô ảnh trong vùng hình ──
  // Chia đôi theo chiều dài của vùng hình, phần đầu chiếm f.
  function _two(f) {
    if (LAND) {
      const a = Math.round((B.w - GAP) * f);
      return [{ x: 0, y: B.y, w: a, h: B.h }, { x: a + GAP, y: B.y, w: B.w - a - GAP, h: B.h }];
    }
    const a = Math.round((B.h - GAP) * f);
    return [{ x: 0, y: B.y, w: W, h: a }, { x: 0, y: B.y + a + GAP, w: W, h: B.h - a - GAP }];
  }
  // Ba ô: vùng hình ngang chia ba cột (mid: cột giữa to); khung dọc: một ô lớn + hai ô kề nhau, đổi trên/dưới theo k.
  function _three(k, mid) {
    if (LAND) {
      const fs = mid ? [0.3, 0.4, 0.3] : [1 / 3, 1 / 3, 1 / 3];
      const free = B.w - GAP * 2;
      let x = 0;
      return fs.map((f, n) => {
        const w = n === 2 ? W - x : Math.round(free * f);
        const r = { x, y: B.y, w, h: B.h };
        x += w + GAP;
        return r;
      });
    }
    const bh = Math.round((B.h - GAP) * 0.56);
    const sh = B.h - GAP - bh;
    const sw = (W - GAP) / 2;
    const top = k % 2 === 0;
    const by = top ? B.y : B.y + sh + GAP;
    const sy = top ? B.y + bh + GAP : B.y;
    return [{ x: 0, y: by, w: W, h: bh }, { x: 0, y: sy, w: sw, h: sh }, { x: sw + GAP, y: sy, w: sw, h: sh }];
  }
  // Ảnh chân dung 3:4 đặt lệch về một phần ba (đổi bên theo k); khung dọc thì giữa.
  function _inset(k) {
    if (!LAND) {
      const w = Math.round(W * 0.7);
      const h = Math.round(w * 4 / 3);
      return { x: (W - w) / 2, y: B.y + (B.h - h) / 2, w, h };
    }
    const h = B.h - (SQ ? 128 : 96);
    const w = Math.round(h * 0.75);
    const cx = W * (k % 2 ? 0.34 : 0.66);
    return { x: Math.round(cx - w / 2), y: B.y + (B.h - h) / 2, w, h };
  }

  // Lia máy: khung ngang lia dọc (ảnh cưới đa số dọc), khung dọc lia ngang.
  const KB = LAND ? ["in", "pan-u", true, "pan-d", "in", true] : ["in", "pan-r", true, "pan-l", "in", true];

  // ── Kiểu cảnh ──
  // Một ảnh phủ vùng hình, máy trôi chậm; cảnh chẵn lắng dần từ hơi gần (vào bằng cắt thẳng thì như cú máy mới).
  // tx.sub: phụ đề chân khung · tx.huge: một chữ thật lớn dãn rồi khép lại ngang ảnh.
  const single = (k, tx = {}) => (S) => {
    S.img(0, { ...B, kb: KB[k % KB.length] }, k % 2 ? null : A("zoom", 0, { s0: 1.07, t: 3, keep: true }));
    if (k % 3 === 1) S.leak(k % 2 ? W * 0.85 : W * 0.15, B.y + B.h * 0.3, B.h * 0.8, k);
    if (tx.sub) S.sub("sub", tx.sub, 1.4);
    if (tx.huge) {
      S.rect(B, "rgba(0, 0, 0, 0.22)", at("fade", 0.6, { t: 1.4 }));
      S.col(
        [S.t("big", tx.huge, { font: F.huge, color: C.ivory, lh: 1.1, ls: 4, align: "center", alpha: 0.92, shadow: C.shade, anim: at("track", 0.8, { ls0: 60, t: 3.2 }) })],
        pad, W - pad * 2, B.y, B.y + B.h, "center",
      );
    }
    return S.done(tx.huge ? 6 : 5.5);
  };

  // Hai ảnh tách bằng vạch đen mảnh, mở dần ngược chiều nhau; k lẻ chia lệch 60/40.
  const duo = (k, sub) => (S) => {
    const [a, b] = _two(k % 2 ? (k % 4 === 1 ? 0.6 : 0.4) : 0.5);
    const f1 = LAND ? "top" : "left";
    const f2 = LAND ? "bottom" : "right";
    S.img(0, { ...a, kb: "in" }, A("reveal", 0, { from: f1, t: 1.6, drift: 60 }));
    S.img(1, { ...b, kb: true }, A("reveal", 4, { from: f2, t: 1.6, drift: 60 }));
    if (sub) S.sub("sub", sub, 2.2);
    return S.done(6.5);
  };

  // Ba ảnh mở nối nhau; vùng hình ngang chia ba cột, khung dọc một ô lớn + hai ô nhỏ.
  const trio = (k, sub) => (S) => {
    _three(k, k % 2 === 1).forEach((r, n) => {
      const big = !LAND && n === 0;
      const from = LAND ? ((n + k) % 2 ? "bottom" : "top") : n === 1 ? "left" : "right";
      S.img(n, { ...r, kb: n % 2 ? true : "in" }, big ? A("zoom", 0, { s0: 1.12, t: 2.2, keep: true }) : A("reveal", n * 3, { from, t: 1.5, drift: 50 }));
    });
    if (sub) S.sub("sub", sub, 2.4);
    return S.done(7);
  };

  // Chân dung: ảnh sắc nét đặt trên bản tối mờ của chính nó.
  // cap: lời đặt vào khoảng trống cạnh ảnh (khung dọc: dưới ảnh), hiện từng dòng.
  const portrait = (k, cap) => (S) => {
    const box = _inset(k);
    const fg = S.img(0, { ...box, kb: "in" }, A("fade", 3, { t: 1.8 }));
    S.echo(fg, 0.2, A("fade", 0, { t: 2.4 }));
    if (cap) {
      const blk = S.t("cap", cap, { font: F.side, color: C.ivory, lh: 1.2, align: "center", shadow: C.shade, anim: at("lines", 1.6, { t: 1.4, step: 0.35 }) });
      if (!LAND) S.col([blk], pad, W - pad * 2, box.y + box.h + 24, B.y + B.h - 24, "center");
      else if (k % 2) S.col([blk], box.x + box.w + 40, W - pad - (box.x + box.w + 40), B.y, B.y + B.h, "center");
      else S.col([blk], pad, box.x - 40 - pad, B.y, B.y + B.h, "center");
    }
    return S.done(6.5);
  };

  // ── Ảnh thu nhỏ trên nền đen, đặt lệch nhau và trôi chậm (parallax) ──
  // Trôi đều suốt `t` giây từ cách đích `dist` px về phía `from`, mờ dần vào trong quãng đầu.
  const drift = (d, from, dist, t) => at("fly", d, { from, dist, t, ease: "linear" });
  const _34 = (h) => Math.round(h * 0.75);

  // Hai ảnh dọc song song, một cao một thấp, trôi ngược chiều; lời nằm ở khoảng trống cạnh ảnh cao.
  const stagger2 = (k, cap) => (S) => {
    const flip = k % 2 === 1;
    let a;
    let b;
    let txt;
    if (!LAND) {
      const h = Math.round(B.h * 0.46);
      const w = _34(h);
      a = { x: pad, y: B.y + 40, w, h };
      b = { x: W - pad - w, y: B.y + B.h - h - 40, w, h };
      if (flip) [a.x, b.x] = [b.x, a.x];
      txt = { x: flip ? pad : a.x + w + 32, y: a.y, w: W - pad * 2 - w - 32, h };
    } else if (B.w / B.h > 2) {
      const h = Math.round(B.h * 0.8);
      const w = _34(h);
      const gap = 40;
      const x0 = flip ? pad : W - pad - w * 2 - gap;
      a = { x: x0, y: B.y + 20, w, h };
      b = { x: x0 + w + gap, y: B.y + B.h - h - 20, w, h };
      txt = { x: flip ? x0 + w * 2 + gap + 40 : pad, y: B.y, w: W - pad * 2 - w * 2 - gap - 40, h: B.h };
    } else {
      const h = Math.round(B.h * 0.66);
      const w = _34(h);
      const x0 = Math.round((W - w * 2 - 40) / 2);
      a = { x: x0, y: B.y + 28, w, h };
      b = { x: x0 + w + 40, y: B.y + B.h - h - 28, w, h };
      if (flip) [a.x, b.x] = [b.x, a.x];
      txt = { x: Math.min(a.x, b.x) === a.x ? pad : a.x, y: a.y + h + 16, w: a.x === x0 ? x0 + w - pad : W - pad - a.x, h: B.y + B.h - (a.y + h) - 32 };
    }
    S.img(0, { ...a, kb: "in" }, drift(0, "bottom", 70, 6.5));
    S.img(1, { ...b, kb: true }, drift(0.4, "top", 70, 6.1));
    if (cap) {
      S.col(
        [S.t("cap", cap, { font: F.side, color: C.ivory, lh: 1.2, align: "center", anim: at("lines", 1.8, { t: 1.4, step: 0.35 }) })],
        txt.x, txt.w, txt.y, txt.y + txt.h, "center",
      );
    }
    return S.done(6.5);
  };

  // Ba ảnh cao thấp xen kẽ, trôi đan nhau; khung dọc xếp ziczac trái phải.
  const stagger3 = (k) => (S) => {
    const cells = [];
    if (LAND) {
      const gap = SQ ? 24 : 40;
      const w = SQ ? Math.round((W - 80 - gap * 2) / 3) : _34(Math.round(B.h * 0.74));
      const h = Math.round(w / 0.75);
      const x0 = Math.round((W - w * 3 - gap * 2) / 2);
      for (let n = 0; n < 3; n++) {
        const low = (n + k) % 2 === 1;
        cells.push({ x: x0 + n * (w + gap), y: low ? B.y + B.h - h - 20 : B.y + 20, w, h });
      }
    } else {
      const h = Math.round((B.h - 80) / 3) - 16;
      const w = Math.round(W * 0.62);
      for (let n = 0; n < 3; n++) {
        const right = (n + k) % 2 === 1;
        cells.push({ x: right ? W - pad - w : pad, y: B.y + 40 + n * (h + 24), w, h });
      }
    }
    cells.forEach((r, n) => {
      const from = LAND ? (n % 2 ? "top" : "bottom") : n % 2 ? "left" : "right";
      S.img(n, { ...r, kb: n % 2 ? true : "in" }, drift(n * 0.35, from, 60, 7 - n * 0.35));
    });
    return S.done(7);
  };

  // Hai ảnh chồng: ảnh lớn phía sau, ảnh nhỏ đè lệch góc phía trước (viền đen tách hai lớp), trôi ngược chiều.
  const overlap = (k) => (S) => {
    const flip = k % 2 === 1;
    let back;
    let front;
    if (LAND) {
      const bh = Math.round(B.h * 0.86);
      const bw = Math.round(bh * (SQ ? 0.8 : 1.25));
      const fh = Math.round(B.h * 0.56);
      const fw = _34(fh);
      const bx = Math.round(W * 0.5 - bw * 0.62);
      back = { x: bx, y: B.y + (B.h - bh) / 2 - 10, w: bw, h: bh };
      front = { x: bx + bw - Math.round(fw * 0.45), y: B.y + B.h - fh - 16, w: fw, h: fh };
    } else {
      const bw = Math.round(W * 0.8);
      const bh = Math.round(bw / 0.75);
      const fw = Math.round(W * 0.5);
      const fh = Math.round(fw / 0.75);
      back = { x: pad - 20, y: B.y + 70, w: bw, h: bh };
      front = { x: W - pad - fw + 20, y: B.y + B.h - fh - 60, w: fw, h: fh };
    }
    if (flip) {
      back.x = W - back.x - back.w;
      front.x = W - front.x - front.w;
    }
    S.img(0, { ...back, kb: "in" }, drift(0, flip ? "right" : "left", 80, 7));
    S.img(1, { ...front, kb: true, mat: 10, matColor: C.black }, drift(0.6, "bottom", 90, 6.4));
    return S.done(7);
  };

  // Dải phim: năm ảnh xếp hàng trôi đều ngang qua khung (khung dọc trôi lên).
  const filmstrip = (S) => {
    const n = 5;
    const gap = 28;
    if (LAND) {
      const h = Math.round(B.h * (SQ ? 0.6 : 0.64));
      const w = _34(h);
      const total = w * n + gap * (n - 1);
      const x0 = Math.round((W - total) / 2) - 120;
      for (let i = 0; i < n; i++) {
        S.img(i, { x: x0 + i * (w + gap), y: B.y + (B.h - h) / 2, w, h, kb: i % 2 ? true : "in" }, drift(0, "right", 260, 7.5));
      }
    } else {
      const w = Math.round(W * 0.64);
      const h = Math.round(w * 0.78);
      const total = h * n + gap * (n - 1);
      const y0 = B.y + Math.round((B.h - total) / 2) - 160;
      for (let i = 0; i < n; i++) {
        S.img(i, { x: (W - w) / 2, y: y0 + i * (h + gap), w, h, kb: i % 2 ? true : "in" }, drift(0, "bottom", 340, 7.5));
      }
    }
    return S.done(7.5);
  };

  // Chuỗi cắt nhanh: ảnh i hiện ở giây times[i] trong ô cells[i % số ô] và hết lượt (`until`) khi ảnh kế
  // trong CÙNG ô hiện — ảnh dưới không lộ ra lúc cảnh tối dần. o.on: mỗi ảnh chỉ sáng `on` giây rồi tắt
  // về đen (nháy) · o.punch: ảnh giật vào từ cỡ đó (chỉ dùng khi một ô phủ cả vùng hình, ô chia sẽ tràn).
  function _cuts(S, cells, times, o = {}) {
    const c = cells.length;
    times.forEach((t0, i) => {
      const anim = o.punch ? at("zoom", t0, { s0: o.punch, t: 0.35, keep: true }) : at("fade", t0, { t: 0.03 });
      const el = S.img(i, { ...cells[i % c], kb: KB[i % KB.length] }, anim);
      if (i === times.length - 1) return;
      if (o.on) el.until = t0 + o.on;
      else if (i + c < times.length) el.until = times[i + c] + 0.05;
    });
  }
  const _every = (n, step, from = 0) => Array.from({ length: n }, (_, i) => from + i * step);

  // Mười ảnh trong ba giây, phủ cả vùng hình; punch = mỗi cú cắt ảnh giật vào.
  // words: chữ nhảy theo nhịp cắt (mỗi chữ đứng ~1 giây).
  const rapid = (punch, words) => (S) => {
    _cuts(S, [B], _every(10, 0.3), { punch: punch ? 1.12 : 0 });
    if (words) S.kin(words, words.map((_, i) => 0.15 + i * 1.0));
    return S.done(4.5);
  };
  // Hai ô thay ảnh so le nhau, mười ảnh trong ba giây.
  const rapidSplit = (k) => (S) => {
    _cuts(S, _two(0.5 + (k % 2 ? 0.1 : 0)), _every(10, 0.3));
    return S.done(4.5);
  };
  // Ba ô thay ảnh xoay vòng, mười ảnh trong ba giây.
  const rapidGrid = (k) => (S) => {
    _cuts(S, _three(k, false), _every(10, 0.3));
    return S.done(4.5);
  };
  // Nháy: mỗi ảnh sáng 0.2 giây rồi tắt về đen, ảnh cuối loé trắng rồi đứng lại.
  const strobe = (S) => {
    const times = _every(10, 0.32);
    _cuts(S, [B], times, { on: 0.2, punch: 1.08 });
    S.flash(times[9]);
    S.rect(B, "rgba(0, 0, 0, 0.3)", at("fade", times[9], { t: 0.3 }));
    S.col(
      [S.t("big", "Just married", { font: F.huge, color: C.ivory, lh: 1.1, ls: 2, align: "center", shadow: C.shade, anim: at("zoom", times[9] + 0.05, { s0: 1.35, t: 0.7 }) })],
      pad, W - pad * 2, B.y, B.y + B.h, "center",
    );
    return S.done(5);
  };
  // Tăng tốc: nhịp cắt dồn dần từ nửa giây xuống một phần tám giây, loé trắng rồi ảnh cuối chìm về đen.
  const finale = (S) => {
    const gaps = [0.55, 0.5, 0.42, 0.36, 0.3, 0.25, 0.2, 0.16, 0.13, 0.12, 0.12];
    const times = [0];
    gaps.forEach((g) => times.push(times[times.length - 1] + g));
    _cuts(S, [B], times, { punch: 1.1 });
    S.flash(times[times.length - 1]);
    return S.done(6, undefined, 1.2);
  };

  // Giới thiệu nhân vật: ảnh riêng của chú rể/cô dâu, tên mảnh hiện ở góc dưới như phim giới thiệu vai.
  const intro = (ph, name, right) => (S) => {
    S.img(0, { ...B, kb: LAND ? (right ? "pan-d" : "pan-u") : right ? "pan-l" : "pan-r" }, A("zoom", 0, { s0: 1.06, t: 3, keep: true }), ph);
    S.floor(0.55, 0.6, A("fade", 4, { t: 2 }));
    if (LAND) S.side(0.6, 0.6, right, A("fade", 4, { t: 2 }));
    S.leak(right ? W * 0.1 : W * 0.9, B.y + B.h * 0.2, B.h * 0.7, right ? 2 : 0);
    const m = TALL ? 72 : 80;
    const w = Math.min(760, W - m * 2);
    const align = right ? "right" : "left";
    S.col(
      [
        { line: true, w: 48, color: C.ivory, anim: A("spread", 8, { t: 1.4 }) },
        S.t("name", name, { font: F.intro, color: C.ivory, lh: 1.2, ls: 3, mt: 20, align, shadow: C.shade, anim: A("track", 9, { ls0: 26, t: 2.8 }) }),
        S.t("role", right ? "the bride" : "the groom", { font: F.role, color: C.smoke, lh: 1.4, ls: 2, mt: 6, align, shadow: C.shade, anim: A("fade", 17, { t: 1.6 }) }),
      ],
      right ? W - m - w : m, w, B.y + B.h - (TALL ? 400 : 250), B.y + B.h - (TALL ? 90 : 44), align,
    );
    return S.done(7);
  };

  // Cỡ chữ để dòng `text` vừa khít bề ngang maxW (không vượt cỡ gốc của font) — chữ khách gõ dài ngắn đều đầy khung.
  let _mc = null;
  function _fitSize(text, font, ls, maxW) {
    _mc ||= document.createElement("canvas").getContext("2d");
    _mc.font = `${font.style || "normal"} ${font.weight} ${font.size}px ${font.family}`;
    const n = Array.from(text).length;
    const tw = _mc.measureText(text).width + ls * Math.max(0, n - 1);
    return tw > 0 ? Math.min(font.size, Math.floor((font.size * maxW) / tw)) : font.size;
  }

  function buildScenes(w, L) {
    const G = String(w.groom_name || "").trim() || "Chú rể";
    const Br = String(w.bride_name || "").trim() || "Cô dâu";
    const pool = _pool(w);
    const cd = _day(w.ceremony_date);
    const date = cd ? `${_pad(cd.getDate())}.${_pad(cd.getMonth() + 1)}.${cd.getFullYear()}` : "";
    // slam: tên dập vào từ cỡ lớn (đề mục sau loé trắng); không thì dãn chữ rồi khép lại.
    const names = (S, d, slam) => {
      const big = (n) => (slam ? A("zoom", d + n, { s0: 1.45, t: 0.9 }) : A("track", d + n, { ls0: 40, t: 3 }));
      return [
        S.t("groom", G, { font: F.title, color: C.ivory, lh: 1.15, ls: 4, align: "center", shadow: C.shade, anim: big(0) }),
        S.t("amp", "&", { font: F.amp, color: C.ivory, lh: 1.3, mt: 10, align: "center", shadow: C.shade, anim: A("fade", d + (slam ? 5 : 10), { t: 1.2 }) }),
        S.t("bride", Br, { font: F.title, color: C.ivory, lh: 1.15, ls: 4, mt: 10, align: "center", shadow: C.shade, anim: big(slam ? 6 : 14) }),
      ];
    };
    // ── Mở đầu (trailer): màn đen → vạch sáng mảnh mở ra giữa khung → ảnh bìa mở từ vạch đó → cắt về
    // đen → sáu ảnh nháy như nhịp tim dồn dần → khoảng lặng đen trước khi vào chuỗi cắt nhanh ──
    const open = (S) => {
      const lh = TALL ? 3 : 2;
      const lw = Math.round(W * 0.72);
      S.rect({ x: (W - lw) / 2, y: B.y + (B.h - lh) / 2, w: lw, h: lh }, C.ivory, at("reveal", 0.6, { from: "mid-x", t: 1.2 })).until = 2.5;
      S.leak(W / 2, B.y + B.h / 2, B.h * 0.6, 0, at("fade", 0.8, { t: 1 })).until = 2.5;
      const cover = S.img(0, { ...B, kb: "in" }, at("reveal", 1.9, { from: "mid-y", t: 1.1 }), pool.own("cover_image_url"));
      cover.until = 3.6;
      // Lời thì thầm: câu đầu trên vạch sáng, câu sau trên ảnh bìa.
      S.col(
        [S.t("line1", "Every love story is beautiful", { font: F.sub, color: C.ivory, lh: 1.3, ls: 2, align: "center", anim: at("fade", 0.9, { t: 0.9 }) })],
        pad, W - pad * 2, B.y + B.h / 2 - (TALL ? 140 : 96), B.y + B.h / 2 - 16, "center",
      ).forEach((el) => (el.until = 2.3));
      S.sub("line2", "but ours is my favorite", 2.4).forEach((el) => (el.until = 3.6));
      [3.9, 4.45, 4.9, 5.25, 5.5, 5.7].forEach((t0, i) => {
        S.img(i + 1, { ...B, kb: KB[i % KB.length] }, at("zoom", t0, { s0: 1.1, t: 0.3, keep: true })).until = t0 + (i < 3 ? 0.16 : 0.12);
      });
      return S.done(7);
    };

    // ── Đề mục: loé trắng, ảnh bìa lùi xa trong tối, tên hai người dập vào ──
    const title = (S) => {
      S.img(0, { ...B, kb: true, alpha: 0.36 }, at("zoom", 0, { s0: 1.3, t: 5, keep: true }), pool.own("cover_image_url"));
      S.leak(W * 0.18, B.y + B.h * 0.35, B.h * 0.9, 0, at("fade", 0.4, { t: 2 }));
      S.flash(0);
      S.col(names(S, 1, true), pad, W - pad * 2, B.y, B.y + B.h, "center");
      return S.done(8, undefined, 1.4);
    };

    // ── Đề mục kết: ảnh bìa lùi xa dần rồi chìm tối, tên hai người + ngày cưới ──
    const close = (S) => {
      S.img(0, { ...B, kb: true }, A("fade", 0, { t: 1.2 }), pool.own("cover_image_url"));
      S.rect(B, "rgba(0, 0, 0, 0.62)", A("fade", 10, { t: 2.6 }));
      S.leak(W * 0.82, B.y + B.h * 0.3, B.h * 0.9, 3);
      S.col(
        [
          ...names(S, 16),
          date && S.t("date", date, { font: F.date, color: C.smoke, lh: 1.4, ls: 8, mt: TALL ? 44 : 32, align: "center", anim: A("fade", 34, { t: 2 }) }),
        ],
        pad, W - pad * 2, B.y, B.y + B.h, "center",
      );
      return S.done(11, undefined, 1.8);
    };

    // ── Chữ lòng ảnh: ảnh tràn vùng hình, rồi chữ cực lớn thu dần về giữa trong khi nền ngoài chữ tối
    // lại — cuối cùng ảnh chỉ còn trong lòng chữ, tên hai người mảnh bên dưới. Ảnh trong chữ đứng yên. ──
    const loveWord = (S) => {
      const photo = S.img(0, { ...B, kb: "in" }, null);
      S.rect(B, C.black, at("fade", 1.3, { t: 1.8 }));
      const key = "word";
      const blk = S.t(key, "LOVE", { font: F.word, color: C.ivory, lh: 1.02, caps: true, align: "center", anim: at("zoom", 1.2, { s0: 5, t: 3, keep: true }) });
      if (blk) {
        // Khung dọc: một chữ liền (không dấu cách) 4–8 ký tự tách đôi thành hai dòng cho chữ to đầy khung.
        const one = blk.text.trim();
        const n = Array.from(one).length;
        if (!LAND && !/\s/.test(one) && n >= 4 && n <= 8) {
          const ch = Array.from(one);
          blk.text = ch.slice(0, Math.ceil(n / 2)).join("") + "\n" + ch.slice(Math.ceil(n / 2)).join("");
        }
        const lines = blk.text.toLocaleUpperCase("vi").split("\n");
        const f = L.font(`${S.sid}.${key}`, F.word);
        const cap = Math.round((B.h * (LAND ? 0.78 : 0.8)) / (lines.length * 1.02));
        const maxW = W - Math.round(W * 0.05) * 2;
        blk.font = { ...F.word, size: Math.min(cap, ...lines.map((l) => _fitSize(l, { ...f, size: 1000 }, 0, maxW))) };
      }
      const out = S.col(
        [
          blk,
          S.t("names", `${G} & ${Br}`, { font: F.names, color: C.ivory, lh: 1.4, ls: 8, mt: TALL ? 40 : 18, align: "center", anim: at("fade", 4.4, { t: 1.6 }) }),
        ],
        Math.round(W * 0.05), W - Math.round(W * 0.05) * 2, B.y, B.y + B.h, "center",
      );
      const word = out.find((el) => el.key === `${S.sid}.${key}`);
      if (word) word.photo = { src: photo.src, focal: photo.focal, kb: photo.kb, x: photo.x, y: photo.y, w: photo.w, h: photo.h };
      return S.done(8.5);
    };

    // [id, nhãn, hàm dựng, kiểu chuyển vào cảnh]. Ô ảnh lấy từ kho theo đúng thứ tự chiếu.
    const PLAN = [
      ["open", "Mở đầu", open],
      ["r1", "Cắt nhanh", rapid(true, ["two hearts", "one love", "one forever"]), "cut"],
      ["title", "Đề mục", title, "cut"],
      ["groom", "Chú rể", intro(pool.own("groom_image_url"), G, false), "fade"],
      ["bride", "Cô dâu", intro(pool.own("bride_image_url"), Br, true), "cut"],
      ["s1", "Cảnh rộng", single(0, { sub: "The first day of forever" }), "fade"],
      ["d1", "Hai khung", duo(0), "cut"],
      ["p1", "Chân dung", portrait(0, "you\n&\nme"), "fade"],
      ["r2", "Cắt nhanh 2", rapidSplit(0), "cut"],
      ["s2", "Cảnh rộng 2", single(1, { huge: "forever" }), "cut"],
      ["t1", "Ba khung", trio(0, "Every moment with you"), "split"],
      ["r3", "Cắt nhanh 3", rapid(false, ["and then", "there was", "us"]), "cut"],
      ["love", "Chữ lòng ảnh", loveWord, "cut"],
      ["p2", "Chân dung 2", portrait(1, "Since the day\nwe met"), "fade"],
      ["d2", "Hai ảnh lệch", stagger2(0, "Two souls,\none heart"), "fade"],
      ["r4", "Cắt nhanh 4", rapidGrid(0), "cut"],
      ["t2", "Ba ảnh so le", stagger3(0), "cut"],
      ["p3", "Chân dung 3", portrait(2, "Always\nyou"), "fade"],
      ["s4", "Cảnh rộng 4", single(3, { sub: "I choose you. Every single day." }), "cut"],
      ["r5", "Nháy", strobe, "cut"],
      ["d3", "Hai ảnh chồng", overlap(0), "cut"],
      ["p4", "Chân dung 4", portrait(3, "Our forever\nbegins today"), "fade"],
      ["t3", "Dải phim", filmstrip, "fade"],
      ["s5", "Cảnh rộng 5", single(4, { huge: "together" }), "cut"],
      ["r6", "Tăng tốc", finale, "cut"],
      ["s6", "Cảnh rộng 6", single(5, { sub: "Till the end of time" }), "fade"],
      ["close", "Kết", close, "fade"],
    ];
    return PLAN.map(([sid, label, fn, tr]) => {
      const s = fn(_stage(sid, label, L, pool));
      if (tr) s.tr = tr;
      return s;
    });
  }
})();
