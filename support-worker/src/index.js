// Worker dukungan FATE Studio (support.fatestudio.id). Terpisah dari backend aplikasi mana pun.
//   POST /api/tickets   simpan tiket ke D1, kirim notifikasi ke kotak masuk dukungan (Reply-To = pengirim)
//   GET  /health        cek hidup
//   /admin/*            web monitor tiket (Cloudflare Access + ADMIN_EMAILS), lihat src/admin.js
//   lainnya             301 ke halaman dukungan fatestudio.id/support/
//   email()             email ke support@/support-zenoir@: dicatat di utas tiket lalu diteruskan, lihat src/mail.js
//   SupportLive         Durable Object kabar langsung ke tab /admin (WebSocket), lihat src/live.js
import { APPS } from "./apps.js";
import { validateTicket, ticketId } from "./validate.js";
import { handleEmail } from "./mail.js";
import { handleAdmin } from "./admin.js";
import { publish } from "./live.js";

export { SupportLive } from "./live.js";

const PAGE = "https://fatestudio.id/support/";
const LIMIT_PER_IP_HOUR = 5;
const LIMIT_PER_EMAIL_HOUR = 3;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/tickets") {
      if (request.method === "OPTIONS") return cors(request, env, new Response(null, { status: 204 }));
      if (request.method === "POST") return cors(request, env, await createTicket(request, env));
      return cors(request, env, json({ ok: false, error: "method_not_allowed" }, 405));
    }
    if (url.pathname === "/health") return json({ ok: true });
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return handleAdmin(request, env);
    return Response.redirect(PAGE, 301);
  },
  async email(message, env) {
    await handleEmail(message, env);
  },
};

async function createTicket(request, env) {
  const isForm = (request.headers.get("content-type") || "").includes("application/x-www-form-urlencoded");
  let input;
  try {
    input = isForm ? Object.fromEntries(await request.formData()) : await request.json();
  } catch {
    return reply(isForm, { ok: false, error: "bad_request" }, 400);
  }

  const v = validateTicket(input);
  // bot pengisi honeypot: pura-pura berhasil, tidak disimpan
  if (v.spam) return reply(isForm, { ok: true, id: ticketId() }, 200, input.app);
  if (!v.ok) return reply(isForm, { ok: false, error: "invalid", fields: v.errors }, 422, input.app);
  const t = v.data;

  const ip = request.headers.get("cf-connecting-ip") || "";
  if (env.TURNSTILE_SECRET) {
    const passed = await turnstileOk(env.TURNSTILE_SECRET, input["cf-turnstile-response"], ip);
    if (!passed) return reply(isForm, { ok: false, error: "captcha" }, 403, t.app);
  }

  const ipHash = ip ? await sha256(ip + (env.IP_SALT || "")) : null;
  const since = new Date(Date.now() - 3600e3).toISOString().slice(0, 19) + "Z";
  const recent = await env.DB.prepare(
    "SELECT (SELECT count(*) FROM tickets WHERE ip_hash = ?1 AND created_at > ?3) AS by_ip," +
      " (SELECT count(*) FROM tickets WHERE email = ?2 AND created_at > ?3) AS by_email",
  ).bind(ipHash, t.email, since).first();
  if ((ipHash && recent.by_ip >= LIMIT_PER_IP_HOUR) || recent.by_email >= LIMIT_PER_EMAIL_HOUR)
    return reply(isForm, { ok: false, error: "rate_limited" }, 429, t.app);

  const id = ticketId();
  await env.DB.prepare(
    "INSERT INTO tickets (id, app, name, email, subject, message, app_version, device, lang, ip_hash, user_agent, updated_at)" +
      " VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
  ).bind(id, t.app, t.name || null, t.email, t.subject, t.message, t.app_version || null, t.device || null, t.lang,
    ipHash, (request.headers.get("user-agent") || "").slice(0, 300)).run();

  // notifikasi: kegagalan dicatat di baris tiket, tiket tetap tersimpan
  let notified = 0, notifyError = null;
  try {
    await notify(env, id, t);
    notified = 1;
  } catch (e) {
    notifyError = `${e?.code || e?.name || "Error"}: ${e?.message || e}`.slice(0, 500);
    console.error("notify failed", id, notifyError);
  }
  await env.DB.prepare("UPDATE tickets SET notified = ?2, notify_error = ?3 WHERE id = ?1").bind(id, notified, notifyError).run();
  await publish(env, { type: "ticket", id, kind: "new", source: "form", from: t.name || t.email, subject: t.subject, auto: false });

  return reply(isForm, { ok: true, id }, 201, t.app);
}

async function notify(env, id, t) {
  if (!env.EMAIL || !env.NOTIFY_TO) throw new Error("email binding or NOTIFY_TO not configured");
  const app = APPS[t.app];
  const lines = [
    `Tiket: ${id}`,
    `Aplikasi: ${app.label} (alamat dukungan: ${app.email})`,
    `Dari: ${t.name ? `${t.name} <${t.email}>` : t.email}`,
    `Versi aplikasi: ${t.app_version || "-"}`,
    `Perangkat dan OS: ${t.device || "-"}`,
    `Bahasa halaman: ${t.lang}`,
    "",
    `Subjek: ${t.subject}`,
    "",
    t.message,
    "",
    "--",
    "Balas email ini untuk menjawab pengirim langsung (Reply-To sudah diatur).",
  ];
  await env.EMAIL.send({
    to: env.NOTIFY_TO,
    from: { email: env.FROM_EMAIL || "support-form@fatestudio.id", name: "Form Dukungan FATE Studio" },
    replyTo: t.name ? { email: t.email, name: t.name } : t.email,
    subject: `[${app.label}] ${t.subject} (${id})`,
    text: lines.join("\n"),
    headers: { "X-FATE-App": t.app, "X-FATE-Ticket": id },
  });
}

async function turnstileOk(secret, token, ip) {
  if (typeof token !== "string" || !token) return false;
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const d = await r.json().catch(() => ({}));
  return d.success === true;
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

// tanpa JavaScript (form biasa): kembali ke halaman dukungan dengan status di query
function reply(isForm, obj, status, app) {
  if (!isForm) return json(obj, status);
  const u = new URL(PAGE);
  if (Object.hasOwn(APPS, app || "")) u.searchParams.set("app", app);
  if (obj.ok) u.searchParams.set("sent", obj.id);
  else u.searchParams.set("error", obj.error);
  return Response.redirect(u.toString(), 303);
}

function cors(request, env, res) {
  const origin = request.headers.get("origin");
  const allowed = (env.ALLOWED_ORIGINS || "https://fatestudio.id").split(",").map((s) => s.trim());
  const h = new Headers(res.headers);
  if (origin && allowed.includes(origin)) {
    h.set("access-control-allow-origin", origin);
    h.set("access-control-allow-methods", "POST, OPTIONS");
    h.set("access-control-allow-headers", "content-type");
    h.set("access-control-max-age", "86400");
    h.append("vary", "origin");
  }
  return new Response(res.body, { status: res.status, headers: h });
}
