// Email masuk (Email Routing -> Worker) dan balasan keluar (Mailtrap).
import PostalMime from "postal-mime";
import { APPS } from "./apps.js";
import { ticketId } from "./validate.js";

const TICKET_RE = /FS-\d{6}-[2-9A-HJKMNP-Z]{5}/i;
const MAX_BODY = 20000;

/** Aplikasi dari alamat tujuan: support-zenoir@ -> zenoir, lainnya -> other. */
export function appForAddress(to) {
  const addr = String(to || "").toLowerCase();
  for (const [key, a] of Object.entries(APPS)) if (a.email === addr) return key;
  return "other";
}

/** Nomor tiket di subjek, mis. "Re: Login gagal (FS-261229-TT8K8)". */
export function findTicketId(subject) {
  const m = String(subject || "").match(TICKET_RE);
  return m ? m[0].toUpperCase() : null;
}

/** HTML -> teks polos sederhana, hanya bila email tidak punya bagian teks. */
export function htmlToText(html) {
  return String(html || "")
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const now = () => new Date().toISOString().slice(0, 19) + "Z";
const oneLine = (s, max) => String(s || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);

/**
 * Handler email: simpan ke D1 lalu tetap teruskan ke kotak masuk (FORWARD_TO, bawaan NOTIFY_TO).
 * Gagal simpan tidak boleh menghilangkan email, jadi penerusan selalu dijalankan.
 */
export async function handleEmail(message, env) {
  let id = null;
  try {
    id = await storeInbound(message, env);
  } catch (e) {
    console.error("inbound store failed", e?.message || e);
  }
  const forwardTo = env.FORWARD_TO || env.NOTIFY_TO;
  if (!forwardTo) {
    if (!id) message.setReject("Mailbox unavailable");
    return;
  }
  await message.forward(forwardTo, id ? new Headers({ "X-FATE-Ticket": id }) : undefined);
}

/** Simpan email masuk sebagai tiket baru atau pesan di tiket yang sudah ada. Mengembalikan id tiket. */
export async function storeInbound(message, env) {
  const mail = await PostalMime.parse(message.raw);
  const fromAddr = (mail.from?.address || message.from || "").toLowerCase().slice(0, 254);
  const fromName = oneLine(mail.from?.name, 100) || null;
  const subject = oneLine(mail.subject, 200) || "(tanpa subjek)";
  let body = (mail.text && mail.text.trim()) || htmlToText(mail.html) || "(isi kosong)";
  if (body.length > MAX_BODY) body = body.slice(0, MAX_BODY) + "\n[...dipotong]";
  const messageId = oneLine(mail.messageId, 300) || null;
  const inReplyTo = oneLine(mail.inReplyTo, 300) || null;
  const attachments = (mail.attachments || []).map((a) => ({
    filename: oneLine(a.filename, 150) || "(tanpa nama)",
    mimeType: a.mimeType,
    size: a.content?.byteLength ?? a.content?.length ?? 0,
  }));
  const att = attachments.length ? JSON.stringify(attachments) : null;
  const ts = now();

  // email yang sama dikirim ulang (retry server pengirim): jangan dobel
  if (messageId) {
    const dup = await env.DB.prepare(
      "SELECT ticket_id AS id FROM ticket_messages WHERE direction = 'in' AND message_id = ?1" +
        " UNION ALL SELECT id FROM tickets WHERE source_message_id = ?1 LIMIT 1",
    ).bind(messageId).first();
    if (dup) return dup.id;
  }

  const existing = findTicketId(subject);
  if (existing) {
    const t = await env.DB.prepare("SELECT id, status FROM tickets WHERE id = ?1").bind(existing).first();
    if (t) {
      const auto = isAutoReply(message);
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO ticket_messages (ticket_id, created_at, direction, status, from_addr, to_addr, subject, body, message_id, in_reply_to, attachments)" +
            " VALUES (?1, ?2, 'in', 'received', ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        ).bind(t.id, ts, fromAddr, message.to, subject, body, messageId, inReplyTo, att),
        // balasan pengguna membuka lagi tiket; balasan otomatis (cuti, dsb.) tidak
        env.DB.prepare(
          "UPDATE tickets SET updated_at = ?2, status = CASE WHEN ?3 = 0 AND status IN ('dibalas', 'selesai') THEN 'baru' ELSE status END WHERE id = ?1",
        ).bind(t.id, ts, auto ? 1 : 0),
      ]);
      return t.id;
    }
  }

  const id = ticketId();
  const note = attachments.length ? `\n\n[Lampiran: ${attachments.map((a) => a.filename).join(", ")}]` : "";
  await env.DB.prepare(
    "INSERT INTO tickets (id, created_at, updated_at, app, name, email, subject, message, lang, source, source_message_id, notified, status)" +
      " VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, 'id', 'email', ?8, 1, ?9)",
  ).bind(id, ts, appForAddress(message.to), fromName, fromAddr, subject, (body + note).slice(0, MAX_BODY + 100), messageId,
    isAutoReply(message) ? "spam" : "baru").run();
  return id;
}

function isAutoReply(message) {
  const h = message.headers;
  const auto = (h?.get("auto-submitted") || "no").toLowerCase();
  const prec = (h?.get("precedence") || "").toLowerCase();
  return auto !== "no" || ["bulk", "junk", "auto_reply"].includes(prec) || /^(mailer-daemon|postmaster)@/i.test(message.from || "");
}

/** Subjek balasan: "Re: <subjek asli> (FS-...)" tanpa Re: bertumpuk. */
export function replySubject(ticket) {
  const base = String(ticket.subject || "").replace(/^\s*((re|fwd?|aw)\s*:\s*)+/i, "");
  return findTicketId(base) ? `Re: ${base}` : `Re: ${base} (${ticket.id})`;
}

/**
 * Kirim draf lewat Mailtrap dari alamat dukungan aplikasi tiket. Reply-To = alamat yang sama,
 * jadi balasan pengguna masuk lagi lewat Email Routing dan tercatat di utas (nomor tiket di subjek).
 */
export async function sendReply(env, ticket, draft, lastInbound, fetchFn = fetch) {
  if (!env.MAILTRAP_API_KEY) throw new Error("MAILTRAP_API_KEY belum diatur");
  const app = APPS[ticket.app] || APPS.other;
  const en = ticket.lang === "en";
  const footer = en
    ? `\n\n--\nTicket ${ticket.id}. Reply to this email to continue the conversation.\nFATE Studio Support · https://fatestudio.id/support/`
    : `\n\n--\nTiket ${ticket.id}. Balas email ini untuk melanjutkan percakapan.\nDukungan FATE Studio · https://fatestudio.id/support/`;
  const headers = {};
  if (lastInbound?.message_id) {
    const mid = lastInbound.message_id.startsWith("<") ? lastInbound.message_id : `<${lastInbound.message_id}>`;
    headers["In-Reply-To"] = mid;
    headers["References"] = mid;
  }
  const payload = {
    from: { email: app.email, name: ticket.app === "zenoir" ? "Zenoir Guard Support" : "FATE Studio Support" },
    to: [ticket.name ? { email: ticket.email, name: ticket.name } : { email: ticket.email }],
    reply_to: { email: app.email },
    subject: replySubject(ticket),
    text: draft.body.trim() + footer,
    category: "support-reply",
    headers,
  };
  const r = await fetchFn("https://send.api.mailtrap.io/api/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.MAILTRAP_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(`Mailtrap ${r.status}: ${(d.errors || []).join("; ") || "gagal"}`);
  return { messageId: d.message_ids?.[0] || null, from: app.email, to: ticket.email, subject: payload.subject, inReplyTo: headers["In-Reply-To"] || null };
}
