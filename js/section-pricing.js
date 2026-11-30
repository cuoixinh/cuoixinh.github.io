// Bảng giá trang chủ (#pricing): thẻ gói + bảng so sánh y như màn thanh toán (cùng
// lớp .cx-ord-*, bảng do cxPlanCompareHTML của core/payment.js dựng — nạp SAU file đó).
// Chỉ để xem, không chọn gói. Giá đọc từ assets/data/pricing.json: số tiền thật vẫn do
// payment-handler báo giá lúc thanh toán, nên đổi giá trong DB thì sửa luôn file này.

async function initPricing() {
  const section = document.getElementById("pricing");
  if (!section) return;
  let data;
  try {
    const res = await fetch(`/assets/data/pricing.json?v=${CONFIG.version}`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    data = await res.json();
  } catch (err) {
    console.warn("Không tải được bảng giá:", err);
    section.hidden = true;
    return;
  }
  if (!data?.plans?.length) {
    section.hidden = true;
    return;
  }

  const box = document.getElementById("pricingPlans");
  if (box) {
    const card = window.cxPlanCardHTML;
    box.innerHTML =
      card({ name: "Free", price: window.cxPriceK(0), sub: "1 thiệp" }) +
      data.plans
        .map((p) =>
          card({
            badge: p.id === data.recommended ? "Khuyên dùng" : "",
            name: window.cxPlanName(p),
            price: window.cxPriceK(p.price),
            was: p.original_price > p.price ? p.original_price : 0,
            sub: `${p.sides} thiệp`,
          }),
        )
        .join("");
    window.lucide?.createIcons({ root: box });
  }

  const cmp = document.getElementById("pricingCompare");
  if (cmp && window.cxPlanCompareHTML) {
    const cols = [{ id: "free", label: "Free" }].concat(data.plans);
    cmp.innerHTML = window.cxPlanCompareHTML(cols);
    cmp.classList.remove("hidden");
    window.lucide?.createIcons({ root: cmp });
  }
}

initPricing();
