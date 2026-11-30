// ============= TAB: Templates =============
let editingTemplateId = null;
// `template_id` của hàng đang sửa — khoá WHERE của câu lệnh update trong
// changelog. Phải giữ riêng vì form cho đổi Template Name, tức đổi luôn khoá.
let editingTemplateKey = null;

// Giá đồng hạng: điền sẵn cho mẫu MỚI và là thứ nút "Giá mặc định" đổ vào form.
// Đây KHÔNG phải lưới an toàn ở core/dal/templates-dal.js (giá web hiện khi mẫu
// chưa có hàng `template_pricing`) — đổi giá bán chung thì cân nhắc cả bên đó.
const TPL_DEFAULT_PRICE = 129000;
const TPL_DEFAULT_ORIGINAL_PRICE = 129000; // bằng giá bán = không giảm giá (không hiện gạch ngang)

/** Nút "Giá mặc định" — đa số mẫu đồng giá nên khỏi gõ lại hai con số. */
function fillDefaultPrice() {
  document.getElementById("template-price").value = String(TPL_DEFAULT_PRICE);
  document.getElementById("template-original-price").value =
    TPL_DEFAULT_ORIGINAL_PRICE == null ? "" : String(TPL_DEFAULT_ORIGINAL_PRICE);
}

/**
 * Ẩn nút "Xóa Cache" ở môi trường không có worker cache (staging).
 * Ẩn bằng inline style: `x-button` nở ra thành `<button>` mang class
 * `inline-flex`, đè mất cả thuộc tính [hidden] lẫn class .hidden.
 */
function tplSyncPurgeBtn() {
  const btn = document.getElementById("purge-cache-btn");
  if (btn) btn.style.display = CONFIG.cloudflare?.templatesCache ? "" : "none";
}

async function purgeTemplatesCache() {
  const btn = document.getElementById("purge-cache-btn");
  const originalHTML = btn.innerHTML;

  // Lưới an toàn: nút đã ẩn sẵn ở môi trường không có worker cache.
  if (!CONFIG.cloudflare.templatesCache) {
    alert(
      `ℹ️ Môi trường "${CONFIG.env}" không dùng worker cache nên không có gì để xóa — sửa template là thấy ngay. Muốn purge thì đổi sang production ở dải chọn môi trường trên đầu trang.`,
    );
    return;
  }

  try {
    btn.disabled = true;
    btn.innerHTML =
      '<i data-lucide="loader-circle" class="animate-spin" style="width:16px;height:16px"></i> Đang xóa...';
    window.lucide?.createIcons({ root: btn });

    const response = await fetch(CONFIG.cloudflare.templatesCache + "/purge", {
      method: "POST",
      headers: {
        "X-Purge-Secret": CONFIG.cloudflare.purgeSecret,
        "Content-Type": "application/json",
      },
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      alert("❌ Lỗi: " + (result.error || "Không thể xóa cache"));
      return;
    }

    // Báo đúng số key xoá được, đừng nói suông "thành công": worker vẫn trả
    // success khi không xoá được gì (Cache API riêng từng colo, và trên
    // *.workers.dev thì nó không lưu gì cả) — nuốt con số này đi là lần sau
    // cache cũ lại bị đổ oan cho nút bấm.
    // Purge chỉ dọn phía edge; bản nhớ trong RAM và HTTP cache của chính máy
    // này vẫn là bản cũ → ép lấy lại luôn, không admin sửa xong vẫn thấy cũ.
    window.templatesDAL?.refresh().catch(() => {});

    const n = result.deletedCount ?? 0;
    alert(
      (n > 0
        ? `✅ Đã xóa ${n} bản cache ở edge.`
        : "ℹ️ Edge không có bản cache nào để xóa (bình thường với *.workers.dev).") +
        "\n\nCache trên trình duyệt khách KHÔNG xóa từ xa được — đổi template sẽ" +
        " tự lan tới mọi khách trong vòng 5 phút. Muốn thấy ngay trên máy này thì" +
        " Ctrl+F5 (hoặc tick Disable cache trong DevTools).",
    );
  } catch (error) {
    alert("❌ Lỗi kết nối: " + error.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHTML;
  }
}

async function loadTemplates() {
  tplLoadDemoWeek();
  // Khối "Thư mục changelogs/" ở đầu tab — dựng lại mỗi lần vào tab, giống các
  // tab ảnh: quyền thư mục có thể đã bị thu hồi từ lần trước.
  tplInitChangelog();
  tplSyncPurgeBtn();

  try {
    const res = await fetch(`${EDGE_URL}?resource=templates`, {
      headers: adminHeaders(),
    });

    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.error || "Lỗi tải templates");
    }

    const data = await res.json();
    renderTemplates(data);
  } catch (e) {
    document.getElementById("template-list").innerHTML =
      `<p class="col-span-full text-center py-8 text-red-500">${escapeHtml(e.message)}</p>`;
  }
}

// Theo THỨ TỰ ĐANG THẤY trên lưới (kéo thả là đổi luôn mảng này) — "Tạo ảnh bìa"
// ghép theo đúng thứ tự đó.
window.adminTemplates = [];
// template_id theo thứ tự DB lúc tải — mốc để biết lưới đã bị kéo lệch chưa.
let tplOrderOrig = [];

const TPL_STATUS = {
  active: ["Đang bán", "bg-green-100 text-green-700"],
  coming_soon: ["Sắp ra mắt", "bg-yellow-100 text-yellow-700"],
  inactive: ["Ngừng bán", "bg-gray-100 text-gray-600"],
};
const TPL_CATEGORY = {
  traditional: "Truyền thống",
  modern: "Hiện đại",
  vintage: "Vintage",
  cinematic: "Điện ảnh",
  historical: "Cổ trang",
};

const tplKey = (t) => t.template_id || t.template_name;

function tplCardHTML(t) {
  const [statusLabel, statusCls] = TPL_STATUS[t.status] || [
    t.status || "—",
    "bg-gray-100 text-gray-600",
  ];
  const name = escapeHtml(t.template_name);
  const img = `../assets/images/templates/${encodeURIComponent(t.template_name)}.jpg?v=${encodeURIComponent(CONFIG.version || "")}`;
  return `
    <div class="tpl-card group relative flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden cursor-grab active:cursor-grabbing select-none hover:shadow-md hover:border-gray-300 transition-shadow ${t.is_active ? "" : "opacity-60"}"
      draggable="true" data-key="${escapeHtml(tplKey(t))}">
      <div class="relative aspect-[391/722] bg-gray-100 overflow-hidden">
        <div class="absolute inset-0 flex items-center justify-center text-gray-300">
          <i data-lucide="image-off" style="width:24px;height:24px"></i>
        </div>
        <img src="${img}" alt="" loading="lazy" draggable="false" onerror="this.remove()"
          class="absolute inset-0 w-full h-full object-cover object-top pointer-events-none" />
        <div class="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/40 to-transparent pointer-events-none"></div>
        <label class="absolute top-2 left-2 flex items-center justify-center w-7 h-7 rounded-lg bg-white/90 shadow-sm cursor-pointer" title="Chọn để Scan / Tạo ảnh bìa">
          <input type="checkbox" name="tpl-scan" value="${name}" onchange="updateScanBtn()"
            class="w-4 h-4 accent-violet-500 cursor-pointer" />
        </label>
        <span data-tpl-pos class="absolute top-2 right-2 min-w-[28px] h-7 px-2 rounded-full bg-black/60 text-white text-xs font-semibold flex items-center justify-center backdrop-blur-sm"></span>
        <div class="absolute left-2 bottom-2 flex flex-wrap gap-1">
          <span class="px-2 py-0.5 rounded-full text-[11px] font-medium ${statusCls}">${statusLabel}</span>
          ${t.is_active ? "" : `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-800 text-white">Đã tắt</span>`}
        </div>
        <div class="absolute right-2 bottom-2 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <x-button variant="overlay" size="xs" icon-only icon="arrow-up-to-line" title="Đẩy lên đầu" aria-label="Đẩy lên đầu" onclick="tplMoveToTop(this)"></x-button>
          <x-button variant="overlay" size="xs" icon-only icon="pencil" title="Sửa" aria-label="Sửa" onclick="editTemplate('${t.id}')"></x-button>
          <x-button variant="overlay" tone="danger" size="xs" icon-only icon="trash-2" title="Xoá" aria-label="Xoá" onclick="deleteTemplate('${t.id}')"></x-button>
        </div>
      </div>
      <div class="p-2.5 min-w-0">
        <p class="text-sm font-medium text-gray-800 truncate" title="${escapeHtml(t.display_name)}">${escapeHtml(t.display_name)}</p>
        <p class="text-xs text-gray-500 font-mono truncate" title="${name}">${name}</p>
        <p class="mt-1 flex items-center justify-between gap-2 text-[11px] text-gray-400">
          <span class="truncate">${escapeHtml(TPL_CATEGORY[t.category] || t.category || "—")}</span>
          <span data-tpl-sort class="shrink-0 font-mono"></span>
        </p>
      </div>
    </div>`;
}

function renderTemplates(templates) {
  window.adminTemplates = templates || [];
  tplOrderOrig = window.adminTemplates.map(tplKey);
  const grid = document.getElementById("template-list");
  tplBindDnd(grid);

  if (!templates || templates.length === 0) {
    grid.innerHTML = `<p class="col-span-full text-center py-8 text-gray-400">Chưa có template nào</p>`;
  } else {
    grid.innerHTML = templates.map(tplCardHTML).join("");
    window.lucide?.createIcons({ root: grid });
  }

  tplSyncOrder();
  updateScanBtn();
}

function tplToggleAll(on) {
  document
    .querySelectorAll("input[name=tpl-scan]")
    .forEach((cb) => (cb.checked = on));
  updateScanBtn();
}

function updateScanBtn() {
  const checked = document.querySelectorAll(
    "input[name='tpl-scan']:checked",
  ).length;
  const btn = document.getElementById("scan-images-btn");
  if (btn) btn.disabled = checked === 0;

  const all = document.querySelectorAll("input[name='tpl-scan']").length;
  const allCb = document.getElementById("tpl-scan-all");
  if (allCb) {
    allCb.checked = all > 0 && checked === all;
    allCb.indeterminate = checked > 0 && checked < all;
  }

  // Thẻ được tick viền tím — lưới không có hàng để tô nền như bảng.
  document.querySelectorAll(".tpl-card").forEach((card) => {
    const on = card.querySelector("input[name='tpl-scan']")?.checked;
    card.classList.toggle("ring-2", !!on);
    card.classList.toggle("ring-violet-400", !!on);
  });
}

// ---- Kéo thả sắp xếp (HTML5 drag & drop, chỉ chạy trên chuột — admin là trang máy tính) ----

let tplDragEl = null;

/** sort_order sẽ ghi cho vị trí `i` — bước 10 như các changelog cũ, chừa chỗ chen mẫu mới. */
const tplSortValue = (i) => (i + 1) * 10;

// Gắn MỘT lần lên khung lưới (uỷ quyền sự kiện) — renderTemplates chỉ thay thẻ con.
function tplBindDnd(grid) {
  if (grid.dataset.dnd) return;
  grid.dataset.dnd = "1";

  grid.addEventListener("dragstart", (e) => {
    const card = e.target.closest?.(".tpl-card");
    if (!card) return;
    tplDragEl = card;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", card.dataset.key);
    // Để trình duyệt chụp ảnh kéo từ thẻ nguyên vẹn rồi mới làm mờ chỗ trống.
    requestAnimationFrame(() => (card.style.opacity = "0.3"));
  });

  grid.addEventListener("dragover", (e) => {
    if (!tplDragEl) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const over = e.target.closest?.(".tpl-card");
    if (!over || over === tplDragEl) return;
    const r = over.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    const ref = after ? over.nextElementSibling : over;
    if (ref === tplDragEl || ref === tplDragEl.nextElementSibling) return;
    tplFlip(grid, () => grid.insertBefore(tplDragEl, ref));
  });

  grid.addEventListener("drop", (e) => {
    if (tplDragEl) e.preventDefault();
  });

  grid.addEventListener("dragend", () => {
    if (tplDragEl) tplDragEl.style.opacity = "";
    tplDragEl = null;
    tplSyncOrder();
  });
}

// Đổi chỗ DOM rồi cho các thẻ khác trượt từ chỗ cũ về chỗ mới (FLIP).
function tplFlip(grid, mutate) {
  const cards = [...grid.children];
  const before = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
  mutate();
  cards.forEach((c) => {
    if (c === tplDragEl) return;
    const a = before.get(c);
    const b = c.getBoundingClientRect();
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    if (!dx && !dy) return;
    c.style.transition = "none";
    c.style.transform = `translate(${dx}px, ${dy}px)`;
    void c.offsetWidth;
    c.style.transition = "transform 180ms ease";
    c.style.transform = "";
  });
}

/** Đọc thứ tự từ DOM → cập nhật adminTemplates, số thứ tự trên thẻ và hai nút. */
function tplSyncOrder() {
  const grid = document.getElementById("template-list");
  const cards = [...grid.querySelectorAll(".tpl-card")];
  const byKey = new Map(window.adminTemplates.map((t) => [tplKey(t), t]));
  window.adminTemplates = cards
    .map((c) => byKey.get(c.dataset.key))
    .filter(Boolean);

  let moved = 0;
  cards.forEach((card, i) => {
    const t = byKey.get(card.dataset.key);
    const changed = tplOrderOrig[i] !== card.dataset.key;
    if (changed) moved++;
    const pos = card.querySelector("[data-tpl-pos]");
    pos.textContent = `#${i + 1}`;
    pos.classList.toggle("bg-amber-500", changed);
    pos.classList.toggle("bg-black/60", !changed);
    card.querySelector("[data-tpl-sort]").textContent = changed
      ? `${t?.sort_order ?? "—"} → ${tplSortValue(i)}`
      : `#${t?.sort_order ?? "—"}`;
  });

  const hint = document.getElementById("tpl-order-hint");
  if (hint) {
    hint.lastChild.textContent = moved
      ? ` Đã đổi vị trí ${moved} mẫu — chưa ghi, bấm "Sinh Script Sắp xếp"`
      : " Kéo thả thẻ để sắp xếp thứ tự hiển thị";
    hint.classList.toggle("text-amber-700", !!moved);
    hint.classList.toggle("text-gray-500", !moved);
  }
  const sqlBtn = document.getElementById("tpl-order-sql-btn");
  const resetBtn = document.getElementById("tpl-order-reset-btn");
  if (sqlBtn) sqlBtn.disabled = !moved;
  if (resetBtn) resetBtn.disabled = !moved;
}

/** Nút "Đẩy lên đầu" trên thẻ — lối tắt cho lúc phải kéo qua cả lưới dài. */
function tplMoveToTop(btn) {
  const card = btn.closest(".tpl-card");
  const grid = card?.parentElement;
  if (!grid || grid.firstElementChild === card) return;
  tplFlip(grid, () => grid.prepend(card));
  tplSyncOrder();
  card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function tplResetOrder() {
  const grid = document.getElementById("template-list");
  const byKey = new Map(
    [...grid.querySelectorAll(".tpl-card")].map((c) => [c.dataset.key, c]),
  );
  tplFlip(grid, () =>
    tplOrderOrig.forEach((k) => byKey.get(k) && grid.appendChild(byKey.get(k))),
  );
  tplSyncOrder();
}

/** Ghi thứ tự đang thấy ra changelog: đặt lại sort_order = 10, 20, 30… cho mọi mẫu. */
async function tplGenerateSortScript() {
  const list = window.adminTemplates || [];
  if (!list.length) return;

  const rows = list
    .map((t, i) => `       (${tplQ(tplKey(t))}, ${tplSortValue(i)})`)
    .join(",\n");
  const body =
    `update public.templates as t\n` +
    `   set sort_order = v.sort_order,\n` +
    `       updated_at = now()\n` +
    `  from (values\n${rows}\n       ) as v(template_id, sort_order)\n` +
    ` where t.template_id = v.template_id\n` +
    `   and t.sort_order is distinct from v.sort_order;`;

  const order = list
    .map((t, i) => `--   ${String(i + 1).padStart(2)}. ${tplKey(t)}`)
    .join("\n");
  const file = await tplWriteSqlFile(
    "reorder_templates",
    "Sắp xếp lại thứ tự hiển thị mẫu thiệp",
    `--\n-- Thứ tự mới (sort_order = 10, 20, 30…):\n${order}\n--\n` +
      `-- Mẫu không có trong danh sách này (chỉ có ở một môi trường) giữ nguyên\n` +
      `-- sort_order cũ; mẫu đã đúng số thì không bị đụng tới.\n`,
    body,
  );
  if (!file) return;

  // Thứ tự đã nằm trong changelog — coi đây là mốc mới để nút tắt đi.
  tplOrderOrig = list.map(tplKey);
  tplSyncOrder();
  alert(
    `✅ Đã tạo changelog: ${file}\n\nChạy file này ở Supabase → SQL Editor trên CẢ HAI` +
      ` project (staging trước, rồi production), xong purge cache ở production và` +
      ` commit file vào repo.`,
  );
}

function openTemplateModal(templateId = null) {
  editingTemplateId = templateId;
  editingTemplateKey = null; // nhánh sửa gán lại trong loadTemplateData()

  if (templateId) {
    // Edit mode - load template data
    document.getElementById("template-modal-title").textContent =
      "Sửa Template";
    loadTemplateData(templateId);
  } else {
    // Add mode - clear form
    document.getElementById("template-modal-title").textContent =
      "Thêm Template";
    clearTemplateForm();
  }

  document.getElementById("modal-template").classList.remove("hidden");
  document.getElementById("modal-template").classList.add("flex");
}

function closeTemplateModal() {
  editingTemplateId = null;
  editingTemplateKey = null;
  document.getElementById("modal-template").classList.add("hidden");
  document.getElementById("modal-template").classList.remove("flex");
}

// Gán giá trị cho ô bọc trong <x-input>/<x-textarea>: nút "x" xoá nhanh của
// chúng chỉ tự cập nhật khi người dùng gõ, gán bằng code phải gọi syncClearBtn.
function setTemplateField(id, value) {
  const el = document.getElementById(id);
  el.value = value ?? "";
  el.closest("x-input, x-textarea")?.syncClearBtn?.();
}

function clearTemplateForm() {
  setTemplateField("template-name", "");
  setTemplateField("template-display-name", "");
  setTemplateField("template-description", "");
  setTemplateField("template-preview-url", "");
  document.getElementById("template-category").value = "traditional";
  document.getElementById("template-status").value = "active";
  document.getElementById("template-sort-order").value = "0";
  document.getElementById("template-is-active").checked = true;
  // Mẫu mới mở sẵn giá đồng hạng, admin chỉ sửa khi mẫu này khác giá.
  fillDefaultPrice();
  document.getElementById("template-price-hint").textContent =
    "Bỏ trống ô Giá bán thì changelog không đụng tới giá, mẫu rơi về giá mặc định của web.";
}

// Auto-fill preview URL khi đổi template name. Không dùng DOMContentLoaded:
// file này chỉ chạy sau khi loader.js đã chèn xong partial templates-panel.html
// nên #template-name đã tồn tại, và lúc đó DOMContentLoaded của trang thường
// đã bắn xong từ lâu (script được loader chèn bằng createElement rất muộn).
// Mỗi mẫu là một THƯ MỤC public/themes/<tên>/ (index.html + index.js +
// theme.css) nên đường dẫn kết thúc bằng "/", không phải "<tên>.html".
function templatePreviewUrl(templateName) {
  const name = (templateName || "").trim();
  return name ? `/public/themes/${name}/?preview=true` : null;
}

const templateNameInput = document.getElementById("template-name");
const previewUrlInput = document.getElementById("template-preview-url");
templateNameInput.addEventListener("input", (e) => {
  previewUrlInput.value = templatePreviewUrl(e.target.value) || "";
  previewUrlInput.closest("x-input")?.syncClearBtn?.();
});

// Nhờ AI điền TRỌN form từ vài chữ ý tưởng. Chỉ gửi Template Name + mô tả thô
// admin đang gõ; phần ví dụ (5 mẫu mới nhất) do Edge Function tự lấy từ DB và
// ghép vào prompt — xem resource=template-ai ở wedding-admin.
// Hai ngoại lệ không đè: Template Name đã gõ (là tên thư mục có thật) và, khi
// đang SỬA mẫu cũ, nhóm thứ tự / trạng thái / kích hoạt.
async function suggestTemplateMeta() {
  const themeName = document.getElementById("template-name").value.trim();
  const descEl = document.getElementById("template-description");
  const hint = descEl.value.trim();

  if (!themeName && !hint) {
    showToast(
      "Nhập Template Name hoặc vài chữ mô tả để AI có gì mà dựa vào",
      "error",
    );
    return;
  }

  const btn = document.getElementById("template-ai-btn");
  btn.disabled = true;
  descEl.closest("x-textarea")?.setLoading(true);

  try {
    const res = await fetch(`${EDGE_URL}?resource=template-ai`, {
      method: "POST",
      headers: adminHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ template_name: themeName, description: hint }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Không gọi được AI");

    // Ghi đè các ô chữ — admin bấm nút này là muốn bản gợi ý, chữ cũ đã nằm
    // trong prompt nên ý không mất.
    if (data.display_name)
      setTemplateField("template-display-name", data.display_name);
    if (data.description)
      setTemplateField("template-description", data.description);
    if (data.category)
      document.getElementById("template-category").value = data.category;

    // template_name chỉ nhận khi ô đang trống: nó là tên thư mục
    // public/themes/<tên>/ có thật, admin gõ rồi thì không được đổi.
    if (!themeName && data.template_name) {
      setTemplateField("template-name", data.template_name);
      setTemplateField(
        "template-preview-url",
        templatePreviewUrl(data.template_name) || "",
      );
    }

    // Phần cơ học chỉ áp khi đang THÊM mẫu mới — lúc sửa mẫu cũ, đè thứ tự /
    // trạng thái là âm thầm bật lại một mẫu đã ngừng bán.
    if (!editingTemplateId) {
      document.getElementById("template-sort-order").value =
        data.sort_order ?? 0;
      document.getElementById("template-status").value =
        data.status || "active";
      document.getElementById("template-is-active").checked =
        data.is_active !== false;
    }

    showToast("AI đã điền xong, xem lại rồi Lưu", "success");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    descEl.closest("x-textarea")?.setLoading(false);
    btn.disabled = false;
  }
}

async function loadTemplateData(templateId) {
  try {
    const res = await fetch(`${EDGE_URL}?resource=templates&id=${templateId}`, {
      headers: adminHeaders(),
    });

    if (!res.ok) throw new Error("Lỗi tải template");

    const data = await res.json();

    // Khoá WHERE của changelog "Sửa" — thiếu là ra `where template_id = null`, câu
    // update chạy xong mà không trúng hàng nào.
    editingTemplateKey = data.template_id || data.template_name || null;

    setTemplateField("template-name", data.template_name);
    setTemplateField("template-display-name", data.display_name);
    setTemplateField("template-description", data.description);
    setTemplateField("template-preview-url", data.preview_url);

    document.getElementById("template-category").value =
      data.category || "traditional";
    document.getElementById("template-status").value = data.status || "active";
    document.getElementById("template-sort-order").value = data.sort_order || 0;
    document.getElementById("template-is-active").checked =
      data.is_active !== false;

    // Giá để TRỐNG khi sửa: resource=templates chỉ trả hàng `templates`, không
    // kèm `template_pricing`, nên điền sẵn một con số ở đây là đoán mò rồi ghi
    // đè giá thật. Trống = changelog bỏ qua phần giá.
    document.getElementById("template-price").value = "";
    document.getElementById("template-original-price").value = "";
    document.getElementById("template-price-hint").textContent =
      "Bỏ trống = giữ nguyên giá hiện tại. Chỉ điền khi muốn ĐỔI giá mẫu này.";
  } catch (e) {
    alert("Lỗi tải dữ liệu template: " + e.message);
    closeTemplateModal();
  }
}

async function saveTemplate() {
  const templateName = document.getElementById("template-name").value.trim();
  const displayName = document
    .getElementById("template-display-name")
    .value.trim();

  if (!templateName || !displayName) {
    alert("Vui lòng điền đầy đủ các trường bắt buộc (*)");
    return;
  }

  const payload = {
    template_id: templateName, // Use template_name as template_id
    template_name: templateName,
    display_name: displayName,
    description:
      document.getElementById("template-description").value.trim() || null,
    thumbnail_url: null,
    // Suy thẳng từ template_name chứ không đọc ô hiển thị: ô đó chỉ để xem
    // trước (readonly, có nút xoá của <x-input>) nên không đáng tin làm nguồn.
    preview_url: templatePreviewUrl(templateName),
    category: document.getElementById("template-category").value,
    status: document.getElementById("template-status").value,
    sort_order:
      parseInt(document.getElementById("template-sort-order").value) || 0,
    is_active: document.getElementById("template-is-active").checked,
  };

  // Giá đi vào bảng KHÁC (`template_pricing`) nên gói riêng, không nhét vào
  // payload của `templates`. null = admin để trống = changelog không đụng giá.
  const priceRaw = document.getElementById("template-price").value.trim();
  const origRaw = document
    .getElementById("template-original-price")
    .value.trim();
  const price = priceRaw === "" ? null : parseInt(priceRaw, 10);
  const originalPrice = origRaw === "" ? null : parseInt(origRaw, 10);

  if (priceRaw !== "" && (!Number.isFinite(price) || price < 0)) {
    alert("Giá bán phải là số không âm");
    return;
  }
  if (
    origRaw !== "" &&
    (!Number.isFinite(originalPrice) || originalPrice < 0)
  ) {
    alert("Giá gốc phải là số không âm");
    return;
  }
  if (price === null && originalPrice !== null) {
    alert("Có Giá gốc thì phải điền Giá bán (giá khách thực trả)");
    return;
  }
  // Giá gốc là giá GẠCH NGANG, thấp hơn giá bán là hiện ra một khuyến mãi âm.
  if (price !== null && originalPrice !== null && originalPrice < price) {
    alert("Giá gốc phải lớn hơn hoặc bằng Giá bán");
    return;
  }

  payload.pricing =
    price === null ? null : { price, original_price: originalPrice };

  // Không ghi thẳng vào DB: sinh changelog để chạy trên cả hai môi trường.
  const file = await tplWriteChangelog(
    editingTemplateId ? "update" : "insert",
    payload,
    editingTemplateKey,
  );
  if (!file) return;

  closeTemplateModal();
  alert(
    `✅ Đã tạo changelog: ${file}\n\nDanh sách bên dưới đọc từ DB nên chưa đổi.` +
      ` Chạy file này ở Supabase → SQL Editor trên CẢ HAI project (staging trước,` +
      ` rồi production), xong nhớ commit file vào repo.`,
  );
}

async function editTemplate(templateId) {
  openTemplateModal(templateId);
}

async function deleteTemplate(templateId) {
  // `templateId` là uuid của hàng, còn changelog khớp theo `template_id` — tra
  // ngược trong danh sách vừa render.
  const row = (window.adminTemplates || []).find((t) => t.id === templateId);
  if (!row)
    return alert("Không tìm thấy mẫu trong danh sách, hãy tải lại tab.");

  if (
    !confirm(
      `Tạo changelog XOÁ mẫu "${row.display_name}"?\n\nFile .sql sẽ được ghi vào changelogs/ — mẫu chỉ thực sự mất sau khi bạn chạy file đó trên Supabase.`,
    )
  )
    return;

  const file = await tplWriteChangelog("delete", null, row.template_id);
  if (!file) return;

  alert(
    `✅ Đã tạo changelog: ${file}\n\nChạy trên CẢ HAI project (staging trước, rồi production).`,
  );
}

// Scan server (scripts/server.js) chụp ảnh mẫu bằng puppeteer — chỉ chạy local.
const SCAN_SERVER = "http://127.0.0.1:3001";

// Có giá trị khi modal đang ở nhánh "scan server chưa bật" và luồng lưu đang
// chờ quyết định — đóng modal lúc đó là huỷ, không thì luồng lưu treo mãi.
let scanHelpResolve = null;

function settleScanHelp(goOn) {
  if (!scanHelpResolve) return;
  const resolve = scanHelpResolve;
  scanHelpResolve = null;
  document.getElementById("scan-continue-btn").classList.add("hidden");
  document.getElementById("scan-dismiss-btn").textContent = "Đóng";
  resolve(goOn);
}

function closeScanModal() {
  const m = document.getElementById("modal-scan");
  m.classList.add("hidden");
  m.classList.remove("flex");
  settleScanHelp(false);
}

function scanHelpContinue() {
  const m = document.getElementById("modal-scan");
  m.classList.add("hidden");
  m.classList.remove("flex");
  settleScanHelp(true);
}

// Báo "scan server chưa bật" bằng CHÍNH modal Scan Image IFrame, cùng khung log
// đen, thay vì confirm() native lạc lõng. Trả về true nếu người dùng chọn đi
// tiếp (lưu nhưng bỏ scan), false nếu huỷ để đi bật server.
function showScanServerHelp() {
  return new Promise((resolve) => {
    scanHelpResolve = resolve;

    const m = document.getElementById("modal-scan");
    m.classList.remove("hidden");
    m.classList.add("flex");
    document.getElementById("scan-log").innerHTML = "";
    document.getElementById("scan-done-bar").classList.add("hidden");
    document.getElementById("scan-close-btn").style.cssText = "";
    document.getElementById("scan-continue-btn").classList.remove("hidden");
    document.getElementById("scan-dismiss-btn").textContent = "Huỷ";

    appendScanLog("❌ Scan server chưa chạy ở " + SCAN_SERVER, "text-red-400");
    appendScanLog(" ");
    appendScanLog("Mở terminal ở thư mục dự án và chạy:", "text-yellow-300");
    appendScanLog("    cd scripts && npm run server", "text-white font-bold");
    appendScanLog(
      "Lần đầu chạy thì cài trước: cd scripts && npm install",
      "text-gray-300",
    );
    appendScanLog(" ");
    appendScanLog(
      'Bật xong thì bấm "Huỷ" rồi Lưu lại để có cả ảnh thumbnail.',
      "text-gray-300",
    );
    appendScanLog(
      'Hoặc "Vẫn lưu, bỏ scan" để ghi dữ liệu ngay, thumbnail giữ ảnh cũ.',
      "text-gray-300",
    );
  });
}

// templateNames (tuỳ chọn): mảng tên template cần scan — dùng khi gọi tự động
// (vd sau khi lưu Ảnh mẫu cho 1 theme). Bỏ trống thì đọc từ checkbox đã tick
// trong bảng Templates (hành vi cũ, gọi từ nút "Scan Image IFrame").
// extra (tuỳ chọn): {before: [dòng log in trước khi chụp], after: [dòng in khi xong]}.
function startScanImages(templateNames, extra = {}) {
  const selected =
    templateNames ||
    [...document.querySelectorAll("input[name='tpl-scan']:checked")].map(
      (cb) => cb.value,
    );
  if (!selected.length) {
    alert("Hãy tick chọn ít nhất một template trong danh sách.");
    return;
  }

  const m = document.getElementById("modal-scan");
  m.classList.remove("hidden");
  m.classList.add("flex");
  document.getElementById("scan-log").innerHTML = "";
  document.getElementById("scan-done-bar").classList.add("hidden");
  document.getElementById("scan-close-btn").style.cssText =
    "pointer-events:none;opacity:0.4";
  // Modal dùng chung với showScanServerHelp() — dọn lại footer về dạng scan.
  document.getElementById("scan-continue-btn").classList.add("hidden");
  document.getElementById("scan-dismiss-btn").textContent = "Đóng";

  (extra.before || []).forEach((l) => appendScanLog(l, "text-sky-300"));
  appendScanLog("⏳ Đang kết nối scan server...", "text-yellow-300");

  const es = new EventSource(
    `${SCAN_SERVER}/scan?templates=${encodeURIComponent(selected.join(","))}`,
  );

  es.onmessage = (e) => {
    const d = JSON.parse(e.data);
    if (d.type === "start") {
      appendScanLog(d.message, "text-yellow-300");
    } else if (d.type === "progress") {
      const cls = d.message.startsWith("✅")
        ? "text-green-400"
        : d.message.startsWith("❌")
          ? "text-red-400"
          : d.message.startsWith("⚠️")
            ? "text-yellow-300"
            : "text-gray-300";
      appendScanLog(d.message, cls);
    } else if (d.type === "done") {
      appendScanLog(d.message, "text-green-300 font-bold");
      (extra.after || []).forEach((l) => appendScanLog(l, "text-yellow-300"));
      // Mẫu khai CX_THEME.noScan bị loại khỏi cả tử lẫn mẫu số.
      const rs = (d.results || []).filter((r) => !r.skipped);
      const ok = rs.filter((r) => r.ok).length;
      const total = rs.length;
      document.getElementById("scan-progress-fill").style.width = total
        ? `${(ok / total) * 100}%`
        : "100%";
      document.getElementById("scan-done-label").textContent = `${ok}/${total}`;
      document.getElementById("scan-done-bar").classList.remove("hidden");
      document.getElementById("scan-close-btn").style.cssText = "";
      es.close();
    } else if (d.type === "error") {
      appendScanLog("❌ " + d.message, "text-red-400");
      document.getElementById("scan-close-btn").style.cssText = "";
      es.close();
    }
  };

  // Nói ĐÚNG câu lệnh mà showScanServerHelp() nói — hai chỗ lệch nhau thì người
  // dùng gõ nhầm rồi tưởng server hỏng. scripts/ có package.json RIÊNG (puppeteer
  // nằm ở đó, không phải node_modules gốc) nên lần đầu phải cài trước.
  es.onerror = () => {
    appendScanLog(
      "❌ Không kết nối được scan server ở " + SCAN_SERVER,
      "text-red-400",
    );
    appendScanLog("Mở terminal ở thư mục dự án và chạy:", "text-yellow-300");
    appendScanLog("    cd scripts && npm run server", "text-white font-bold");
    appendScanLog(
      "Lần đầu chạy thì cài trước: cd scripts && npm install",
      "text-gray-300",
    );
    document.getElementById("scan-close-btn").style.cssText = "";
    es.close();
  };
}

// ---- Ngày cưới thiệp mẫu (CX_DEMO_WEEK ở public/themes/preview-data.js) ----
// Trang admin không ghi được file trong repo nên đọc/ghi qua scan server (GET|POST /demo-week).
const tplFmtDay = (iso) => iso.split("-").reverse().join("/");

function tplWeekStatus(msg, bad) {
  const el = document.getElementById("tpl-week-status");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("text-red-600", !!bad);
  el.classList.toggle("text-gray-500", !bad);
}

async function tplLoadDemoWeek() {
  const input = document.getElementById("tpl-week");
  if (!input) return;
  try {
    const r = await fetch(`${SCAN_SERVER}/demo-week`, { signal: AbortSignal.timeout(1500) });
    const { week } = await r.json();
    if (week) input.value = week;
    tplWeekStatus(
      week
        ? `Đang dùng tuần từ ${tplFmtDay(week)} — mỗi mẫu rơi đúng thứ của nó trong 7 ngày tính từ ngày chọn`
        : "Không đọc được CX_DEMO_WEEK trong preview-data.js",
      !week,
    );
  } catch (e) {
    tplWeekStatus("Scan server chưa bật: cd scripts && npm run server", true);
  }
}

// Ghi tuần mới rồi chụp lại MỌI mẫu trong danh sách (log ở modal scan).
async function tplApplyDemoWeek() {
  const week = document.getElementById("tpl-week")?.value;
  if (!week) return alert("Chọn ngày bắt đầu của tuần cưới trước đã.");
  const names = [...document.querySelectorAll("input[name='tpl-scan']")].map((cb) => cb.value);
  if (!names.length) return alert("Danh sách mẫu chưa tải xong, thử lại sau giây lát.");
  if (!confirm(`Đặt ngày cưới mọi thiệp mẫu vào tuần từ ${tplFmtDay(week)} rồi chụp lại ${names.length} ảnh mẫu?`)) return;
  let res;
  try {
    const r = await fetch(`${SCAN_SERVER}/demo-week?week=${encodeURIComponent(week)}`, { method: "POST" });
    res = await r.json();
    if (!r.ok) throw new Error(res.error || `HTTP ${r.status}`);
  } catch (e) {
    // Nói ĐÚNG câu lệnh như showScanServerHelp() / es.onerror của startScanImages.
    if (e instanceof TypeError) {
      return alert(
        `Scan server chưa chạy ở ${SCAN_SERVER}.\n\nMở terminal ở thư mục dự án và chạy:\n    cd scripts && npm run server\n\nLần đầu chạy thì cài trước: cd scripts && npm install`,
      );
    }
    return alert(`Không đổi được ngày: ${e.message}`);
  }
  tplLoadDemoWeek();
  startScanImages(names, {
    before: [`📅 Ngày cưới thiệp mẫu: tuần từ ${tplFmtDay(res.old || "?")} → ${tplFmtDay(res.week)}`],
    after: [
      "👉 public/themes/preview-data.js và ảnh trong assets/images/templates/ đã đổi trên máy:",
      "    đổi CX_VERSION (core/config.js) → commit → deploy.",
    ],
  });
}

function appendScanLog(msg, cls = "text-green-400") {
  const log = document.getElementById("scan-log");
  const line = document.createElement("div");
  line.className = cls;
  line.textContent = msg;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

// ============= Ghi changelog (thay cho ghi thẳng DB) =============
// Thêm/Sửa/Xoá mẫu KHÔNG đụng tới DB nữa: mỗi thao tác sinh một file .sql trong
// changelogs/RC<mới nhất>/data/ để chạy tay trên CẢ staging lẫn production — hai môi trường là
// hai project Supabase, ghi thẳng qua Edge Function chỉ trúng một bên.
// Ghi đĩa bằng File System Access API, dùng chung store IndexedDB với các tab ảnh
// (siIdbGet/siIdbPut + SI_IDB_STORE khai ở 03-sample-images.js — nạp SAU file này,
// nên chỉ được gọi lúc chạy, đừng dùng ở cấp cao nhất).
const TPL_IDB_KEY = "changelogs-root";
// Ba thư mục của changelogs/ (xem changelogs/README.md). Mẫu thiệp là DỮ LIỆU
// nên changelog sinh ra ở đây mặc định rơi vào data/.
const TPL_DIRS = ["schema", "data", "manual"];
// Tiền tố cố định của mọi file changelog, không lấy theo tên thư mục.
const TPL_PREFIX = "dqvinh";
// Dòng phiên bản bọc ngoài ba thư mục kia: changelogs/RC01/{schema,data,manual}.
const TPL_RC_RE = /^RC\d+$/i;

let tplClRoot = null; // thư mục người dùng đã chọn (changelogs/ hay RC01/)
let tplClBase = null; // thư mục RC chứa schema/ data/ manual/ — nơi thực sự ghi
let tplClFolders = []; // nhóm quét được trong tplClBase

async function tplInitChangelog() {
  if (!("showDirectoryPicker" in window)) {
    document.getElementById("tpl-cl-unsupported").classList.remove("hidden");
    document.getElementById("tpl-cl-body").classList.add("hidden");
    return;
  }

  const saved = await siIdbGet(SI_IDB_STORE, TPL_IDB_KEY).catch(() => null);
  if (!saved) {
    tplClSetStatus("disconnected");
    return;
  }

  tplClRoot = saved;
  const perm = await saved
    .queryPermission({ mode: "readwrite" })
    .catch(() => "denied");
  tplClSetStatus(perm === "granted" ? "connected" : "needs-reauth", saved.name);
  if (perm === "granted") await tplScanRcFolders();
}

function tplClSetStatus(state, folderName = "") {
  const statusEl = document.getElementById("tpl-cl-status");
  const btn = document.getElementById("tpl-cl-connect-btn");

  if (state === "connected") {
    statusEl.textContent = `✅ Đã kết nối — ${folderName}/`;
    statusEl.className = "text-xs text-green-600 mt-0.5";
    btn.textContent = "Đổi thư mục";
    btn.dataset.mode = "pick";
  } else if (state === "needs-reauth") {
    statusEl.textContent = "⚠️ Cần cấp lại quyền truy cập thư mục";
    statusEl.className = "text-xs text-amber-600 mt-0.5";
    btn.textContent = "Cấp lại quyền";
    btn.dataset.mode = "regrant";
  } else {
    statusEl.textContent = "Chưa kết nối — chọn thư mục changelogs/ của repo";
    statusEl.className = "text-xs text-gray-500 mt-0.5";
    btn.textContent = "Chọn thư mục";
    btn.dataset.mode = "pick";
  }
}

async function connectChangelogFolder() {
  const btn = document.getElementById("tpl-cl-connect-btn");
  try {
    if (btn.dataset.mode === "regrant" && tplClRoot) {
      const perm = await tplClRoot.requestPermission({ mode: "readwrite" });
      if (perm !== "granted")
        return showToast("Chưa cấp quyền thư mục", "error");
      tplClSetStatus("connected", tplClRoot.name);
      await tplScanRcFolders();
      return;
    }

    const handle = await window.showDirectoryPicker({
      id: "cx-changelogs-root",
      mode: "readwrite",
    });
    const perm = await handle.requestPermission({ mode: "readwrite" });
    if (perm !== "granted") return showToast("Chưa cấp quyền thư mục", "error");

    tplClRoot = handle;
    await siIdbPut(SI_IDB_STORE, TPL_IDB_KEY, handle);
    tplClSetStatus("connected", handle.name);
    await tplScanRcFolders();
  } catch (e) {
    if (e.name !== "AbortError") {
      console.error(e);
      showToast("Lỗi chọn thư mục: " + e.message, "error");
    }
  }
}

/**
 * Tìm thư mục RC đang dùng rồi liệt kê ba nhóm bên trong. Lấy từ THƯ MỤC THẬT,
 * không khai cứng — thêm RC02/ là tự nhảy sang, vì dòng phiên bản mới luôn là
 * nơi changelog kế tiếp thuộc về.
 *
 * Nhận cả hai kiểu chọn: chọn `changelogs/` (tự đi vào RC mới nhất) hoặc chọn
 * thẳng `changelogs/RC01/`.
 */
async function tplScanRcFolders() {
  const sel = document.getElementById("tpl-cl-rc");
  tplClFolders = [];
  tplClBase = null;

  try {
    // Chọn thẳng một thư mục RC → chính nó là base.
    if (TPL_RC_RE.test(tplClRoot.name)) {
      tplClBase = tplClRoot;
    } else {
      // Chọn changelogs/ → lấy RC có số LỚN NHẤT.
      const rcs = [];
      for await (const [name, h] of tplClRoot.entries()) {
        if (h.kind === "directory" && TPL_RC_RE.test(name)) rcs.push(name);
      }
      rcs.sort((a, b) => parseInt(a.slice(2), 10) - parseInt(b.slice(2), 10));
      const latest = rcs.at(-1);
      if (latest)
        tplClBase = await tplClRoot
          .getDirectoryHandle(latest, { create: false })
          .catch(() => null);
    }

    if (tplClBase) {
      for await (const [name, h] of tplClBase.entries()) {
        if (h.kind === "directory" && TPL_DIRS.includes(name))
          tplClFolders.push(name);
      }
    }
  } catch (e) {
    console.error(e);
  }

  tplClFolders.sort((a, b) => TPL_DIRS.indexOf(a) - TPL_DIRS.indexOf(b));

  const prev = sel.value;
  sel.innerHTML = tplClFolders.length
    ? tplClFolders
        .map(
          (f) =>
            `<option value="${f}">${tplClBase.name}/${f}/</option>`,
        )
        .join("")
    : `<option value="">${tplClBase ? "(không thấy schema/ data/ manual/)" : "(không thấy thư mục RC nào)"}</option>`;
  // Mặc định data/: mẫu thiệp là dữ liệu danh mục, không phải cấu trúc bảng.
  sel.value = tplClFolders.includes(prev)
    ? prev
    : tplClFolders.includes("data")
      ? "data"
      : tplClFolders[0] || "";

  await tplRefreshNextFile();
}

/** Handle của nhóm (schema/data/manual) đang chọn trong dropdown. */
async function tplClDir() {
  const name = document.getElementById("tpl-cl-rc").value;
  if (!tplClBase || !name) return null;
  return tplClBase
    .getDirectoryHandle(name, { create: false })
    .catch(() => null);
}

/** Số thứ tự kế tiếp = số lớn nhất đang có + 1 (không lấp chỗ trống đã xoá). */
async function tplNextSeq(dir, prefix = TPL_PREFIX) {
  const re = new RegExp(`^${prefix}_(\\d{3})_`, "i");
  let max = -1;
  for await (const name of dir.keys()) {
    const m = name.match(re);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max + 1;
}

async function tplRefreshNextFile() {
  const out = document.getElementById("tpl-cl-next");
  const dir = await tplClDir();
  if (!dir) return (out.textContent = "");
  const seq = String(await tplNextSeq(dir)).padStart(3, "0");
  out.textContent = `File kế tiếp: ${tplClBase.name}/${dir.name}/${TPL_PREFIX}_${seq}_…sql`;
}

/** Chuỗi SQL an toàn; rỗng/không có → `null` (không phải chuỗi rỗng). */
const tplQ = (v) =>
  v === null || v === undefined || v === ""
    ? "null"
    : "'" + String(v).split("'").join("''") + "'";

const tplSlug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const TPL_COLS = [
  "template_id",
  "template_name",
  "display_name",
  "description",
  "thumbnail_url",
  "preview_url",
  "category",
  "status",
  "sort_order",
  "is_active",
];

/**
 * Câu lệnh cho một thao tác. Tất cả đều IDEMPOTENT (chạy lại không lỗi):
 * insert dùng `on conflict do update`, update/delete khớp theo `template_id`.
 */
function tplSqlBody(action, p, oldKey) {
  if (action === "delete") {
    return `delete from public.templates\n where template_id = ${tplQ(oldKey)};`;
  }

  const val = (c) =>
    c === "sort_order"
      ? String(p[c] ?? 0)
      : c === "is_active"
        ? String(!!p[c])
        : tplQ(p[c]);

  let sql;
  if (action === "insert") {
    const sets = TPL_COLS.filter((c) => c !== "template_id")
      .map((c) => `       ${c} = excluded.${c}`)
      .join(",\n");
    sql =
      `insert into public.templates (${TPL_COLS.join(", ")})\n` +
      `values (${TPL_COLS.map(val).join(", ")})\n` +
      `on conflict (template_id) do update\n   set\n${sets},\n       updated_at = now();`;
  } else {
    const sets = TPL_COLS.map((c) => `       ${c} = ${val(c)}`).join(",\n");
    sql = `update public.templates\n   set\n${sets},\n       updated_at = now()\n where template_id = ${tplQ(oldKey)};`;
  }

  return sql + tplPricingSql(p);
}

/**
 * Câu upsert giá. Giá ở bảng RIÊNG `template_pricing`, khớp theo `template_name`
 * (không phải `template_id`) — mẫu đổi tên thư mục thì hàng giá cũ nằm lại dưới
 * tên cũ, phải sửa tay. Không nhập giá → chuỗi rỗng, changelog không đụng giá.
 */
function tplPricingSql(p) {
  if (!p?.pricing) return "";

  const name = tplQ(p.template_name);
  const price = String(p.pricing.price);
  const orig =
    p.pricing.original_price === null
      ? "null"
      : String(p.pricing.original_price);
  const desc = tplQ(
    `${p.display_name} — ${Number(p.pricing.price).toLocaleString("vi-VN")}đ`,
  );

  return (
    `\n\n-- Giá bán (bảng riêng, khớp theo template_name)\n` +
    `insert into public.template_pricing (template_name, price, original_price, description, is_active)\n` +
    `values (${name}, ${price}, ${orig}, ${desc}, true)\n` +
    `on conflict (template_name) do update\n   set\n` +
    `       price          = excluded.price,\n` +
    `       original_price = excluded.original_price,\n` +
    `       description    = excluded.description,\n` +
    `       is_active      = true,\n` +
    `       updated_at     = now();`
  );
}

/**
 * Sinh file changelog cho một thao tác với bảng `templates` rồi ghi xuống đĩa.
 * Trả về tên file, hoặc null nếu không ghi được (đã báo lỗi cho người dùng).
 */
async function tplWriteChangelog(action, payload, oldKey) {
  const key = action === "delete" ? oldKey : payload.template_id;
  const verb = { insert: "add", update: "update", delete: "delete" }[action];
  const title = {
    insert: `Thêm mẫu thiệp ${key}`,
    update: `Cập nhật mẫu thiệp ${oldKey}`,
    delete: `Xoá mẫu thiệp ${oldKey}`,
  }[action];
  const note =
    action === "delete"
      ? `--\n-- ⚠️ XOÁ DỮ LIỆU. Hàng template_pricing (nếu có) KHÔNG bị xoá theo.\n`
      : payload?.pricing
        ? `--\n-- Gồm cả giá bán (bảng template_pricing).\n`
        : "";
  return tplWriteSqlFile(
    `${verb}_template_${tplSlug(key)}`,
    title,
    note,
    tplSqlBody(action, payload, oldKey),
  );
}

/**
 * Ghi `dqvinh_<số>_<name>.sql` (kèm khối đầu file chuẩn) vào nhóm đang chọn.
 * Trả về tên file, hoặc null nếu không ghi được (đã báo lỗi cho người dùng).
 */
async function tplWriteSqlFile(name, title, note, body) {
  const dir = await tplClDir();
  if (!dir) {
    alert(
      "Chưa kết nối thư mục changelogs/ — bấm “Chọn thư mục” ở đầu tab Templates rồi thử lại.",
    );
    return null;
  }

  const seq = String(await tplNextSeq(dir)).padStart(3, "0");
  const filename = `${TPL_PREFIX}_${seq}_${name}.sql`;
  const today = new Date().toISOString().slice(0, 10);

  const sql =
    `-- ============================================================\n` +
    `-- ${title}\n` +
    `-- Ngày: ${today}\n` +
    `-- ------------------------------------------------------------\n` +
    `-- Sinh tự động từ tab "Templates" của admin. Mẫu thiệp là dữ liệu phải có\n` +
    `-- GIỐNG NHAU ở cả staging lẫn production nên đi bằng changelog, không ghi\n` +
    `-- thẳng vào một project.\n` +
    note +
    `--\n-- Cách chạy: dán vào Supabase → SQL Editor → Run (idempotent, chạy lại an toàn).\n` +
    `--            Chạy trên CẢ HAI project: staging trước, rồi production.\n` +
    `-- ============================================================\n\n` +
    body +
    `\n`;

  try {
    const fh = await dir.getFileHandle(filename, { create: true });
    const w = await fh.createWritable();
    await w.write(sql);
    await w.close();
  } catch (e) {
    console.error(e);
    alert("❌ Không ghi được file changelog: " + e.message);
    return null;
  }

  await tplRefreshNextFile();
  return filename;
}
