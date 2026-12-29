// Email masuk (Email Routing -> Worker) dan balasan keluar (Amazon SES, cadangan Mailtrap).
import PostalMime from "postal-mime";
import { AwsClient } from "aws4fetch";
import { APPS } from "./apps.js";
import { ticketId } from "./validate.js";
import { publish } from "./live.js";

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

  const existing = findTicketId(subject) || (await ticketByHeaders(env, mail));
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
      await publish(env, { type: "ticket", id: t.id, kind: "reply", source: "email", from: fromName || fromAddr, subject, auto });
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
  await publish(env, { type: "ticket", id, kind: "new", source: "email", from: fromName || fromAddr, subject, auto: isAutoReply(message) });
  return id;
}

/** Nomor tiket dari In-Reply-To/References (pengguna mengganti subjek tapi membalas email kita). */
async function ticketByHeaders(env, mail) {
  const ids = [...new Set(`${mail.inReplyTo || ""} ${mail.references || ""}`.match(/<[^<>\s]+>/g) || [])].slice(-20);
  if (!ids.length) return null;
  // SES bisa mengganti Message-ID dengan <MessageId@region.amazonses.com>; cocokkan juga ke provider_id "ses:<MessageId>"
  const prov = ids.map((x) => /^<([^<>@\s]+)@[a-z0-9-]+\.amazonses\.com>$/i.exec(x)).filter(Boolean).map((m) => "ses:" + m[1]);
  const all = [...ids, ...prov];
  const ph = ids.map((_, i) => `?${i + 1}`).join(", ");
  const pp = all.map((_, i) => `?${i + 1}`).slice(ids.length).join(", ");
  const r = await env.DB.prepare(
    `SELECT ticket_id AS id FROM ticket_messages WHERE message_id IN (${ph})` +
      (pp ? ` OR provider_id IN (${pp})` : "") +
      ` UNION ALL SELECT id FROM tickets WHERE source_message_id IN (${ph}) LIMIT 1`,
  ).bind(...all).first();
  return r?.id || null;
}

function isAutoReply(message) {
  const h = message.headers;
  const auto = (h?.get("auto-submitted") || "no").toLowerCase();
  const prec = (h?.get("precedence") || "").toLowerCase();
  return auto !== "no" || ["bulk", "junk", "auto_reply"].includes(prec) || /^(mailer-daemon|postmaster)@/i.test(message.from || "");
}

export const FIRST_SUBJECT = {
  id: (id) => `Jawaban pertanyaan dengan nomor tiket ${id}`,
  en: (id) => `Answer to your question, ticket number ${id}`,
};
const MAX_SUBJECT = 240;

/**
 * Subjek balasan berikutnya, gaya utas email:
 *   balasan pertama  -> "Jawaban pertanyaan dengan nomor tiket FS-..."
 *   selanjutnya      -> "Re: " + subjek pesan terakhir di utas (Re: bertumpuk seperti di kotak masuk)
 * thread = pesan non-draf berurutan lama -> baru ({direction, status, subject}).
 */
export function nextSubject(ticket, thread = []) {
  const sent = thread.filter((m) => m.direction === "out" && m.status === "sent" && m.subject);
  if (!sent.length) return (ticket.lang === "en" ? FIRST_SUBJECT.en : FIRST_SUBJECT.id)(ticket.id);
  const last = [...thread].reverse().find((m) => (m.direction === "in" || m.status === "sent") && m.subject);
  // pengguna mengganti subjek (nomor tiket hilang) atau subjek terlalu panjang: kembali ke subjek balasan pertama
  let base = last && findTicketId(last.subject) === ticket.id ? last.subject : sent[0].subject;
  if (base.length + 4 > MAX_SUBJECT) base = sent[0].subject;
  return `Re: ${base}`;
}

const angle = (id) => (id ? (String(id).startsWith("<") ? String(id) : `<${id}>`) : null);

/** Kutipan pesan sebelumnya di bawah balasan, seperti tombol Balas di klien email. */
export function quoteBlock(msg, lang) {
  if (!msg?.body) return "";
  const d = new Date(msg.at || Date.now());
  const when = d.toLocaleString(lang === "en" ? "en-GB" : "id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
  const head = lang === "en" ? `On ${when}, ${msg.from} wrote:` : `Pada ${when}, ${msg.from} menulis:`;
  let body = String(msg.body).replace(/\r\n/g, "\n").trim();
  if (body.length > 8000) body = body.slice(0, 8000) + "\n[...]";
  return `\n\n${head}\n` + body.split("\n").map((l) => (l.startsWith(">") ? ">" + l : "> " + l)).join("\n");
}

/**
 * Bentuk utas untuk sendReply dari tiket + pesan D1 (non-draf, urut lama -> baru):
 * pesan pertama tiket (form/email) jadi entri awal.
 */
export function buildThread(ticket, messages) {
  const first = { direction: "in", status: "received", subject: ticket.subject, body: ticket.message, from: ticket.email,
    at: ticket.created_at, message_id: ticket.source_message_id || null };
  return [first, ...messages.filter((m) => m.status === "received" || m.status === "sent").map((m) => ({
    direction: m.direction, status: m.status, subject: m.subject, body: m.body,
    from: m.direction === "in" ? m.from_addr : m.from_addr || "", at: m.sent_at || m.created_at, message_id: m.message_id,
  }))];
}

const SES_TIMEOUT_MS = 8000;
const MAILTRAP_TIMEOUT_MS = 10000;
const sesReady = (env) => Boolean(env.SES_ACCESS_KEY_ID && env.SES_SECRET_ACCESS_KEY && env.SES_REGION);

/** Amazon SES API v2 (SigV4), konten Simple + header utas. Melempar galat bila gagal. */
async function sendViaSes(env, msg, fetchFn) {
  const aws = new AwsClient({ accessKeyId: env.SES_ACCESS_KEY_ID, secretAccessKey: env.SES_SECRET_ACCESS_KEY, region: env.SES_REGION, service: "ses" });
  const part = (Data) => ({ Data, Charset: "UTF-8" });
  const body = JSON.stringify({
    FromEmailAddress: `${msg.fromName} <${msg.from}>`,
    Destination: { ToAddresses: [msg.to] },
    ReplyToAddresses: [msg.from],
    Content: { Simple: {
      Subject: part(msg.subject), Body: { Text: part(msg.text) },
      // SES menolak Message-ID buatan sendiri (SES selalu memasang <MessageId@region.amazonses.com>)
      Headers: Object.entries(msg.headers).filter(([n]) => n !== "Message-ID").map(([Name, Value]) => ({ Name, Value })),
    } },
    EmailTags: [{ Name: "kind", Value: "support-reply" }],
    ...(env.SES_CONFIG_SET ? { ConfigurationSetName: env.SES_CONFIG_SET } : {}),
    ...(env.SES_TENANT ? { TenantName: env.SES_TENANT } : {}),
  });
  const url = `https://email.${env.SES_REGION}.amazonaws.com/v2/email/outbound-emails`;
  const signed = await aws.sign(url, { method: "POST", headers: { "content-type": "application/json" }, body });
  const r = await fetchFn(url, { method: "POST", headers: Object.fromEntries(signed.headers), body, signal: AbortSignal.timeout(SES_TIMEOUT_MS) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.MessageId) throw new Error(`SES ${r.status}: ${d.message || d.Message || "gagal"}`);
  return "ses:" + d.MessageId;
}

/** Mailtrap Email API (cadangan). Melempar galat bila gagal. */
async function sendViaMailtrap(env, msg, fetchFn) {
  const r = await fetchFn("https://send.api.mailtrap.io/api/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.MAILTRAP_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: { email: msg.from, name: msg.fromName },
      to: [msg.toName ? { email: msg.to, name: msg.toName } : { email: msg.to }],
      reply_to: { email: msg.from },
      subject: msg.subject, text: msg.text, category: "support-reply", headers: msg.headers,
    }),
    signal: AbortSignal.timeout(MAILTRAP_TIMEOUT_MS),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(`Mailtrap ${r.status}: ${(d.errors || []).join("; ") || "gagal"}`);
  return d.message_ids?.[0] ? "mailtrap:" + d.message_ids[0] : null;
}

const errText = (e) => (e?.name === "TimeoutError" ? "batas waktu habis" : String(e?.message || e)).slice(0, 240);

/**
 * Kirim draf dari alamat dukungan aplikasi tiket: Amazon SES dulu, Mailtrap bila SES gagal (atau
 * kunci SES belum dipasang). Reply-To = alamat yang sama, jadi balasan pengguna masuk lagi lewat
 * Email Routing dan tercatat di utas (nomor tiket di subjek dan Message-ID di In-Reply-To/References).
 */
export async function sendReply(env, ticket, draft, thread, fetchFn = fetch) {
  const useSes = sesReady(env);
  if (!useSes && !env.MAILTRAP_API_KEY) throw new Error("Belum ada layanan pengiriman: kunci SES dan MAILTRAP_API_KEY kosong");
  const app = APPS[ticket.app] || APPS.other;
  const en = ticket.lang === "en";
  const footer = en
    ? `\n\n--\nTicket ${ticket.id}. Reply to this email to continue the conversation.\nFATE Studio Support · https://fatestudio.id/support/`
    : `\n\n--\nTiket ${ticket.id}. Balas email ini untuk melanjutkan percakapan.\nDukungan FATE Studio · https://fatestudio.id/support/`;
  const last = thread[thread.length - 1];
  const messageId = `<${ticket.id.toLowerCase()}.${crypto.randomUUID()}@fatestudio.id>`;
  const refs = [...new Set(thread.map((m) => angle(m.message_id)).filter((x) => x && /^<[^<>\s]+@[^<>\s]+>$/.test(x)))].slice(-20);
  // batas SES: nilai header maksimal 995 karakter; buang referensi tertua bila perlu
  while (refs.join(" ").length > 900) refs.shift();
  const headers = { "Message-ID": messageId, "X-FATE-Ticket": ticket.id };
  const inReplyTo = last ? angle(last.message_id) : null;
  if (inReplyTo && inReplyTo.length < 900 && refs.includes(inReplyTo)) headers["In-Reply-To"] = inReplyTo;
  if (refs.length) headers["References"] = refs.join(" ");
  const subject = nextSubject(ticket, thread);
  const msg = {
    from: app.email, fromName: ticket.app === "zenoir" ? "Zenoir Guard Support" : "FATE Studio Support",
    to: ticket.email, toName: ticket.name || null, subject, headers,
    text: draft.body.trim() + footer + quoteBlock(last, ticket.lang),
  };
  const errors = [];
  let providerId = null, provider = null;
  if (useSes) {
    try { providerId = await sendViaSes(env, msg, fetchFn); provider = "ses"; }
    catch (e) { errors.push(errText(e)); console.error("balasan SES gagal", ticket.id, errors[0]); }
  }
  if (!provider && env.MAILTRAP_API_KEY) {
    try { providerId = await sendViaMailtrap(env, msg, fetchFn); provider = "mailtrap"; }
    catch (e) { errors.push(errText(e)); }
  }
  if (!provider) throw new Error(errors.join("; lalu ") || "gagal");
  // Message-ID yang benar-benar diterima pengguna: buatan SES bila lewat SES, buatan kita bila lewat Mailtrap
  const sentId = provider === "ses" ? `<${providerId.slice(4)}@${env.SES_REGION}.amazonses.com>` : messageId;
  return { messageId: sentId, providerId, provider, from: app.email, to: ticket.email, subject, inReplyTo: headers["In-Reply-To"] || null };
}
