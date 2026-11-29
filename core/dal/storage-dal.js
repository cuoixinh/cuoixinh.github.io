/** DAL — Storage: upload / delete file trên Supabase Storage. */

class StorageDAL {
  constructor(supabaseClient, config) {
    this.supabase = supabaseClient;
    this.bucket = "wedding-images";
    this.storageBaseUrl = config.cloudflare.imageProxy || config.supabase.storageUrl;
    this.uploadBaseUrl = `${config.supabase.url}/storage/v1/object/${this.bucket}`;
    this.anonKey = config.supabase.anonKey;
    // Bật khi một lượt upload treo/đứt mạng — nơi gọi đọc để bớt số ảnh đẩy song song.
    this.slowNetwork = false;
    this._tok = null; // { token, exp } — token dùng lại cho cả loạt ảnh
    this._tokP = null;
  }

  // Gửi bằng XHR thay cho supabase-js: supabase-js lấy phiên (khoá chung giữa các tab)
  // trước MỖI ảnh và không huỷ được request. Ở đây token lấy một lần cho cả loạt, request
  // huỷ thật khi treo (không nhích byte nào STALL_MS) rồi thử lại. Lần thử lại trùng tên
  // gặp "đã tồn tại" = lần trước thực ra đã lên (mất phản hồi) → coi là xong.
  // opts.onProgress(loaded, total) — tiến độ byte của ảnh này (về 0 khi thử lại).
  async uploadFile(filename, file, opts = {}) {
    // Đọc thử byte đầu trước khi gửi: trình duyệt mất dữ liệu ảnh thì request vẫn đi
    // với thân rỗng (400 "No content provided") mà không ai biết. Ảnh đã được chép vào
    // bộ nhớ từ lúc chọn/khôi phục (CXImagePick) nên đọc thử là đủ, khỏi nhân bản cả file.
    // code UNREADABLE = ảnh hỏng hẳn, nơi gọi bỏ khỏi hàng chờ thay vì thử lại.
    let readable = false;
    try {
      readable = file.size > 0 && (await file.slice(0, 1).arrayBuffer()).byteLength > 0;
    } catch (e) {
      console.warn("Không đọc được ảnh trước khi upload:", e);
    }
    if (!readable) {
      const err = new Error("Ảnh không còn đọc được, bạn chọn lại ảnh này");
      err.code = "UNREADABLE";
      throw err;
    }

    const delays = StorageDAL.RETRY_DELAYS_MS;
    let authRetried = false;
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await this._send(filename, file, await this._token(), opts.onProgress);
      } catch (e) {
        if (["STALL", "NETWORK", "TIMEOUT"].includes(e.code)) this.slowNetwork = true;
        if (!e.retry || attempt >= delays.length) throw e;
        await new Promise((r) => setTimeout(r, delays[attempt]));
        continue;
      }

      if (res.status >= 200 && res.status < 300) return filename;
      if (attempt > 0 && StorageDAL._isDuplicate(res)) return filename;
      const code = StorageDAL._code(res);
      if ((code === 401 || code === 403) && !authRetried) {
        authRetried = true; // token hết hạn/không hợp lệ → xin token mới, thử đúng một lần
        this._tok = null;
        attempt--;
        continue;
      }
      if ((code >= 500 || code === 429) && attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
        continue;
      }
      throw StorageDAL._httpError(res);
    }
  }

  // Token đăng nhập qua CXAuth, dùng lại tới khi còn dưới 2 phút. Gọi song song thì
  // chung một lượt lấy. Có hạn chờ riêng: treo ở đây là lỗi phiên, không phải lỗi mạng ảnh.
  async _token() {
    // Đăng ký lúc dùng lần đầu, không ở constructor: trang chỉ cần getPublicUrl không phải đụng CXAuth.
    if (!this._unsub && window.CXAuth?.onChange) {
      this._unsub = window.CXAuth.onChange(() => {
        this._tok = null; // đổi/thoát phiên → bỏ token cũ
      });
    }
    if (this._tok && this._tok.exp - Date.now() > 120000) return this._tok.token;
    if (!this._tokP) {
      this._tokP = (async () => {
        let timer;
        const timeout = new Promise((resolve) => {
          timer = setTimeout(() => resolve(null), StorageDAL.TOKEN_TIMEOUT_MS);
        });
        try {
          const token = await Promise.race([window.CXAuth?.accessToken?.() ?? null, timeout]);
          if (!token) {
            const err = new Error("Chưa lấy được phiên đăng nhập, bạn thử lưu lại hoặc đăng nhập lại");
            err.code = "AUTH";
            throw err;
          }
          this._tok = { token, exp: StorageDAL._jwtExp(token) };
          return token;
        } finally {
          clearTimeout(timer);
          this._tokP = null;
        }
      })();
    }
    return this._tokP;
  }

  // Một lượt gửi. Resolve {status, body} khi có phản hồi (kể cả 4xx/5xx); reject khi
  // đứt mạng / treo / quá hạn, kèm `retry` cho biết có nên thử lại không.
  _send(filename, file, token, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const total = file.size;
      let last = Date.now();
      let sent = false; // đã đẩy hết byte, đang chờ máy chủ trả lời
      let moving = false; // đã có sự kiện tiến độ — trước đó còn đang mở kết nối
      const started = last;
      const fail = (code, message, retry) => {
        clearInterval(watch);
        const err = new Error(message);
        err.code = code;
        err.retry = retry;
        reject(err);
      };

      // Chậm mà vẫn nhích thì cứ chờ; chỉ huỷ khi đứng im. Lúc mở kết nối (chưa có tiến
      // độ) và sau khi đẩy hết byte (bộ đệm mạng còn đang xả) thì chờ lâu hơn. Quá MAX_MS
      // mà vẫn nhích = mạng quá yếu, thử lại cũng vậy nên không thử nữa.
      const watch = setInterval(() => {
        const now = Date.now();
        const limit = sent || !moving ? StorageDAL.RESPONSE_WAIT_MS : StorageDAL.STALL_MS;
        if (now - last > limit) {
          xhr.abort();
          fail("STALL", "Mạng chập chờn, ảnh không lên được", true);
        } else if (now - started > StorageDAL.MAX_MS) {
          xhr.abort();
          fail("TIMEOUT", "Mạng quá chậm, ảnh chưa lên được, bạn thử lưu lại sau", false);
        }
      }, 1000);

      xhr.upload.onprogress = (e) => {
        last = Date.now();
        moving = true;
        if (e.loaded >= total) sent = true;
        onProgress?.(Math.min(e.loaded, total), total);
      };
      xhr.upload.onload = () => {
        last = Date.now();
        sent = true;
        onProgress?.(total, total);
      };
      xhr.onload = () => {
        clearInterval(watch);
        resolve({ status: xhr.status, body: xhr.responseText });
      };
      xhr.onerror = () => fail("NETWORK", "Mất kết nối khi đang tải ảnh lên", true);

      xhr.open("POST", `${this.uploadBaseUrl}/${filename}`);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.setRequestHeader("apikey", this.anonKey);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.setRequestHeader("cache-control", "max-age=3600");
      xhr.setRequestHeader("Content-Type", file.type || StorageDAL._mimeOf(filename));
      onProgress?.(0, total);
      xhr.send(file);
    });
  }

  static _json(body) {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }

  // Storage báo trùng tên bằng HTTP 409 hoặc 400 kèm statusCode "409" / "Duplicate" tuỳ phiên bản.
  static _isDuplicate(res) {
    if (res.status === 409) return true;
    const j = StorageDAL._json(res.body);
    return String(j?.statusCode) === "409" || j?.error === "Duplicate";
  }

  // Mã lỗi thật: Storage có phiên bản trả HTTP 400 rồi để mã thật ở `statusCode` của thân.
  static _code(res) {
    const c = Number(StorageDAL._json(res.body)?.statusCode);
    return res.status === 400 && c >= 400 ? c : res.status;
  }

  static _httpError(res) {
    const j = StorageDAL._json(res.body);
    const code = StorageDAL._code(res);
    const detail = j?.message || j?.error || `HTTP ${res.status}`;
    let message = `Upload failed: ${detail}`;
    if (code === 401 || code === 403)
      message = "Phiên đăng nhập hết hạn, bạn đăng nhập lại rồi lưu";
    else if (code === 413) message = "Ảnh quá lớn, máy chủ không nhận";
    const err = new Error(message);
    err.code = `HTTP_${code}`;
    err.status = code;
    return err;
  }

  static _jwtExp(token) {
    try {
      const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return (JSON.parse(atob(p)).exp || 0) * 1000;
    } catch {
      return 0; // không đọc được hạn → lần sau xin lại
    }
  }

  static _mimeOf(filename) {
    const ext = String(filename).split(".").pop().toLowerCase();
    const MAP = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
      gif: "image/gif", avif: "image/avif", bmp: "image/bmp", svg: "image/svg+xml" };
    return MAP[ext] || "application/octet-stream";
  }

  // CỐ Ý KHÔNG có deleteFile/deleteFiles ở đây. Role `authenticated` chỉ được
  // `select`/`insert` trên storage.objects (changelogs/RC01/manual/dqvinh_001_storage_policies.sql) nên trình duyệt
  // không xoá được file — và đó là điều mình muốn: xoá ảnh đi qua Edge Function
  // `wedding-admin` (payload `deleted_images`), nơi khoá service role kiểm ảnh có
  // thuộc đúng thiệp rồi mới xoá. Thêm hàm xoá ở đây là mở lại đường ghi thẳng.

  // TÊN FILE trong bucket → URL xem được. Chỉ ghép khi đầu vào ĐÚNG là tên file:
  // giá trị đã là địa chỉ hoàn chỉnh (`http(s):`, `blob:`, `data:`, `//host`) hay
  // đường dẫn của trang (`/`, `./`, `../`) đều trả nguyên. Đây là chốt cuối —
  // ghép một `blob:` vào sẽ ra URL kiểu `…/wedding-images/blob:https://…`: ảnh vỡ
  // mà phải soi tận URL mới thấy. Nơi gọi không cần tự lọc trước.
  getPublicUrl(filename) {
    const v = typeof filename === "string" ? filename.trim() : "";
    if (!v) return "";

    if (
      /^[a-z][a-z0-9+.-]*:/i.test(v) || // có scheme: http(s), blob, data…
      v.startsWith("//") ||
      v.startsWith("/") ||
      v.startsWith("./") ||
      v.startsWith("../")
    ) {
      return v;
    }

    return `${this.storageBaseUrl}/${v}`;
  }
}

// Không nhích byte nào quá STALL_MS → huỷ, thử lại. Đẩy hết byte rồi thì chờ phản hồi
// tới RESPONSE_WAIT_MS. MAX_MS là trần một lượt dù vẫn đang nhích.
StorageDAL.STALL_MS = 20000;
StorageDAL.RESPONSE_WAIT_MS = 60000;
StorageDAL.MAX_MS = 180000;
StorageDAL.TOKEN_TIMEOUT_MS = 15000;
StorageDAL.RETRY_DELAYS_MS = [2000, 5000]; // 3 lượt tổng cộng

// Export for use in other files
if (typeof window !== "undefined") {
  window.StorageDAL = StorageDAL;
}
