// Đặt lại ngày cưới của dữ liệu mẫu (assets/data-template/*/data.json + ngày mặc định của
// public/themes/preview-data.js) vào MỘT tuần: npm run demo-dates -- <yyyy-mm-dd> [--dry].
// Ngày lễ mỗi mẫu rơi vào đúng thứ cũ trong 7 ngày tính từ <ngày> (lễ thứ Bảy → thứ Bảy trong tuần đó),
// tiệc giữ khoảng cách với lễ; ngày âm tính lại theo kiểu viết của mẫu, ngày dd/mm/yyyy viết trong
// lời (hạn phản hồi…) dời theo. Sửa thẳng chuỗi trong file để giữ định dạng. Xong thì chụp lại ảnh mẫu.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const start = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
if (!start) {
  console.error("Cách dùng: npm run demo-dates -- <yyyy-mm-dd> [--dry]\n  vd: npm run demo-dates -- 2027-05-10");
  process.exit(1);
}

const lunar = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(ROOT, "invitation-setup/js/09-lunar.js"), "utf8"), lunar);
const DAY = 864e5;
const utc = (s) => Date.parse(`${s}T00:00:00Z`);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const startT = utc(start);
if (Number.isNaN(startT)) {
  console.error(`Ngày không hợp lệ: ${start}`);
  process.exit(1);
}

// Ngày âm của `s` viết theo kiểu chuỗi cũ: giữ phần chữ trước số ("Tức ngày ", "Ngày "), tháng 1 viết
// "Giêng" nếu mẫu viết vậy.
function lunarLike(old, s) {
  const [y, m, d] = s.split("-").map(Number);
  const L = lunar.convertSolar2Lunar(d, m, y, 7);
  const lead = (/^\D*/.exec(old) || [""])[0] || "Tức ngày ";
  const mon = L.month === 1 && /Giêng/.test(old) ? "Giêng" : L.month;
  return `${lead}${L.day} tháng ${mon}${L.leap ? " nhuận" : ""} năm ${lunar.getCanChi(L.year)}`;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Thay giá trị chuỗi của khoá `key` (xuất hiện đúng một lần) mà không serialize lại cả file.
const setStr = (txt, key, oldV, newV) =>
  txt.replace(new RegExp(`(["']?${key}["']?\\s*[:=]\\s*)(["'])${esc(oldV)}\\2`), `$1$2${newV}$2`);
// Ngày lễ mới: đúng thứ cũ, trong 7 ngày tính từ `start`.
const shiftFor = (ceremony) => {
  const t = utc(ceremony);
  const target = startT + ((new Date(t).getUTCDay() - new Date(startT).getUTCDay() + 7) % 7) * DAY;
  return target - t;
};
// Ngày dd/mm/yyyy · dd.mm.yyyy viết trong lời, dời `shift` (giữ dấu ngăn + số 0 đứng đầu).
const shiftText = (v, shift) =>
  v.replace(/\b(\d{1,2})([/.])(\d{1,2})\2(20\d{2})\b/g, (all, d, sep, m, y) => {
    if (+m > 12 || +d > 31) return all;
    const n = new Date(Date.UTC(+y, +m - 1, +d) + shift);
    const pad = (x, like) => String(x).padStart(like.length, "0");
    return `${pad(n.getUTCDate(), d)}${sep}${pad(n.getUTCMonth() + 1, m)}${sep}${n.getUTCFullYear()}`;
  });

let changed = 0;
const KEYS = ["ceremony", "groom_party", "bride_party"];

// ---- assets/data-template/<mẫu>/data.json ----
const dir = path.join(ROOT, "assets/data-template");
for (const name of fs.readdirSync(dir).sort()) {
  const f = path.join(dir, name, "data.json");
  if (!fs.existsSync(f)) continue;
  let txt = fs.readFileSync(f, "utf8");
  const c = JSON.parse(txt).content || {};
  if (!c.ceremony_date) {
    console.log(`${name.padEnd(24)} — không có ngày lễ, bỏ qua`);
    continue;
  }
  const shift = shiftFor(c.ceremony_date);
  const log = [];
  for (const k of KEYS) {
    const dk = `${k}_date`;
    const lk = `${k}_lunar`;
    if (!c[dk]) continue;
    const nd = iso(utc(c[dk]) + shift);
    txt = setStr(txt, dk, c[dk], nd);
    if (c[lk]) txt = setStr(txt, lk, c[lk], lunarLike(c[lk], nd));
    if (k === "ceremony") log.push(`lễ ${c[dk]} → ${nd} (${DOW[new Date(utc(nd)).getUTCDay()]}${c[lk] ? `, ${lunarLike(c[lk], nd)}` : ""})`);
    else if (c[dk] !== c.ceremony_date) log.push(`${k === "groom_party" ? "tiệc trai" : "tiệc gái"} ${nd}`);
  }
  for (const [k, v] of Object.entries(c)) {
    if (typeof v !== "string" || /_(date|lunar|url)$|^updated_at$/.test(k)) continue;
    const nv = shiftText(v, shift);
    if (nv === v) continue;
    txt = txt.replace(JSON.stringify(v).slice(1, -1), JSON.stringify(nv).slice(1, -1));
    log.push(`${k}: ${v.match(/\S*\d{4}\S*/)?.[0]} → ${nv.match(/\S*\d{4}\S*/)?.[0]}`);
  }
  JSON.parse(txt); // vẫn phải là JSON hợp lệ
  if (txt !== fs.readFileSync(f, "utf8")) {
    changed++;
    if (!dry) fs.writeFileSync(f, txt);
  }
  console.log(`${name.padEnd(24)} ${log.join(" · ")}`);
}

// ---- Ngày mặc định của public/themes/preview-data.js (mẫu chưa có data.json) ----
{
  const f = path.join(ROOT, "public/themes/preview-data.js");
  let txt = fs.readFileSync(f, "utf8");
  const read = (name) => new RegExp(`const ${name} = "([^"]*)"`).exec(txt)?.[1];
  const cer = read("ceremonyDateStr");
  if (cer) {
    const shift = shiftFor(cer);
    const set = (name, v) => (txt = txt.replace(new RegExp(`(const ${name} = )"[^"]*"`), `$1"${v}"`));
    const nCer = iso(utc(cer) + shift);
    const nGroom = iso(utc(read("groomPartyDateStr")) + shift);
    set("ceremonyDateStr", nCer);
    set("groomPartyDateStr", nGroom);
    set("bridePartyDateStr", iso(utc(read("bridePartyDateStr")) + shift));
    set("_cxDemoCerLunar", lunarLike(read("_cxDemoCerLunar"), nCer));
    set("_cxDemoPartyLunar", lunarLike(read("_cxDemoPartyLunar"), nGroom));
    if (txt !== fs.readFileSync(f, "utf8")) {
      changed++;
      if (!dry) fs.writeFileSync(f, txt);
    }
    console.log(`${"(preview-data.js)".padEnd(24)} lễ ${cer} → ${nCer}`);
  } else console.warn("preview-data.js: không thấy const ceremonyDateStr — bỏ qua");
}

console.log(
  dry
    ? `\nCHẠY THỬ — chưa ghi gì (${changed} file sẽ đổi). Bỏ --dry để ghi.`
    : `\nĐã ghi ${changed} file. Tiếp: đổi CX_VERSION, chụp lại ảnh mẫu (npm run capture:templates), commit.`,
);
