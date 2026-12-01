// Đổi font từng ô chữ ("Chữ trong slide" của Tạo Slide · tab Cảnh của Nền sân khấu): nút Aa nằm
// trong ô (góc phải), bấm mở bảng chọn font. Font lưu chung bộ chữ sửa dưới khoá "<khoá>@font"
// (bộ vẽ tao-slide/engine/ đọc theo hậu tố này) nên lưu trữ/hoàn tác/"Về lời mẫu" tự mang theo.
// Chỉ font tự host ở styles/_fonts.css — có sẵn ở trang lẫn khung mẫu, canvas vẽ được ngay.
// Nạp SAU core/x-popover.js.

window.CXTextFont = (() => {
  const SUFFIX = "@font";
  // Mỗi dòng bảng chọn viết bằng chính font đó nên mở bảng là tải hết — giữ danh sách gọn.
  const FONTS = [
    ["MoonLight", "Moon Light"],
    ["Quicksand", "Quicksand"],
    ["SoulNoteDisplay", "Soul Note"],
    ["PinyonScript", "Pinyon Script"],
    ["GreatVibes", "Great Vibes"],
    ["Italianno", "Italianno"],
    ["AlexBrush", "Alex Brush"],
    ["Ephesis", "Ephesis"],
    ["MonteCarlo", "Monte Carlo"],
    ["ImperialScript", "Imperial Script"],
    ["Arizonia", "Arizonia"],
    ["Ballet", "Ballet"],
    ["LavishlyYours", "Lavishly Yours"],
    ["MeaCulpa", "Mea Culpa"],
    ["TheHamstter", "The Hamstter"],
    ["Lovebird", "Lovebird"],
  ];
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const keyOf = (key) => `${key}${SUFFIX}`;
  const valid = (fam) => FONTS.some(([f]) => f === fam);

  // Nút đặt trong <label class="sc-tx">, cạnh textarea. cur = font đang chọn ("" = font của mẫu).
  // Icon lucide: trang chèn xong phải createIcons như mọi ô khác.
  function button(key, cur) {
    return `<button type="button" class="sc-tx-font${cur ? " is-set" : ""}" data-font="${esc(key)}" aria-label="Đổi font chữ" title="Đổi font chữ"><i data-lucide="case-sensitive"></i></button>`;
  }

  let _pop = null;
  function _popEl() {
    if (_pop) return _pop;
    _pop = document.createElement("x-popover");
    _pop.setAttribute("placement", "bottom");
    _pop.setAttribute("align", "end");
    _pop.setAttribute("width", "240");
    _pop.className = "sc-font-pop";
    document.body.appendChild(_pop);
    return _pop;
  }

  function _open(btn, cur, onPick) {
    const pop = _popEl();
    pop.setItems([
      { label: "Font của mẫu", active: !cur, onClick: () => onPick("") },
      { sep: true },
      ...FONTS.map(([fam, name]) => ({
        label: `<span class="sc-font-name" style="font-family:'${fam}', serif">${esc(name)}</span>`,
        active: cur === fam,
        onClick: () => onPick(fam),
      })),
    ]);
    pop.toggle(btn);
  }

  // Gắn vào khung chứa các ô chữ (uỷ quyền, vẽ lại ô không phải gắn lại). Ô vừa bấm vào mang
  // .is-active (hiện nút font) tới khi bấm ra ngoài ô lẫn bảng chọn — không dựa :focus-within vì
  // Safari bấm nút không chuyển focus, nút sẽ biến mất ngay giữa cú bấm.
  // o.get(khoá) → font đang chọn ("" = của mẫu) · o.set(khoá, font) lưu + dựng lại màn.
  function bind(root, o) {
    const clear = (keep) =>
      root.querySelectorAll(".sc-tx.is-active").forEach((el) => el !== keep && el.classList.remove("is-active"));
    root.addEventListener("focusin", (e) => {
      const box = e.target.closest(".sc-tx-in") && e.target.closest(".sc-tx");
      if (!box) return;
      clear(box);
      box.classList.add("is-active");
    });
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (e.target.closest?.(".sc-tx.is-active, .sc-font-pop")) return;
        clear(null);
      },
      true,
    );
    root.addEventListener("click", (e) => {
      const btn = e.target.closest(".sc-tx-font");
      if (!btn) return;
      e.preventDefault(); // nút nằm trong <label>: đừng để nhãn chuyển cú bấm sang ô gõ
      const key = btn.dataset.font;
      _open(btn, o.get(key), (fam) => {
        btn.classList.toggle("is-set", !!fam);
        o.set(key, fam);
      });
    });
  }

  return { SUFFIX, FONTS, keyOf, valid, button, bind };
})();
