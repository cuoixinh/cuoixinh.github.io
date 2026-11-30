const http = require("http");
const fs = require("fs");
const path = require("path");
const { captureAll } = require("./capture");

const PORT = 3001;

// Tuần cưới của dữ liệu mẫu = hằng CX_DEMO_WEEK ở public/themes/preview-data.js (tab Templates của
// admin đọc/ghi qua đây rồi chụp lại ảnh mẫu). Sửa thẳng đúng dòng đó, không đụng phần khác.
const PREVIEW_DATA = path.join(__dirname, "..", "public", "themes", "preview-data.js");
const WEEK_LINE = /const CX_DEMO_WEEK = "(\d{4}-\d{2}-\d{2})";/;
const readDemoWeek = () => WEEK_LINE.exec(fs.readFileSync(PREVIEW_DATA, "utf8"))?.[1] || null;
function writeDemoWeek(week) {
  const t = Date.parse(`${week}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== week) {
    throw new Error(`Ngày không hợp lệ: ${week}`);
  }
  const src = fs.readFileSync(PREVIEW_DATA, "utf8");
  if (!WEEK_LINE.test(src)) throw new Error("Không thấy dòng const CX_DEMO_WEEK trong public/themes/preview-data.js");
  fs.writeFileSync(PREVIEW_DATA, src.replace(WEEK_LINE, `const CX_DEMO_WEEK = "${week}";`));
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  // GET /demo-week → {week} · POST /demo-week?week=yyyy-mm-dd → ghi tuần mới, trả {week, old}.
  if (url.pathname === "/demo-week") {
    const json = (code, body) => res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    try {
      if (req.method === "GET") return json(200, { week: readDemoWeek() });
      if (req.method === "POST") {
        const old = readDemoWeek();
        writeDemoWeek(String(url.searchParams.get("week") || ""));
        return json(200, { week: readDemoWeek(), old });
      }
    } catch (err) {
      return json(400, { error: err.message });
    }
  }

  // GET /scan?templates=name1,name2 — SSE stream chụp ảnh
  if (url.pathname === "/scan" && req.method === "GET") {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.writeHead(200);

    const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

    // Lọc theo danh sách được chọn (nếu có)
    const rawParam = url.searchParams.get("templates");
    const selected = rawParam
      ? rawParam.split(",").map((s) => s.trim()).filter(Boolean)
      : null;

    send({ type: "start", message: "Bắt đầu quét..." });

    captureAll((msg) => send({ type: "progress", message: msg }), selected)
      .then((results) => {
        // Mẫu khai CX_THEME.noScan không tính vào tổng — nó không phải việc
        // thất bại, mà là việc cố ý không làm.
        const skipped = results.filter((r) => r.skipped).length;
        const ok = results.filter((r) => r.ok && !r.skipped).length;
        const total = results.length - skipped;
        send({
          type: "done",
          message: `Hoàn thành: ${ok}/${total} ảnh${skipped ? ` (bỏ qua ${skipped})` : ""}.`,
          results,
        });
        res.end();
      })
      .catch((err) => {
        send({ type: "error", message: err.message });
        res.end();
      });

    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Scan server chạy tại http://127.0.0.1:${PORT}`);
  console.log(`  GET /scan?templates=a,b  — chụp ảnh (bỏ param = chụp tất cả)`);
  console.log(`  GET|POST /demo-week[?week=yyyy-mm-dd] — đọc/đổi tuần cưới của dữ liệu mẫu`);
});
