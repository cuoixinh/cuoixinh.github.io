// Hàng đầu của màn mở đầu trên điện thoại (.hero-top): nút menu mở popover mang
// đúng các mục của thanh tab dưới, và cờ .cx-tabbar-off trên <html> (giấu thanh
// tab) chỉ được gỡ khi hàng này cuộn khỏi màn — nút menu và thanh tab không bao
// giờ cùng hiện. Nạp SAU CXNavbar.mount() + core/x-popover.js + account-menu.js.

(function () {
  const row = document.querySelector(".hero-top");
  const html = document.documentElement;
  // Không có hàng (hoặc trình duyệt thiếu IO) thì trả thanh tab về như mọi trang.
  if (!row || !("IntersectionObserver" in window)) {
    html.classList.remove("cx-tabbar-off");
    return;
  }

  new IntersectionObserver(([e]) => {
    html.classList.toggle("cx-tabbar-off", e.isIntersecting);
    if (!e.isIntersecting) document.getElementById("heroMenu")?.close();
  }).observe(row);
})();

// Màn Slide/LED ngoài thẻ (.hero-stages) theo cùng cờ CONFIG.features với mục menu.
(function () {
  if (typeof CONFIG === "undefined") return;
  document.querySelectorAll(".hero-stage[data-feature]").forEach((el) => {
    if (CONFIG.features?.[el.dataset.feature] === false) el.remove();
  });
  const box = document.querySelector(".hero-stages");
  if (box) box.classList.toggle("is-solo", box.children.length === 1);
  if (box && !box.children.length) box.remove();

  // Video mẫu của hai thẻ (data-src): tải TRỌN file thành Blob rồi mới gán src — file tĩnh trên
  // Cloudflare không trả Range (206) mà Safari iOS đòi Range mới chịu phát video (Chrome thì
  // không), trỏ thẳng là iPhone đứng mãi ở ảnh chờ. Chỉ chạy khi còn trên màn; máy bật giảm
  // chuyển động thì không tải, đứng ở ảnh chờ.
  const vids = [...document.querySelectorAll(".hero-ill video[data-src]")];
  if (!vids.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const onScreen = new Set();
  const play = (v) => v.src && onScreen.has(v) && v.play().catch(() => {});
  // ?v= theo phiên bản: file được trình duyệt giữ 7 ngày (_headers), deploy là lấy bản mới.
  const ver = typeof CX_VERSION !== "undefined" ? `?v=${encodeURIComponent(CX_VERSION)}` : "";
  vids.forEach((v) => {
    const url = v.dataset.src + ver;
    fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then((b) => (v.src = URL.createObjectURL(b)))
      .catch(() => (v.src = url))
      .then(() => play(v));
  });
  if (!("IntersectionObserver" in window)) return vids.forEach((v) => onScreen.add(v));
  const io = new IntersectionObserver((es) =>
    es.forEach((e) => {
      if (e.isIntersecting) {
        onScreen.add(e.target);
        play(e.target);
      } else {
        onScreen.delete(e.target);
        e.target.pause();
      }
    }),
  );
  vids.forEach((v) => io.observe(v));
})();

// Icon lấy từ bảng của navbar để menu và thanh tab dùng cùng một hình.
function _cxHeroMenuIcon(name) {
  const d = window.CXNavbar?.ICONS?.[name] || "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" ` +
    `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ` +
    `stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  );
}

// Dựng lại mỗi lần mở: số đếm và phiên đăng nhập có thể đã đổi từ lần trước.
function cxHeroMenu(btn) {
  const pop = document.getElementById("heroMenu");
  if (!pop) return;
  if (!pop.isOpen) {
    const countEl = document.querySelector('[data-nav-count="cart"]');
    const n = countEl && !countEl.classList.contains("hidden") ? countEl.textContent : "";
    const go = (href) => () => (location.href = href);
    const loggedIn = !!window.CXAuth?.isLoggedIn?.();
    const pages = [
      { icon: _cxHeroMenuIcon("home"), label: "Trang chủ", active: true, onClick: go("/") },
      { icon: _cxHeroMenuIcon("layers"), label: "Mẫu thiệp", onClick: go("/theme-template/") },
      ...(typeof CONFIG === "undefined" || CONFIG.features?.slideDemos !== false
        ? [{ icon: _cxHeroMenuIcon("clapperboard"), label: "Mẫu Slide", onClick: go("/mau-slide/") }]
        : []),
      { icon: _cxHeroMenuIcon("cart"), label: `${loggedIn ? "Thiệp của tôi" : "Đã chọn"}${n ? ` (${n})` : ""}`, onClick: go("/my-invitations/") },
      // Khách mời chỉ có nghĩa khi đã đăng nhập — cùng luật mục `login: true` ở navbar.
      ...(loggedIn
        ? [{ icon: _cxHeroMenuIcon("users"), label: "Khách mời", onClick: go("/guest-list/") }]
        : []),
      ...(typeof CONFIG === "undefined" || CONFIG.features?.led !== false
        ? [{ icon: _cxHeroMenuIcon("monitor"), label: "Nền sân khấu", onClick: go("/hinh-nen-led/") }]
        : []),
      // Cùng trang: đóng menu rồi cuộn tới mục, không tải lại trang.
      { icon: _cxHeroMenuIcon("tag"), label: "Bảng giá", onClick: () => {
        window.flushLazyRender?.();
        document.getElementById("pricing")?.scrollIntoView();
      } },
      // Theo cờ CONFIG.features.slides — cùng cờ với mục `feature: "slides"` ở navbar.
      ...(typeof CONFIG === "undefined" || CONFIG.features?.slides !== false
        ? [{ icon: _cxHeroMenuIcon("film"), label: "Tạo Slide", onClick: go("/tao-slide/") }]
        : []),
    ];
    // 4 trang thì 2 + 2, 5 thì 3 + 2, 6 thì 3 + 3, 7 thì 4 + 3 — không để ô lẻ trơ một mình.
    pop.style.setProperty("--hm-cols", pages.length === 4 ? "2" : pages.length >= 7 ? "4" : "3");
    pop.setItems([
      ...pages,
      { sep: true },
      // Mục tài khoản ghép thẳng vào menu này (không mở thêm popover chồng lên).
      ...(window.CXAccount?.items?.() || []),
    ]);
  }
  pop.toggle(btn);
}

// Màn mờ sau menu chạy theo sự kiện của popover (đóng do bấm ra ngoài, Esc, chọn
// mục hay hàng nút cuộn khỏi màn đều đi qua "close").
(function () {
  const pop = document.getElementById("heroMenu");
  const scrim = document.querySelector(".hero-menu-scrim");
  const btn = document.getElementById("heroMenuBtn");
  if (!pop || !scrim) return;
  pop.addEventListener("open", () => {
    const top = btn ? btn.getBoundingClientRect().bottom + 4 : 0;
    scrim.style.setProperty("--hm-top", `${Math.max(0, Math.round(top))}px`);
    scrim.classList.add("is-on");
  });
  pop.addEventListener("close", () => scrim.classList.remove("is-on"));
})();
