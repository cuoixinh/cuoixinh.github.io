// Nền sân khấu "Sao Rơi V2" (1280×720): MỘT cảnh chạy vòng, tông bạc–xanh băng. Chữ lồng hai chữ cái
// đầu tên (có quỹ đạo elip bao quanh) giữa một vòng bụi sao lớn, tên hai người viết tay nối bằng cặp
// nhẫn tự vẽ, ngày cưới bên dưới; đáy màn là dải ngân hà xoắn ốc nằm ngang xoay chậm (phần tử `galaxy`
// của bộ vẽ). Chỉ KHAI cảnh (đăng ký vào CX_LED_TEMPLATES).

(function () {
  const K = window.CXLedKit;
  const W = 1280;
  const H = 720;
  const C = {
    abyss: "#040817",
    star: "#F4F6FF",
    frost: "#C9D2EE",
    haze: "150, 170, 235",
    // Bóng sau chữ: chữ đứng trên bụi sao sáng vẫn rõ khi nhìn từ cuối hội trường.
    shade: "rgba(2, 4, 14, 0.92)",
    glow: "rgba(200, 214, 255, 0.7)",
  };
  const ML = '"MoonLight", "Playfair Display", serif';
  // Tên viết tay: font tự host (styles/_fonts.css, có trong build.css của trang).
  const PS = '"PinyonScript", cursive';
  const F = {
    mono: { family: ML, size: 128 },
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
  // Vòng bụi sao lớn quanh chữ lồng (xoay ngược chiều) + dải ngân hà xoắn ốc nằm dẹt ở nửa dưới — điểm
  // nhấn của mẫu: cánh mảnh dày hạt cuộn gần hai vòng quanh lõi sáng nhỏ, đặt trên một đĩa bụi sao
  // mịn rộng hơn khung hình (DUST, quay cùng nhịp) để nửa dưới màn kín sao tới hai mép.
  const HALO = { type: "galaxy", seed: 5, x: 640, y: 176, r: 660, tilt: 0.21, rot: 0, hole: 0.58, arms: 3, wind: 2.6, armW: 0.6, diskF: 0.4, n: 7000, spin: -1, blend: 6, haze: 0.012, dot: 1.4, alpha: 0.9, glints: 0.002, live: 0.14, res: 0.5, rgb: C.haze };
  const DUST = { type: "galaxy", seed: 17, x: 640, y: 552, r: 1050, tilt: 0.17, rot: 0, hole: 0.06, arms: 2, wind: 6, curve: 4, armW: 2.6, diskF: 0.5, n: 22000, spin: 1.5, blend: 6, haze: 0.05, dot: 1.7, alpha: 1, glints: 0.0015, live: 0.07, res: 0.5, rgb: C.haze };
  const SPIRAL = { type: "galaxy", seed: 11, x: 640, y: 548, r: 620, tilt: 0.155, rot: 0, hole: 0, arms: 2, wind: 9, curve: 6, armW: 0.5, diskF: 0.06, n: 16000, spin: 1.5, blend: 6, core: 150, haze: 0.16, dot: 1.7, glints: 0.003, live: 0.16, rgb: C.haze };

  // Dải sáng xanh mờ nằm ngang sau hàng tên — đường chân trời giữa vòng sao trên và đĩa sao dưới.
  const HORIZON = { type: "grad", x: 0, y: 236, w: W, h: 150, stops: [[0, "rgba(70, 90, 160, 0)"], [0.5, "rgba(70, 90, 160, 0.16)"], [1, "rgba(70, 90, 160, 0)"]] };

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
    // Tên xem thử riêng — khớp video của mẫu ở màn mở đầu trang chủ (assets/videos/hero-led-*).
    demoWedding: { groom_name: "Quang Hùng", bride_name: "Minh Anh" },
    fonts: [`400 128px ${ML}`, `400 46px ${ML}`, `400 84px ${PS}`],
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
    S.add(SKY, HORIZON, HALO, DUST, SPIRAL);

    // Chữ lồng: hai chữ cái chồng lên nhau (khoảng cách âm), chữ trái nhích lên, chữ phải hạ xuống;
    // quanh cụm là một quỹ đạo elip mảnh vẽ dần. Mọi dòng chữ thành hình từ các ngôi sao bay về
    // (hiệu ứng `stars`). Mỗi chữ cái sửa riêng được ở tab Cảnh.
    const mono = S.col(
      [{ pair: [initial(G), initial(B)], sep: "", gap: -0.16, font: F.mono, color: C.star, lh: 1, align: "center", shadow: C.shade, anim: A("stars", 1, { t: 4, n: 800 }) }],
      340, W - 680, 76, 266, "m",
    );
    const letters = mono.filter((el) => el.type === "text" && el.lines[0]);
    if (letters.length === 2) {
      letters[0].y -= 14;
      letters[1].y += 14;
    }
    if (letters.length) {
      const x0 = Math.min(...letters.map((el) => el.x));
      const x1 = Math.max(...letters.map((el) => el.x + el.w));
      const cx = (x0 + x1) / 2;
      const cy = letters.reduce((n, el) => n + el.y + el.h / 2, 0) / letters.length;
      const rx = Math.max(110, (x1 - x0) / 2 + 50);
      // Elip nghiêng -14°, hở một khúc phía trên bên phải để nét không cắt ngang thân chữ.
      const t = (-14 * Math.PI) / 180;
      const orbit = K.ring(0, 0, rx, rx * 0.3, 200, 500, 160).map(([u, v]) => [cx + u * Math.cos(t) - v * Math.sin(t), cy + 16 + u * Math.sin(t) + v * Math.cos(t)]);
      S.add(K.stroke([orbit], { color: "rgba(220, 228, 255, 0.75)", lw: 1.2, glow: C.glow, blur: 10, anim: A("draw", 20, { t: 3.2 }) }));
    }

    // Tên hai người (viết tay) + nhẫn ở giữa, ngày cưới bên dưới.
    S.col(
      [
        { pair: [G, B], sep: rings({ color: C.star, glow: C.glow }), sepW: 1.3, gap: 0.3, sepAnim: A("draw", 30, { t: 2.2 }), font: F.name, color: C.star, lh: 1.25, align: "center", shadow: C.shade, anim: A("stars", 14, { t: 3.6, n: 650 }) },
        d && { text: d.num("."), font: F.date, color: C.frost, lh: 1.2, mt: 6, ls: 8, align: "center", shadow: C.shade, anim: A("stars", 26, { t: 3, n: 340 }) },
      ],
      120, W - 240, 272, 432,
    );
    K.push(scenes, "galaxy", "Sao rơi V2", DUR, S);
    return scenes;
  }
})();
