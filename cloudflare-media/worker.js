// Trả file nhạc theo Range (206). Kho file tĩnh luôn trả 200 trọn file, mà WebKit (mọi trình duyệt
// iPhone) xin nhạc từng khúc byte → mỗi khúc tải lại từ đầu file, phát khựng; trình duyệt khác cũng
// không tua được. Chỉ chạy cho /songs/* (`run_worker_first` ở wrangler.jsonc), còn lại là file tĩnh.
// Header ở public/_headers không chắc áp lên phản hồi do Worker dựng → khai lại ở đây.

const BASE_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Expose-Headers": "Accept-Ranges, Content-Range, Content-Length",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=31536000, immutable",
  "Accept-Ranges": "bytes",
};

function withHeaders(res, extra = {}, status = res.status) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries({ ...BASE_HEADERS, ...extra })) h.set(k, v);
  return new Response(res.body, { status, headers: h });
}

// "bytes=S-E" | "bytes=S-" | "bytes=-N" → {start, end}; null = không hiểu (trả trọn file);
// false = ngoài file (416). Nhiều khoảng một lúc thì bỏ qua, chuẩn HTTP cho phép trả 200.
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start, end;
  if (m[1] === "") {
    const n = +m[2];
    if (!n) return false;
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = +m[1];
    if (m[2] !== "" && +m[2] < start) return null; // khoảng ngược = cú pháp sai
    end = m[2] === "" ? size - 1 : Math.min(+m[2], size - 1);
  }
  return start < size && start <= end ? { start, end } : false;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Access-Control-Allow-Headers": "Range",
          "Access-Control-Max-Age": "86400",
        },
      });
    }
    const range = req.headers.get("Range");
    // Xin kho file tĩnh KHÔNG kèm Range để chắc nhận trọn file rồi tự cắt.
    const h = new Headers(req.headers);
    h.delete("Range");
    h.delete("If-Range");
    const asset = await env.ASSETS.fetch(new Request(req.url, { method: req.method, headers: h }));

    // 404/304… hoặc file bị nén khi truyền (độ dài byte không còn khớp) → trả nguyên.
    if (asset.status !== 200 || asset.headers.has("Content-Encoding")) return withHeaders(asset);
    if (!range || req.method !== "GET") return withHeaders(asset);
    // If-Range lệch ETag = bản trình duyệt đang giữ đã cũ → trả trọn file mới.
    const ifRange = req.headers.get("If-Range");
    if (ifRange && ifRange !== asset.headers.get("ETag")) return withHeaders(asset);

    const buf = await asset.arrayBuffer();
    const size = buf.byteLength;
    const r = parseRange(range, size);
    if (r === null) return withHeaders(new Response(buf, asset));
    if (r === false) {
      return new Response(null, {
        status: 416,
        headers: { ...BASE_HEADERS, "Content-Range": `bytes */${size}` },
      });
    }
    return withHeaders(
      new Response(buf.slice(r.start, r.end + 1), asset),
      {
        "Content-Range": `bytes ${r.start}-${r.end}/${size}`,
        "Content-Length": String(r.end - r.start + 1),
      },
      206,
    );
  },
};
