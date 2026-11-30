// Bảng giá trang chủ (#pricing): thẻ gói + bảng so sánh y như màn thanh toán (cùng
// lớp .cx-ord-*, bảng do cxPlanCompareHTML của core/payment.js dựng — nạp SAU file đó).
// Giá đọc từ assets/data/pricing.json, CHỈ để hiện: số tiền thật vẫn do payment-handler
// báo giá lúc thanh toán, nên đổi giá trong DB thì sửa luôn file này.

let _prcData = null;
let _prcPick = null;

const _prcVnd = (v) => `${v.toLocaleString("vi-VN")}đ`;
const _prcFreeTerm = () =>
  CONFIG.freePlanDays % 30 ? `${CONFIG.freePlanDays} ngày` : `${CONFIG.freePlanDays / 30} tháng`;

async function initPricing() {
  const section = document.getElementById("pricing");
  if (!section) return;
  try {
    const res = await fetch(`/assets/data/pricing.json?v=${CONFIG.version}`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    _prcData = await res.json();
  } catch (err) {
    console.warn("Không tải được bảng giá:", err);
    section.hidden = true;
    return;
  }
  if (!_prcData?.plans?.length) {
    section.hidden = true;
    return;
  }
  _prcPick = _prcData.recommended || _prcData.plans[0].id;
  const cmp = document.getElementById("pricingCompare");
  if (cmp && window.cxPlanCompareHTML) {
    const cols = [{ id: "free", label: "Free", available: true }].concat(
      _prcData.plans.map((p) => ({ ...p, available: true })),
    );
    cmp.innerHTML = window.cxPlanCompareHTML(cols, "cxPricingPick");
    cmp.classList.remove("hidden");
    window.lucide?.createIcons({ root: cmp });
  }
  _renderPricing();
}

function _renderPricing() {
  const box = document.getElementById("pricingPlans");
  if (!box || !_prcData) return;
  const card = (o) => window.cxPlanCardHTML({ ...o, pick: "cxPricingPick" });
  box.innerHTML =
    card({ id: "free", on: _prcPick === "free", name: "Free", price: window.cxPriceK(0), sub: "1 thiệp" }) +
    _prcData.plans
      .map((p) =>
        card({
          id: p.id,
          on: p.id === _prcPick,
          badge: p.id === _prcData.recommended ? "Khuyên dùng" : "",
          name: window.cxPlanName(p),
          price: window.cxPriceK(p.price),
          was: p.original_price > p.price ? p.original_price : 0,
          sub: `${p.sides} thiệp`,
        }),
      )
      .join("");
  window.lucide?.createIcons({ root: box });

  // Nút cuối thẻ đọc lại gói đang chọn, giống nút "Quét QR để thanh toán".
  const p = _prcData.plans.find((x) => x.id === _prcPick);
  const sub = document.getElementById("pricingSub");
  const total = document.getElementById("pricingTotal");
  if (sub)
    sub.textContent = p
      ? `Gói ${p.label} · ${p.sides === 1 ? "1 thiệp · " : ""}${p.months ? `${p.months} tháng` : "trọn đời"}`
      : `Gói Free · ${_prcFreeTerm()}`;
  if (total) total.textContent = p ? _prcVnd(p.price) : "0đ";
}

function cxPricingPick(id) {
  if (id !== "free" && !_prcData?.plans.some((p) => p.id === id)) return;
  _prcPick = id;
  _renderPricing();
}

initPricing();
