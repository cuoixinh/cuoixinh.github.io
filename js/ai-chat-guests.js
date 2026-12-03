// Thẻ xác nhận THÊM khách mời trong khung chat XuXi (tool propose_guests của ai-chat). Chỉ khi
// khách bấm Xác nhận mới ghi — qua guestDAL → guest-handler (import), y như trang Khách mời: quyền,
// trần mỗi bên, bỏ trùng đều do server giữ. Nút Sửa chỉ sửa BẢN NHÁP trên thẻ (AI tách sai tên /
// xưng hô); khách ĐÃ có trong danh sách thì không sửa / xoá ở đây (cố ý).
// ai-assistant.js nạp file này lúc có thẻ; file tự nạp core/dal/guest-dal.js nếu trang chưa có.
(function () {
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // Khoá trùng — cùng guestKey của guest-handler (Họ tên + Tên trên thiệp + Xưng hô).
  const keyOf = (g) => [g.full_name, g.display_name, g.relationship].map((v) => String(v ?? "").trim()).join("||");

  // Link mời riêng — cùng dạng _guestLink (invitation-setup/guests/index.js) cho khách có mã.
  const linkOf = (slug, side, code) =>
    slug && code ? `${location.origin}/${slug}?${side === "groom" ? "" : "isGroom=false&"}g=${code}` : "";

  // Nạp một file của site (kèm ?v=) nếu trang chưa có — x-combobox chỉ trang Khách mời nạp sẵn.
  const loading = {};
  function need(path, ready) {
    if (ready()) return Promise.resolve();
    if (!loading[path]) {
      loading[path] = new Promise((done, fail) => {
        const s = document.createElement("script");
        const v = typeof CX_VERSION === "string" ? "?v=" + encodeURIComponent(CX_VERSION) : "";
        s.src = "/" + path + v;
        s.onload = done;
        s.onerror = () => {
          delete loading[path];
          fail(new Error("Không tải được " + path));
        };
        document.body.appendChild(s);
      });
    }
    return loading[path];
  }

  let dalP = null;
  function dal() {
    if (typeof guestDAL !== "undefined" && guestDAL) return Promise.resolve(guestDAL);
    if (!dalP) {
      dalP = new Promise((done, fail) => {
        const make = () => (typeof GuestDAL === "function" ? done(new GuestDAL()) : fail(new Error("no GuestDAL")));
        if (typeof GuestDAL === "function") return make();
        const s = document.createElement("script");
        const v = typeof CX_VERSION === "string" ? "?v=" + encodeURIComponent(CX_VERSION) : "";
        s.src = "/core/dal/guest-dal.js" + v;
        s.onload = make;
        s.onerror = () => {
          dalP = null;
          fail(new Error("Không tải được danh sách khách"));
        };
        document.body.appendChild(s);
      });
    }
    return dalP;
  }

  const btn = (attrs, label) => {
    const b = document.createElement("x-button");
    Object.entries(attrs).forEach(([k, v]) => b.setAttribute(k, v));
    b.textContent = label;
    return b;
  };

  const STATUS_LABEL = { dup: "Đã có trong danh sách", over: "Hết chỗ" };
  // Xưng hô cho combobox — bản sao GUEST_RELATIONS của invitation-setup/guests/index.js (cùng danh
  // sách ở ai-chat/tools.ts và ai-invitation); đổi một nơi thì đổi cả bốn.
  const GUEST_RELATIONS = [
    "Bạn", "Anh", "Chị", "Em", "Anh chị", "Vợ chồng", "Cô", "Chú", "Bác", "Dì", "Cậu",
    "Mợ", "Thím", "Ông", "Bà", "Thầy", "Cô giáo", "Đồng nghiệp", "Sếp", "Họ hàng", "Gia đình",
  ];
  // Độ dài ô — bằng MAX_FIELD_LEN / MAX_REL_LEN của guest-handler.
  const FIELD_LEN = 200;
  const REL_LEN = 100;

  function rowHTML(r) {
    const name = r.display_name || r.full_name;
    const sub = [r.display_name && r.full_name !== r.display_name ? r.full_name : "", r.relationship ? `Xưng hô: ${r.relationship}` : ""]
      .filter(Boolean)
      .join(" · ");
    const tag = STATUS_LABEL[r.status] ? `<span class="aichat-gp-tag">${STATUS_LABEL[r.status]}</span>` : "";
    return `<li class="aichat-gp-row${r.status !== "new" ? " is-off" : ""}">
      <div class="min-w-0 flex-1"><p class="aichat-gp-name">${esc(name)}</p>${sub ? `<p class="aichat-gp-sub">${esc(sub)}</p>` : ""}</div>${tag}</li>`;
  }

  // Chữ cái đầu của tên gọi (bỏ danh xưng đứng đầu: "Bác Hùng" → "H") cho ô tròn đầu hàng.
  const CALLS = /^(ông|bà|bác|cô|chú|dì|cậu|mợ|thím|anh|chị|em|bạn|gia đình|gđ)\s+/i;
  const initial = (name) => (String(name || "").trim().replace(CALLS, "").trim()[0] || "?").toUpperCase();

  // Một dòng nháp ở chế độ Sửa. data-i = vị trí trong bản nháp đang sửa.
  function editRowHTML(r, i) {
    const inp = (k, ph, max) =>
      `<input class="aichat-gp-in" data-k="${k}" maxlength="${max}" placeholder="${ph}" value="${esc(r[k])}" />`;
    return `<li class="aichat-gp-row aichat-gp-edit" data-i="${i}">
      <div class="aichat-gp-fields">
        ${inp("full_name", "Họ tên", FIELD_LEN)}
        <div class="aichat-gp-pair"><x-combobox class="aichat-gp-rel" placeholder="Xưng hô" searchable aria-label="Xưng hô"></x-combobox>${inp("display_name", "Tên trên thiệp (nếu khác)", FIELD_LEN)}</div>
      </div>
      <x-button variant="bare" icon-only class="aichat-gp-icon" data-gp-drop aria-label="Bỏ dòng này">
        <i data-lucide="x" style="width:14px;height:14px"></i></x-button></li>`;
  }

  function linkRowHTML(g, i) {
    const call = g.relationship ? `<span class="aichat-gp-call">${esc(g.relationship)}</span>` : "";
    const link = g.link
      ? `<p class="aichat-gp-sub aichat-gp-link" title="${esc(g.link)}">${esc(g.link.replace(/^https?:\/\//, ""))}</p>`
      : `<p class="aichat-gp-sub">Lấy link ở danh sách khách mời</p>`;
    const btn = g.link
      ? `<x-button variant="bare" icon-only class="aichat-gp-icon aichat-gp-copy" data-gp-copy="${esc(g.link)}" aria-label="Sao chép link của ${esc(g.name)}">
           <i data-lucide="copy" style="width:14px;height:14px"></i><i data-lucide="check" style="width:14px;height:14px"></i></x-button>`
      : "";
    return `<li class="aichat-gp-row">
      <span class="aichat-gp-avatar" data-tone="${i % 4}">${esc(initial(g.name))}</span>
      <div class="min-w-0 flex-1"><p class="aichat-gp-name">${esc(g.name)}${call}</p>${link}</div>${btn}</li>`;
  }

  async function copy(text, el) {
    try {
      await navigator.clipboard.writeText(text);
      el.classList.add("is-done");
      setTimeout(() => el.classList.remove("is-done"), 1500);
    } catch {
      window.prompt?.("Sao chép link:", text);
    }
  }

  // plan = guest_plan của server, thêm `state` sau khi khách bấm: {done, added, skipped, links} | {cancelled}.
  // hooks: save() ghi lại lịch sử chat · done(text) để lại ghi chú cho XuXi · scroll().
  function render(slot, plan, hooks) {
    const card = document.createElement("div");
    card.className = "aichat-card aichat-gp";
    slot.replaceWith(card);
    if (!Array.isArray(plan.rows)) plan.rows = [];
    const fresh = () => plan.rows.filter((r) => r.status === "new");
    // Bản nháp đang sửa (null = không ở chế độ Sửa) — chỉ ghi vào plan.rows khi bấm Xong.
    let draft = null;
    const guestsHref = `/invitation-setup/guests/?id=${encodeURIComponent(plan.wedding_id)}&from=list`;

    const paint = () => {
      const st = plan.state || {};
      card.innerHTML = "";
      const head = document.createElement("div");
      head.className = "aichat-gp-head";
      head.innerHTML = st.done
        ? `<p class="aichat-gp-title"><i data-lucide="circle-check" style="width:16px;height:16px"></i>Đã thêm ${st.added} khách vào ${esc(plan.side_label)}</p><p class="aichat-gp-sub">${esc(plan.couple)}${st.skipped ? ` · bỏ qua ${st.skipped} khách trùng / hết chỗ` : ""}</p>`
        : draft
          ? `<p class="aichat-gp-title">Sửa danh sách trước khi thêm</p><p class="aichat-gp-sub">${esc(plan.side_label)} · ${esc(plan.couple)}</p>`
          : `<p class="aichat-gp-title">Thêm ${fresh().length} khách vào ${esc(plan.side_label)}</p><p class="aichat-gp-sub">${esc(plan.couple)}${st.cancelled ? " · đã huỷ" : ""}</p>`;
      card.appendChild(head);

      const list = document.createElement("ul");
      list.className = "aichat-gp-list" + (st.done ? " is-done" : "");
      list.innerHTML = st.done
        ? (st.links || []).map(linkRowHTML).join("")
        : draft
          ? draft.map(editRowHTML).join("") || `<li class="aichat-gp-row aichat-gp-sub">Đã bỏ hết các dòng.</li>`
          : plan.rows.map(rowHTML).join("");
      card.appendChild(list);

      const foot = document.createElement("div");
      foot.className = "aichat-gp-foot";
      if (st.error) foot.appendChild(Object.assign(document.createElement("p"), { className: "aichat-gp-err", textContent: st.error }));
      if (st.done) {
        if (st.links?.some((g) => g.link)) foot.appendChild(btn({ variant: "outline", size: "sm", icon: "copy", "data-gp-all": "" }, "Sao chép tất cả link"));
        foot.appendChild(btn({ variant: "soft", size: "sm", icon: "arrow-up-right", "data-href": guestsHref }, "Mở danh sách khách mời"));
      } else if (draft) {
        foot.appendChild(btn({ variant: "ghost", tone: "neutral", size: "sm", "data-gp-edit-cancel": "" }, "Huỷ sửa"));
        foot.appendChild(btn({ variant: "fill", size: "sm", "data-gp-edit-done": "" }, "Xong"));
      } else if (!st.cancelled) {
        const n = fresh().length;
        if (!n) foot.appendChild(Object.assign(document.createElement("p"), { className: "aichat-gp-sub mr-auto", textContent: "Không có khách mới để thêm." }));
        foot.appendChild(btn({ variant: "ghost", tone: "neutral", size: "sm", "data-gp-cancel": "" }, "Huỷ"));
        foot.appendChild(btn({ variant: "outline", size: "sm", icon: "pencil", "data-gp-edit": "" }, "Sửa"));
        if (n) foot.appendChild(btn({ variant: "fill", size: "sm", "data-gp-ok": "" }, `Xác nhận thêm ${n} khách`));
      }
      card.appendChild(foot);
      // Combobox xưng hô: nạp danh sách + giá trị của từng dòng nháp (giá trị lạ vẫn hiện nguyên).
      card.querySelectorAll("x-combobox.aichat-gp-rel").forEach((cb) => {
        const r = draft?.[Number(cb.closest("[data-i]")?.dataset.i)];
        cb.setOptions?.(GUEST_RELATIONS.map((v) => ({ value: v, label: v })));
        cb.value = r?.relationship || GUEST_RELATIONS[0];
      });
      window.lucide?.createIcons({ root: card });
      hooks.scroll?.();
    };

    // Bấm Xong: bỏ dòng trống, gỡ khoảng trắng thừa rồi tính lại trùng / hết chỗ theo danh sách
    // THẬT hiện tại (đọc lại) + số chỗ trống lúc soạn — guest-handler vẫn kiểm lại lúc ghi.
    async function finishEdit(doneBtn) {
      const tidy = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
      const rows = draft
        .map((r) => ({
          full_name: tidy(r.full_name, FIELD_LEN),
          display_name: tidy(r.display_name, FIELD_LEN),
          relationship: tidy(r.relationship, REL_LEN) || "Bạn",
        }))
        .filter((r) => r.full_name);
      doneBtn.disabled = true;
      let seen = new Set();
      try {
        const all = await (await dal()).getGuests(plan.wedding_id, plan.side);
        seen = new Set((Array.isArray(all) ? all : []).map(keyOf));
      } catch {
        /* không đọc được thì chỉ bỏ trùng trong chính bản nháp; server vẫn chặn trùng lúc ghi */
      }
      let room = Number.isFinite(plan.room) ? plan.room : rows.length;
      plan.rows = rows.map((r) => {
        const k = keyOf(r);
        if (seen.has(k)) return { ...r, status: "dup" };
        seen.add(k);
        if (room <= 0) return { ...r, status: "over" };
        room--;
        return { ...r, status: "new" };
      });
      draft = null;
      plan.state = null;
      hooks.save?.();
      paint();
    }

    async function confirm(okBtn) {
      okBtn.disabled = true;
      okBtn.textContent = "Đang thêm…";
      const sending = fresh().map(({ full_name, display_name, relationship }) => ({ full_name, display_name, relationship }));
      try {
        const d = await dal();
        const res = await d.importGuestsViaEdge(plan.wedding_id, plan.side, sending);
        // Đọc lại danh sách để lấy mã link của khách vừa thêm (mã do DB sinh). Hỏng thì vẫn báo đã thêm.
        let byKey = new Map();
        try {
          const all = await d.getGuests(plan.wedding_id, plan.side);
          byKey = new Map((Array.isArray(all) ? all : []).map((g) => [keyOf(g), g]));
        } catch {
          /* link lấy ở trang Khách mời */
        }
        const links = sending
          .filter((g) => byKey.has(keyOf(g)))
          .map((g) => ({
            name: g.display_name || g.full_name,
            relationship: g.relationship,
            link: linkOf(plan.slug, plan.side, byKey.get(keyOf(g)).code),
          }));
        const added = Number(res?.inserted) || 0;
        plan.state = { done: true, added, skipped: Number(res?.skipped) || 0, links };
        hooks.save?.();
        paint();
        hooks.done?.(`(Đã thêm ${added} khách vào ${plan.side_label} của thiệp ${plan.couple})`);
      } catch (e) {
        plan.state = { error: e?.message || "Chưa thêm được khách, bạn thử lại nhé." };
        paint();
      }
    }

    // Gõ trong ô nháp: ghi thẳng vào bản nháp (không vẽ lại — mất con trỏ đang gõ).
    card.addEventListener("input", (e) => {
      const inp = e.target.closest(".aichat-gp-in");
      const i = Number(inp?.closest("[data-i]")?.dataset.i);
      if (draft && draft[i]) draft[i][inp.dataset.k] = inp.value;
    });
    card.addEventListener("change", (e) => {
      const cb = e.target.closest?.("x-combobox.aichat-gp-rel");
      const i = Number(cb?.closest("[data-i]")?.dataset.i);
      if (draft && draft[i]) draft[i].relationship = cb.value;
    });

    card.addEventListener("click", (e) => {
      const edit = e.target.closest("[data-gp-edit]");
      if (edit && !edit.disabled) {
        edit.disabled = true;
        need("core/x-combobox.js", () => !!customElements.get("x-combobox"))
          .then(() => {
            draft = plan.rows.map(({ full_name, display_name, relationship }) => ({ full_name, display_name, relationship }));
            plan.state = null;
          })
          .catch(() => {
            plan.state = { error: "Chưa tải được ô sửa — bạn thử tải lại trang nhé." };
          })
          .finally(paint);
        return;
      }
      if (e.target.closest("[data-gp-edit-cancel]")) {
        draft = null;
        return void paint();
      }
      const drop = e.target.closest("[data-gp-drop]");
      if (drop && draft) {
        draft.splice(Number(drop.closest("[data-i]").dataset.i), 1);
        return void paint();
      }
      const fin = e.target.closest("[data-gp-edit-done]");
      if (fin && !fin.disabled) return void finishEdit(fin);
      const ok = e.target.closest("[data-gp-ok]");
      if (ok && !ok.disabled) return void confirm(ok);
      if (e.target.closest("[data-gp-cancel]")) {
        plan.state = { cancelled: true };
        hooks.save?.();
        return void paint();
      }
      const one = e.target.closest("[data-gp-copy]");
      if (one) return void copy(one.dataset.gpCopy, one);
      const all = e.target.closest("[data-gp-all]");
      if (all) {
        const text = (plan.state?.links || []).filter((g) => g.link).map((g) => `${g.name}: ${g.link}`).join("\n");
        copy(text, all);
      }
    });

    paint();
  }

  window.CXChatGuests = { render };
})();
