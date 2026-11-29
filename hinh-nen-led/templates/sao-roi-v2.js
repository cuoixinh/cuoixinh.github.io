// Nền sân khấu "Sao Rơi V2" (1280×720): MỘT cảnh chạy vòng, tông bạc–xanh băng. Chữ lồng hai chữ cái
// đầu tên (có quỹ đạo elip bao quanh) giữa một vòng bụi sao lớn, tên hai người viết tay nối bằng cặp
// nhẫn tự vẽ, ngày cưới bên dưới; đáy màn là dải ngân hà xoắn ốc nghiêng xoay chậm (phần tử `galaxy`
// của bộ vẽ). Chỉ KHAI cảnh (đăng ký vào CX_LED_TEMPLATES).

(function () {
  const K = window.CXLedKit;
  const W = 1280;
  const H = 720;
  const C = {
    abyss: "#03050D",
    star: "#F4F6FF",
    frost: "#C9D2EE",
    haze: "150, 170, 235",
    // Bóng sau chữ: chữ đứng trên bụi sao sáng vẫn rõ khi nhìn từ cuối hội trường.
    shade: "rgba(2, 4, 14, 0.92)",
    glow: "rgba(200, 214, 255, 0.7)",
  };
  const ML = '"MoonLight", "Playfair Display", serif';
  const PS = '"Pinyon Script", cursive';
  const F = {
    mono: { family: ML, size: 196 },
    name: { family: PS, size: 84 },
    date: { family: ML, size: 46 },
  };
  const DUR = 40;
  const OUT = 2;
  const A = (k, n, o) => K.A(k, n, { out: OUT, ...o });

  // Trời đêm: không mây, bụi sao dồn thành một dải ngang mỏng ở đường chân trời (sau hàng tên),
  // sao sáng trôi rất chậm, thỉnh thoảng một sao băng.
  const SKY = {
    type: "sky", seed: 23, bg: C.abyss, nebula: false,
    band: { x: 640, y: 430, angle: 0, width: 70 }, dust: 2200, n: 140, drift: 5, meteors: 9,
  };
  // Vòng bụi sao lớn quanh chữ lồng (xoay ngược chiều) + dải ngân hà xoắn ốc ở đáy — điểm nhấn của mẫu.
  const HALO = { type: "galaxy", seed: 5, x: 640, y: 204, r: 700, tilt: 0.2, rot: -3, hole: 0.5, arms: 2, wind: 2.6, n: 2600, spin: -4, haze: 0.035, dot: 1.4, alpha: 0.8, rgb: C.haze };
  const SPIRAL = { type: "galaxy", seed: 11, x: 640, y: 636, r: 540, tilt: 0.26, rot: -5, hole: 0, arms: 2, wind: 5.2, n: 4200, spin: 4.5, core: 240, haze: 0.1, dot: 1.6, rgb: C.haze };

  (window.CX_LED_TEMPLATES ||= []).push({
    id: "sao-roi-v2",
    name: "Sao Rơi V2",
    desc: "Chữ lồng giữa dải ngân hà xoắn ốc xoay chậm, tông bạc",
    poster: 12,
    w: W,
    h: H,
    bg: C.abyss,
    fade: 2.2,
    demo: "romantic-blush",
    fonts: [`400 196px ${ML}`, `400 46px ${ML}`, `400 84px ${PS}`],
    scenes: buildScenes,
  });

  // Chữ cái đầu của TÊN GỌI (chữ cuối của họ tên), bỏ dấu thanh/mũ nhưng giữ Đ.
  const initial = (s) => {
    const last = String(s).trim().split(/\s+/).pop() || "";
    const ch = Array.from(last)[0] || "";
    return ch === "đ" || ch === "Đ" ? "Đ" : ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleUpperCase("vi");
  };

  // Cặp nhẫn lồng nhau làm vật ngăn giữa hai tên: nhẫn trái đứng (có hạt kim cương), nhẫn phải
  // nghiêng thành elip — rộng s.
  function rings(o) {
    return (cx, cy, s, anim) => {
      const ell = (x, y, rx, ry, deg) => {
        const t = (deg * Math.PI) / 180;
        return K.ring(0, 0, rx, ry, -90, 270, 96).map(([u, v]) => [x + u * Math.cos(t) - v * Math.sin(t), y + u * Math.sin(t) + v * Math.cos(t)]);
      };
      const ax = cx - s * 0.13;
      const ay = cy + s * 0.05;
      const r = s * 0.21;
      const d = s * 0.065;
      const gem = [[ax, ay - r - d * 2.2], [ax + d, ay - r - d * 1.1], [ax, ay - r + d * 0.1], [ax - d, ay - r - d * 1.1], [ax, ay - r - d * 2.2]];
      return K.stroke([ell(ax, ay, r, r, 0), ell(cx + s * 0.14, cy + s * 0.06, s * 0.22, s * 0.13, -24), gem], { color: o.color, lw: 1.6, glow: o.glow, blur: 8, anim });
    };
  }

  function buildScenes(w, L) {
    const [G, B] = K.names(w);
    const d = K.when(w);
    const scenes = [];
    const S = K.stage(L, "galaxy", "#0A1130");
    S.add(SKY, HALO, SPIRAL);

    // Chữ lồng: hai chữ cái chồng lên nhau (khoảng cách âm), chữ trái nhích lên, chữ phải hạ xuống;
    // quanh cụm là một quỹ đạo elip mảnh vẽ dần. Mỗi chữ cái sửa riêng được ở tab Cảnh.
    const mono = S.col(
      [{ pair: [initial(G), initial(B)], sep: "", gap: -0.16, font: F.mono, color: C.star, lh: 1, align: "center", shadow: C.shade, anim: A("zoom", 1, { s0: 1.12, t: 2.6 }) }],
      340, W - 680, 84, 334, "m",
    );
    const letters = mono.filter((el) => el.type === "text" && el.lines[0]);
    if (letters.length === 2) {
      letters[0].y -= 22;
      letters[1].y += 22;
    }
    if (letters.length) {
      const x0 = Math.min(...letters.map((el) => el.x));
      const x1 = Math.max(...letters.map((el) => el.x + el.w));
      const cx = (x0 + x1) / 2;
      const cy = letters.reduce((n, el) => n + el.y + el.h / 2, 0) / letters.length;
      const rx = Math.max(150, (x1 - x0) / 2 + 70);
      // Elip nghiêng -14°, hở một khúc phía trên bên phải để nét không cắt ngang thân chữ.
      const t = (-14 * Math.PI) / 180;
      const orbit = K.ring(0, 0, rx, rx * 0.3, 200, 500, 160).map(([u, v]) => [cx + u * Math.cos(t) - v * Math.sin(t), cy + 24 + u * Math.sin(t) + v * Math.cos(t)]);
      S.add(K.stroke([orbit], { color: "rgba(220, 228, 255, 0.75)", lw: 1.2, glow: C.glow, blur: 10, anim: A("draw", 6, { t: 3.2 }) }));
    }

    // Tên hai người (viết tay, hiện lần lượt từng chữ cái) + nhẫn ở giữa, ngày cưới bên dưới.
    S.col(
      [
        { pair: [G, B], sep: rings({ color: C.star, glow: C.glow }), sepW: 1.3, gap: 0.3, sepAnim: A("draw", 14, { t: 2.2 }), font: F.name, color: C.star, lh: 1.25, align: "center", shadow: C.shade, anim: A("letters", 10) },
        d && { text: d.num("."), font: F.date, color: C.frost, lh: 1.2, mt: 6, ls: 8, align: "center", shadow: C.shade, anim: A("track", 22, { ls0: 26 }) },
      ],
      120, W - 240, 360, 540,
    );
    K.push(scenes, "galaxy", "Sao rơi V2", DUR, S);
    return scenes;
  }
})();
