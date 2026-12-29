import { APPS } from "./apps.js";

const LIMITS = { name: 100, email: 254, subject: 150, message: 5000, app_version: 50, device: 120 };
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

const clean = (v, max) => {
  if (typeof v !== "string") return "";
  // buang karakter kontrol kecuali baris baru dan tab, rapikan spasi tepi
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
};
const oneLine = (v) => v.replace(/[\r\n\t]+/g, " ");

/**
 * Periksa isi form. Mengembalikan { ok: true, data } atau { ok: false, errors: {field: code}, spam? }.
 * Kode galat: required, invalid, too_short, too_long.
 */
export function validateTicket(input) {
  const errors = {};
  const raw = input && typeof input === "object" ? input : {};

  // honeypot: field "website" disembunyikan dari manusia; bot biasanya mengisinya
  if (typeof raw.website === "string" && raw.website.trim() !== "") return { ok: false, spam: true, errors: {} };

  const app = typeof raw.app === "string" ? raw.app : "";
  if (!Object.hasOwn(APPS, app)) errors.app = "invalid";

  const data = {
    app,
    name: oneLine(clean(raw.name, LIMITS.name)),
    email: oneLine(clean(raw.email, LIMITS.email)).toLowerCase(),
    subject: oneLine(clean(raw.subject, LIMITS.subject)),
    message: clean(raw.message, LIMITS.message + 1),
    app_version: oneLine(clean(raw.app_version, LIMITS.app_version)),
    device: oneLine(clean(raw.device, LIMITS.device)),
    lang: raw.lang === "en" ? "en" : "id",
  };

  if (!data.email) errors.email = "required";
  else if (!EMAIL_RE.test(data.email)) errors.email = "invalid";
  if (!data.subject) errors.subject = "required";
  else if (data.subject.length < 3) errors.subject = "too_short";
  if (!data.message) errors.message = "required";
  else if (data.message.length < 10) errors.message = "too_short";
  else if (data.message.length > LIMITS.message) errors.message = "too_long";

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

/** ID tiket mudah dibaca: FS-YYMMDD-XXXXX (tanpa huruf yang mirip angka). */
export function ticketId(now = new Date(), rand = crypto.getRandomValues(new Uint8Array(5))) {
  const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const d = now.toISOString().slice(2, 10).replaceAll("-", "");
  return `FS-${d}-${Array.from(rand, (b) => A[b % A.length]).join("")}`;
}
