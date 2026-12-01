// Đọc header Range (một đoạn duy nhất) cho file đã có trọn trong bộ nhớ — Workers Assets
// không trả 206 mà Safari iOS đòi 206 mới chịu phát <video>. Dùng chung worker/index.js
// và scripts/dev-server.mjs. Trả null = bỏ qua Range, gửi trọn file 200 (hợp lệ theo
// RFC 9110, kể cả với nhiều đoạn); { bad: true } = ngoài cỡ file → 416.
export function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start, end;
  if (m[1] === "") {
    // "bytes=-N": N byte cuối.
    const n = Number(m[2]);
    if (n === 0) return { bad: true };
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    if (end < start) return m[2] === "" || start >= size ? { bad: true } : null;
  }
  if (start >= size) return { bad: true };
  return { start, end };
}
