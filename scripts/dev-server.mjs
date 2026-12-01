#!/usr/bin/env node
// Server tĩnh CHỈ dùng khi chạy local (thay Live Server / python -m http.server).
//
//   npm run dev                    → http://localhost:5500, dữ liệu STAGING
//   npm run dev -- --env=production→ chạy trên dữ liệu production (thiệp thật)
//   npm run dev -- --port=5500     → đổi cổng
//   npm run dev -- --no-reload     → tắt tự tải lại khi sửa file
//   npm run dev -- --no-csp        → tắt header bảo mật của `_headers` (xem dưới)
//
// Lý do tồn tại: local mặc định phải là staging, mà luật của repo là TRONG MÃ
// không có chỗ nào rẽ nhánh theo môi trường. Nên chỗ rẽ nằm ở đây — server tự
// nối `core/config.<env>.js` vào cuối `core/config.js` lúc trả file, y hệt cách
// `scripts/deploy-public.mjs --env=staging` dựng bản staging. Trình duyệt vẫn
// thấy đúng MỘT file `core/config.js`, không trang nào phải khai thêm thẻ script.
//
// Hệ quả cần nhớ: mở trang bằng Live Server (cổng 5500) là KHÔNG qua server này
// → rơi về production. Cổng in ra lúc khởi động mới là cổng chạy staging.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { watch, statSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_THEME,
  LOCK_CODES,
  REWRITE_ATTRS,
  THEME_NAME,
  rewriteAttr,
  routeHead,
  desktopWide,
  paletteStyle,
  slugSegment,
  themeDir,
} from "../worker/route-html.mjs";
import { byteRange } from "../worker/byte-range.mjs";
import { promoVideoRoutes } from "./promo-video.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const ENV = flag("env", "staging");
const PORT = Number(flag("port", 5500));
const RELOAD = !args.includes("--no-reload");
const CSP = !args.includes("--no-csp");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

// ===== Tự tải lại khi sửa file =====

const clients = new Set();
// Chỉ trang TRÊN CÙNG mở kết nối: trang thiệp trên máy tính tự dựng khung điện
// thoại rồi nạp lại chính mình trong iframe, mở cả ở đó là mỗi tab giữ hai kết
// nối (HTTP/1.1 chỉ cho 6 mỗi origin) và mỗi lần sửa file lại tải lại hai lượt.
// Trang cha tải lại thì iframe đi theo.
const RELOAD_SNIPPET = `<script>if(window.top===window)new EventSource("/__reload").onmessage=()=>location.reload()</script>`;

// Đuôi file trình duyệt thật sự nạp. Windows còn bắn sự kiện cho THƯ MỤC (chỉ
// cần metadata bị chạm) và cho file tạm của editor — không lọc thì trang đang
// mở tự tải lại tuy chẳng có gì đổi.
const RELOAD_EXT =
  /\.(html?|css|m?js|json|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|mp3|mp4|xml|txt)$/i;

function watchRepo() {
  const skip = /(^|[\\/])(\.git|node_modules|dist|\.vscode|\.promo-videos)([\\/]|$)/;
  // Dữ liệu mẫu: tab "Dữ liệu mẫu" của admin ghi ảnh + data.json xuống đây, mỗi file là một lượt
  // tải lại cắt ngang chính vòng lưu đó (xem assets/data-template/README.md). Bỏ TRỌN thư mục,
  // kể cả data.json: nó được ghi ngay ĐẦU lần lưu, theo dõi nó là trang tải lại sau 120ms rồi
  // "lưu dở dang tự ghi tiếp" ghi lại nó → tải lại vô tận.
  const skipImg = /(^|[\\/])assets[\\/]data-template([\\/]|$)/i;
  const seen = new Map(); // đường dẫn → mtime lần trước
  // Ổ NTFS bật Last Access Time thì chỉ cần ĐỌC file (chính server trả file,
  // editor, git, antivirus…) cũng bắn "change". File chưa có trong `seen` mà
  // mtime cũ hơn lúc khởi động = chỉ bị đọc, không phải bị sửa.
  const startedAt = Date.now();
  let timer = null;
  try {
    watch(ROOT, { recursive: true }, (_e, file) => {
      if (!file || skip.test(file) || skipImg.test(file)) return;
      if (!RELOAD_EXT.test(file)) return;
      // Chốt lần cuối bằng mtime: sự kiện không đổi nội dung thì bỏ qua.
      let info;
      try {
        info = statSync(path.join(ROOT, file));
      } catch {
        return; // file vừa bị xoá/đổi tên
      }
      if (info.isDirectory()) return;
      const stamp = `${info.mtimeMs}:${info.size}`;
      const prev = seen.get(file);
      seen.set(file, stamp);
      if (prev === stamp) return;
      if (prev === undefined && info.mtimeMs < startedAt) return;
      clearTimeout(timer); // một lần lưu có thể bắn nhiều sự kiện
      timer = setTimeout(() => {
        for (const res of clients) res.write("data: reload\n\n");
      }, 120);
    });
  } catch {
    console.log("  (không theo dõi được thư mục — tự tải lại tắt)");
  }
}

// ===== Header bảo mật như Cloudflare =====
// Đọc khối `/*` của `_headers` — đúng thứ Cloudflare gắn vào mọi FILE TĨNH ở bản
// build. Thiếu nó thì thứ vi phạm CSP (new Function/eval, font CDN, miền lạ…)
// chạy ngon ở local mà chết im lặng trên web. Bỏ đúng hai thứ chỉ hợp với HTTPS:
// HSTS và `upgrade-insecure-requests` (đẩy mọi request sang https://localhost →
// trang trắng). Trang do worker tự dựng (link /<slug>, 404) KHÔNG nhận header này
// trên production, nên ở đây cũng không. Đọc lại khi file đổi.
let _hdrCache = { mtime: 0, headers: {} };
function securityHeaders() {
  if (!CSP) return {};
  const file = path.join(ROOT, "_headers");
  let mtime;
  try {
    mtime = statSync(file).mtimeMs;
  } catch {
    return {};
  }
  if (mtime === _hdrCache.mtime) return _hdrCache.headers;
  const headers = {};
  let inAll = false;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      inAll = raw.trim() === "/*";
      continue;
    }
    const m = inAll && raw.trim().match(/^([\w-]+):\s*(.+)$/);
    if (m) headers[m[1]] = m[2];
  }
  delete headers["Strict-Transport-Security"];
  if (headers["Content-Security-Policy"]) {
    headers["Content-Security-Policy"] = headers["Content-Security-Policy"]
      .split(";")
      .map((d) => d.trim())
      .filter((d) => d && d !== "upgrade-insecure-requests")
      .join("; ");
  }
  _hdrCache = { mtime, headers };
  return headers;
}

// ===== Nội dung trả về =====

/** `core/config.js` + phần khác biệt của môi trường, nối y như lúc build.
 *  `raw` = trả bản gốc: trang admin tự nối override theo dải chọn môi trường. */
async function buildConfig(raw) {
  const base = await readFile(path.join(ROOT, "core/config.js"), "utf8");
  if (raw || ENV === "production") return base;

  const override = path.join(ROOT, `core/config.${ENV}.js`);
  try {
    return base + "\n" + (await readFile(override, "utf8"));
  } catch {
    // Thiếu file override mà vẫn chạy tiếp là lặng lẽ dùng dữ liệu production —
    // đúng thứ nguy hiểm nhất ở đây, nên chặn hẳn.
    throw new Error(`Không có core/config.${ENV}.js`);
  }
}

// ===== Link thiệp /<slug> =====
// Bản local của themePage() ở worker/index.js: trả trang mẫu ngay tại /<slug>.
// Node không có HTMLRewriter nên đổi thuộc tính bằng regex — luật (thuộc tính nào,
// đổi ra sao, chèn gì) dùng chung ở route-html.mjs; sửa cách áp ở đây thì sửa cả
// worker. Không dựng thẻ og: chỉ crawler cần, mà crawler không tới localhost.

/** Supabase của môi trường đang chạy — chạy chính config.js trong sandbox DOM giả. */
async function supabaseConfig() {
  const ctx = {
    document: { querySelectorAll: () => [] },
    location: { origin: `http://localhost:${PORT}` },
  };
  vm.createContext(ctx);
  vm.runInContext(`${await buildConfig(false)}\n;globalThis.__CFG = CONFIG;`, ctx);
  return ctx.__CFG.supabase;
}

const ATTR_RE = new RegExp(`(\\s(${REWRITE_ATTRS.join("|")})=)(?:"([^"]*)"|'([^']*)')`, "gi");

function rewriteTag(tag, dir) {
  return tag.replace(ATTR_RE, (m, pre, name, dq, sq) => {
    const v = dq ?? sq;
    const out = rewriteAttr(name.toLowerCase(), v, dir);
    return out === v ? m : `${pre}"${out}"`;
  });
}

// Chỉ đụng thuộc tính của THẺ như HTMLRewriter: nội dung <script>/<style>/comment
// để nguyên (thẻ mở của <script src> thì vẫn đổi).
function rewriteHtml(html, dir) {
  return html
    .split(/(<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->)/i)
    .map((part, i) => {
      if (i % 2 === 0) return rewriteTag(part, dir);
      return part.startsWith("<script")
        ? part.replace(/^<script\b[^>]*>/i, (t) => rewriteTag(t, dir))
        : part;
    })
    .join("");
}

/** HTML trang mẫu cho slug; null khi không dựng được → nơi gọi trả 404.html như cũ. */
async function slugPage(slug) {
  const { edgeUrl, anonKey } = await supabaseConfig();
  const r = await fetch(`${edgeUrl}?slug=${encodeURIComponent(slug)}`, {
    headers: { Authorization: `Bearer ${anonKey}` },
  });
  const w = await r.json().catch(() => null);
  if (!w || (!r.ok && !LOCK_CODES.includes(w.code)) || w.is_published === false) return null;
  const theme = String(w.theme || DEFAULT_THEME);
  if (!THEME_NAME.test(theme)) return null;
  const dir = themeDir(theme);
  const html = await readFile(path.join(ROOT, dir, "index.html"), "utf8");
  return rewriteHtml(html, dir).replace("</head>", routeHead(slug, theme, desktopWide(w), paletteStyle(w)) + "</head>");
}

/** Đường dẫn trong repo cho URL, hoặc null nếu trỏ ra ngoài. */
function resolveSafe(pathname) {
  const p = path.resolve(ROOT, "." + decodeURIComponent(pathname));
  return p === ROOT || p.startsWith(ROOT + path.sep) ? p : null;
}

async function readTarget(file) {
  const info = await stat(file);
  return info.isDirectory()
    ? { file: path.join(file, "index.html"), body: await readFile(path.join(file, "index.html")) }
    : { file, body: await readFile(file) };
}

// Tab "Tạo Video Quảng Cáo" của admin: quay video bằng Chrome không giao diện.
const promoVideo = promoVideoRoutes({ root: ROOT, port: PORT });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (await promoVideo(req, res, url)) return;

  if (url.pathname === "/__reload") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(": ok\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  // Mọi thứ no-store: cache của trình duyệt lúc dev chỉ tổ làm mình sửa xong
  // không thấy đổi rồi đi tìm nhầm chỗ.
  const send = (code, type, body, extra) =>
    res.writeHead(code, { ...extra, "Content-Type": type, "Cache-Control": "no-store" }).end(body);
  // File tĩnh nhận header như trên Cloudflare; `admin/` không ra web nên để trống.
  const assetHeaders = url.pathname.startsWith("/admin/") ? {} : securityHeaders();

  if (url.pathname === "/core/config.js") {
    try {
      return send(200, MIME[".js"], await buildConfig(url.searchParams.has("raw")), assetHeaders);
    } catch (e) {
      return send(500, MIME[".txt"], String(e.message));
    }
  }

  const target = resolveSafe(url.pathname);
  if (!target) return send(403, MIME[".txt"], "Forbidden");

  let hit;
  try {
    hit = await readTarget(target);
  } catch {
    // Link thiệp → trang mẫu ngay tại URL đó, như worker production.
    const slug = slugSegment(url.pathname);
    const page = slug ? await slugPage(slug).catch(() => null) : null;
    if (page) return send(200, MIME[".html"], RELOAD ? page + RELOAD_SNIPPET : page);
    // Không có file → trả 404.html như worker production (notFoundPage): đường lùi
    // của link thiệp khi không dựng được trang mẫu.
    try {
      const body = await readFile(path.join(ROOT, "404.html"), "utf8");
      return send(404, MIME[".html"], RELOAD ? body + RELOAD_SNIPPET : body);
    } catch {
      return send(404, MIME[".txt"], "404");
    }
  }

  const ext = path.extname(hit.file).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  if (ext === ".html" && RELOAD) {
    return send(200, type, hit.body.toString("utf8") + RELOAD_SNIPPET, assetHeaders);
  }
  // Video màn mở đầu trả Range như worker production (videoAsset) — mở từ iPhone qua LAN mới phát.
  if (url.pathname.startsWith("/assets/videos/")) {
    const size = hit.body.length;
    const r = req.method === "GET" ? byteRange(req.headers.range, size) : null;
    const ranged = { ...assetHeaders, "Accept-Ranges": "bytes" };
    if (r?.bad) return send(416, type, "", { ...ranged, "Content-Range": `bytes */${size}` });
    if (r) {
      ranged["Content-Range"] = `bytes ${r.start}-${r.end}/${size}`;
      ranged["Content-Length"] = r.end - r.start + 1;
      return send(206, type, hit.body.subarray(r.start, r.end + 1), ranged);
    }
    return send(200, type, hit.body, { ...ranged, "Content-Length": size });
  }
  send(200, type, hit.body, assetHeaders);
});

server.listen(PORT, () => {
  const env = ENV === "production" ? "PRODUCTION (dữ liệu thật)" : ENV.toUpperCase();
  console.log(`\n  Cưới Xinh — http://localhost:${PORT}`);
  console.log(`  Môi trường: ${env}`);
  console.log(`  Tự tải lại: ${RELOAD ? "bật" : "tắt"}`);
  console.log(`  CSP như web: ${CSP ? "bật (--no-csp để tắt)" : "TẮT — lỗi CSP sẽ không hiện ở local"}\n`);
  if (RELOAD) watchRepo();
});
