// Web monitor tiket di support.fatestudio.id/admin.
// Dilindungi Cloudflare Access (aplikasi path /admin); Worker tetap memeriksa JWT Access dan
// email di ADMIN_EMAILS, sehingga salah konfigurasi Access tidak membuka data tiket.
import { jwtVerify, createRemoteJWKSet } from "jose";
import { APPS } from "./apps.js";
import { sendReply, buildThread, nextSubject } from "./mail.js";
import { PAGE_HTML, PAGE_CSS, PAGE_JS } from "./admin-page.js";
import { connectLive } from "./live.js";

const STATUSES = ["baru", "dibalas", "selesai", "spam"];
const MAX_DRAFT = 10000;
let jwksCache = null;

const now = () => new Date().toISOString().slice(0, 19) + "Z";

export async function handleAdmin(request, env, deps = {}) {
  const url = new URL(request.url);
  const admin = await adminEmail(request, env, deps);
  if (!admin) return text("Akses ditolak.", 403);

  const path = url.pathname.replace(/\/+$/, "") || "/admin";
  if (request.method === "GET" && path === "/admin") return page(PAGE_HTML, "text/html");
  if (request.method === "GET" && path === "/admin/app.css") return page(PAGE_CSS, "text/css");
  if (request.method === "GET" && path === "/admin/app.js") return page(PAGE_JS, "text/javascript");

  if (path === "/admin/api/live") {
    // WebSocket kabar langsung: hanya dari halaman ini sendiri (cegah cross-site WebSocket hijacking)
    if (request.method !== "GET" || (request.headers.get("upgrade") || "").toLowerCase() !== "websocket") return text("Perlu WebSocket.", 426);
    if (request.headers.get("origin") !== url.origin) return text("Akses ditolak.", 403);
    return connectLive(request, env);
  }
  if (!path.startsWith("/admin/api/")) return text("Tidak ditemukan.", 404);
  if (request.method !== "GET") {
    // cegah CSRF: hanya fetch JSON dari halaman ini sendiri
    const origin = request.headers.get("origin");
    if ((origin && origin !== url.origin) || !(request.headers.get("content-type") || "").includes("application/json"))
      return json({ error: "forbidden" }, 403);
  }

  const seg = path.slice("/admin/api/".length).split("/");
  try {
    if (seg[0] === "me" && request.method === "GET") return json({ email: admin, apps: APPS, statuses: STATUSES });
    if (seg[0] === "tickets" && seg.length === 1 && request.method === "GET") return json(await listTickets(env, url.searchParams));
    if (seg[0] === "tickets" && seg.length === 2 && request.method === "GET") return await getTicket(env, seg[1]);
    if (seg[0] === "tickets" && seg[2] === "status" && request.method === "POST") return await setStatus(env, seg[1], await body(request));
    if (seg[0] === "tickets" && seg[2] === "drafts" && request.method === "POST") return await saveDraft(env, seg[1], null, await body(request), admin);
    if (seg[0] === "messages" && seg.length === 2 && request.method === "PUT") return await saveDraft(env, null, seg[1], await body(request), admin);
    if (seg[0] === "messages" && seg.length === 2 && request.method === "DELETE") return await deleteDraft(env, seg[1]);
    if (seg[0] === "messages" && seg[2] === "send" && request.method === "POST") return await sendDraft(env, seg[1], admin, deps);
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: e.message }, 400);
    throw e;
  }
  return json({ error: "not_found" }, 404);
}

class BadRequest extends Error {}
async function body(request) {
  try {
    const b = await request.json();
    if (b && typeof b === "object") return b;
  } catch {}
  throw new BadRequest("bad_json");
}

async function adminEmail(request, env, deps) {
  const token = request.headers.get("cf-access-jwt-assertion");
  const allowed = String(env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !allowed.length) return null;
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
  const keys = deps.accessJwks || (jwksCache ||= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)));
  try {
    const { payload } = await jwtVerify(token, keys, { issuer, audience: env.ACCESS_AUD, algorithms: ["RS256"] });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    return allowed.includes(email) ? email : null;
  } catch {
    return null;
  }
}

async function listTickets(env, q) {
  const status = q.get("status") || "";
  const app = q.get("app") || "";
  const search = (q.get("q") || "").trim().slice(0, 100);
  const where = [], args = [];
  if (STATUSES.includes(status)) where.push(`t.status = ?${args.push(status)}`);
  if (Object.hasOwn(APPS, app)) where.push(`t.app = ?${args.push(app)}`);
  if (search.length >= 2) {
    const n = args.push(`%${search.replace(/[%_\\]/g, (c) => "\\" + c)}%`);
    where.push(`(t.id LIKE ?${n} ESCAPE '\\' OR t.email LIKE ?${n} ESCAPE '\\' OR t.subject LIKE ?${n} ESCAPE '\\')`);
  }
  const sql =
    "SELECT t.id, t.created_at, coalesce(t.updated_at, t.created_at) AS updated_at, t.app, t.name, t.email, t.subject, t.status, t.source," +
    " (SELECT count(*) FROM ticket_messages m WHERE m.ticket_id = t.id AND m.status != 'draft') AS replies," +
    " (SELECT count(*) FROM ticket_messages m WHERE m.ticket_id = t.id AND m.status = 'draft') AS drafts" +
    ` FROM tickets t ${where.length ? "WHERE " + where.join(" AND ") : ""}` +
    " ORDER BY coalesce(t.updated_at, t.created_at) DESC LIMIT 100";
  const [list, counts] = await Promise.all([
    env.DB.prepare(sql).bind(...args).all(),
    env.DB.prepare("SELECT status, count(*) AS n FROM tickets GROUP BY status").all(),
  ]);
  return { tickets: list.results, counts: Object.fromEntries(counts.results.map((r) => [r.status, r.n])) };
}

async function getTicket(env, id) {
  const t = await env.DB.prepare(
    "SELECT id, created_at, updated_at, app, name, email, subject, message, app_version, device, lang, status, source, source_message_id, notified, notify_error FROM tickets WHERE id = ?1",
  ).bind(id).first();
  if (!t) return json({ error: "not_found" }, 404);
  const m = await env.DB.prepare(
    "SELECT id, created_at, direction, status, from_addr, to_addr, subject, body, attachments, author, error, sent_at, message_id FROM ticket_messages WHERE ticket_id = ?1 ORDER BY status = 'draft' OR status = 'failed' OR status = 'sending', coalesce(sent_at, created_at), id",
  ).bind(id).all();
  const thread = buildThread(t, m.results);
  return json({ ticket: t, messages: m.results, next_subject: nextSubject(t, thread) });
}

async function setStatus(env, id, b) {
  if (!STATUSES.includes(b.status)) throw new BadRequest("status");
  const r = await env.DB.prepare("UPDATE tickets SET status = ?2, updated_at = ?3 WHERE id = ?1").bind(id, b.status, now()).run();
  return r.meta?.changes ? json({ ok: true }) : json({ error: "not_found" }, 404);
}

function draftBody(b) {
  const text = typeof b.body === "string" ? b.body.replace(/\r\n/g, "\n").trim() : "";
  if (text.length < 2) throw new BadRequest("body_required");
  if (text.length > MAX_DRAFT) throw new BadRequest("body_too_long");
  return text;
}

/** Buat draf baru (ticketId) atau ubah draf yang ada (messageId). Draf terkirim tidak bisa diubah. */
async function saveDraft(env, ticketId, messageId, b, admin) {
  const text = draftBody(b);
  if (messageId) {
    const r = await env.DB.prepare("UPDATE ticket_messages SET body = ?2, author = ?3, status = 'draft', error = NULL WHERE id = ?1 AND status IN ('draft', 'failed')")
      .bind(Number(messageId), text, admin).run();
    return r.meta?.changes ? json({ ok: true, id: Number(messageId) }) : json({ error: "not_draft" }, 409);
  }
  const t = await env.DB.prepare("SELECT id FROM tickets WHERE id = ?1").bind(ticketId).first();
  if (!t) return json({ error: "not_found" }, 404);
  const r = await env.DB.prepare(
    "INSERT INTO ticket_messages (ticket_id, direction, status, body, author) VALUES (?1, 'out', 'draft', ?2, ?3) RETURNING id",
  ).bind(ticketId, text, admin).first();
  return json({ ok: true, id: r.id }, 201);
}

async function deleteDraft(env, messageId) {
  const r = await env.DB.prepare("DELETE FROM ticket_messages WHERE id = ?1 AND status IN ('draft', 'failed')").bind(Number(messageId)).run();
  return r.meta?.changes ? json({ ok: true }) : json({ error: "not_draft" }, 409);
}

async function sendDraft(env, messageId, admin, deps) {
  const id = Number(messageId);
  // kunci draf dulu (draft -> sending) supaya dua ketukan Kirim tidak mengirim dua kali
  const lock = await env.DB.prepare("UPDATE ticket_messages SET status = 'sending' WHERE id = ?1 AND status IN ('draft', 'failed') RETURNING ticket_id, body")
    .bind(id).first();
  if (!lock) return json({ error: "not_draft" }, 409);
  const ticket = await env.DB.prepare("SELECT id, app, name, email, subject, lang FROM tickets WHERE id = ?1").bind(lock.ticket_id).first();
  const full = await env.DB.prepare(
    "SELECT id, app, name, email, subject, message, lang, created_at, source_message_id FROM tickets WHERE id = ?1",
  ).bind(ticket.id).first();
  const msgs = await env.DB.prepare(
    "SELECT direction, status, subject, body, from_addr, created_at, sent_at, message_id FROM ticket_messages WHERE ticket_id = ?1 AND status IN ('received', 'sent') ORDER BY coalesce(sent_at, created_at), id",
  ).bind(ticket.id).all();
  try {
    const s = await sendReply(env, ticket, { body: lock.body }, buildThread(full, msgs.results), deps.fetch);
    const ts = now();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE ticket_messages SET status = 'sent', sent_at = ?2, created_at = ?2, from_addr = ?3, to_addr = ?4, subject = ?5, message_id = ?6, in_reply_to = ?7, author = ?8, provider_id = ?9, error = NULL WHERE id = ?1",
      ).bind(id, ts, s.from, s.to, s.subject, s.messageId, s.inReplyTo, admin, s.providerId),
      env.DB.prepare("UPDATE tickets SET status = CASE WHEN status = 'baru' THEN 'dibalas' ELSE status END, updated_at = ?2 WHERE id = ?1").bind(ticket.id, ts),
    ]);
    return json({ ok: true });
  } catch (e) {
    const msg = String(e?.message || e).slice(0, 500);
    console.error("reply failed", ticket.id, msg);
    await env.DB.prepare("UPDATE ticket_messages SET status = 'failed', error = ?2 WHERE id = ?1").bind(id, msg).run();
    return json({ error: "send_failed", detail: msg }, 502);
  }
}

const SEC = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' wss://support.fatestudio.id; img-src 'self' data:; font-src https://fatestudio.id; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};
function page(s, type) {
  return new Response(s, { headers: { "content-type": `${type}; charset=utf-8`, ...SEC } });
}
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...SEC } });
}
function text(s, status) {
  return new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8", ...SEC } });
}
