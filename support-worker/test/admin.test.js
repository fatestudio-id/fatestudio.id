import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT, createLocalJWKSet } from "jose";
import { makeD1 } from "./d1.js";
import worker from "../src/index.js";
import { handleAdmin } from "../src/admin.js";
import { SupportLive } from "../src/live.js";
import { findTicketId, nextSubject, quoteBlock, htmlToText, appForAddress } from "../src/mail.js";

// ---- email masuk
function rawMail({ from = "Budi <budi@example.com>", to = "support-zenoir@fatestudio.id", subject = "Tidak bisa login", body = "Halo, OTP tidak masuk.", mid = "<m1@example.com>" } = {}) {
  return [`From: ${from}`, `To: ${to}`, `Subject: ${subject}`, `Message-ID: ${mid}`, "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8", "", body].join("\r\n");
}
function message(raw, { to = "support-zenoir@fatestudio.id", from = "budi@example.com", headers = {} } = {}) {
  const forwarded = [], rejected = [];
  return {
    from, to, headers: new Headers(headers), raw: new Response(raw).body, rawSize: raw.length,
    async forward(rcpt, h) { forwarded.push({ rcpt, ticket: h?.get("X-FATE-Ticket") ?? null }); },
    setReject(r) { rejected.push(r); },
    forwarded, rejected,
  };
}
const envBase = () => ({ DB: makeD1(), NOTIFY_TO: "inbox@example.org" });

test("helpers", () => {
  assert.equal(findTicketId("Re: Login (fs-261229-tt8k8)"), "FS-261229-TT8K8");
  assert.equal(findTicketId("Tanpa nomor"), null);
  assert.equal(appForAddress("Support-Zenoir@fatestudio.id"), "zenoir");
  assert.equal(appForAddress("support@fatestudio.id"), "other");
  const T = { id: "FS-261229-AAAAA", lang: "id" };
  const first = "Jawaban pertanyaan dengan nomor tiket FS-261229-AAAAA";
  assert.equal(nextSubject(T, [{ direction: "in", status: "received", subject: "Login gagal" }]), first);
  assert.equal(nextSubject({ ...T, lang: "en" }, []), "Answer to your question, ticket number FS-261229-AAAAA");
  const sent1 = { direction: "out", status: "sent", subject: first };
  assert.equal(nextSubject(T, [sent1]), `Re: ${first}`);
  assert.equal(nextSubject(T, [sent1, { direction: "in", status: "received", subject: `Re: ${first}` }]), `Re: Re: ${first}`);
  // subjek diganti pengguna (nomor hilang): kembali ke subjek balasan pertama
  assert.equal(nextSubject(T, [sent1, { direction: "in", status: "received", subject: "Halo lagi" }]), `Re: ${first}`);
  assert.equal(nextSubject(T, [sent1, { direction: "in", status: "received", subject: "Re: ".repeat(60) + first }]), `Re: ${first}`);
  const q = quoteBlock({ body: "baris 1\n> lama", from: "a@b.c", at: "2026-12-29T03:00:00Z" }, "id");
  assert.match(q, /\n\nPada .+ a@b\.c menulis:\n> baris 1\n>> lama$/);
  assert.equal(htmlToText("<p>Halo&nbsp;<b>A</b></p><script>x</script>baris<br>dua &amp; tiga"), "Halo A\nbaris\ndua & tiga");
});

test("new email creates a ticket for the app and is still forwarded", async () => {
  const env = envBase();
  const m = message(rawMail());
  await worker.email(m, env);
  const t = env.DB.sqlite.prepare("SELECT * FROM tickets").get();
  assert.equal(t.app, "zenoir");
  assert.equal(t.source, "email");
  assert.equal(t.email, "budi@example.com");
  assert.equal(t.name, "Budi");
  assert.equal(t.status, "baru");
  assert.match(t.message, /OTP tidak masuk/);
  assert.deepEqual(m.forwarded, [{ rcpt: "inbox@example.org", ticket: t.id }]);

  // server pengirim mengulang email yang sama: tidak dobel
  await worker.email(message(rawMail()), env);
  assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM tickets").get().n, 1);
});

test("reply with ticket number joins the thread and reopens it", async () => {
  const env = envBase();
  await worker.email(message(rawMail()), env);
  const id = env.DB.sqlite.prepare("SELECT id FROM tickets").get().id;
  env.DB.sqlite.prepare("UPDATE tickets SET status = 'dibalas' WHERE id = ?").run(id);
  await worker.email(message(rawMail({ subject: `Re: Tidak bisa login (${id})`, body: "Masih belum bisa.", mid: "<m2@example.com>" })), env);
  const msgs = env.DB.sqlite.prepare("SELECT * FROM ticket_messages").all();
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].direction, "in");
  assert.equal(msgs[0].ticket_id, id);
  assert.equal(env.DB.sqlite.prepare("SELECT status FROM tickets").get().status, "baru");

  // balasan otomatis tidak membuka ulang tiket
  env.DB.sqlite.prepare("UPDATE tickets SET status = 'selesai'").run();
  await worker.email(message(rawMail({ subject: `Auto: Re: (${id})`, mid: "<m3@example.com>" }), { headers: { "auto-submitted": "auto-replied" } }), env);
  assert.equal(env.DB.sqlite.prepare("SELECT status FROM tickets").get().status, "selesai");
});

test("storage failure still forwards the email", async () => {
  const env = { DB: { prepare() { throw new Error("d1 down"); } }, NOTIFY_TO: "inbox@example.org" };
  const m = message(rawMail());
  const orig = console.error; console.error = () => {};
  try { await worker.email(m, env); } finally { console.error = orig; }
  assert.deepEqual(m.forwarded, [{ rcpt: "inbox@example.org", ticket: null }]);
});

// ---- monitor /admin
const TEAM = "t.cloudflareaccess.com", AUD = "aud-tag";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
const deps = { accessJwks: createLocalJWKSet({ keys: [jwk] }) };
const token = (email = "Admin@FateStudio.id", aud = AUD) => new SignJWT({ email })
  .setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(`https://${TEAM}`).setAudience(aud).setIssuedAt().setExpirationTime("5m").sign(privateKey);

function adminEnv() {
  return { ...envBase(), ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: "admin@fatestudio.id", MAILTRAP_API_KEY: "k" };
}
async function call(env, path, { method = "GET", body, jwt, origin = "https://support.fatestudio.id", d = deps } = {}) {
  const headers = { "cf-access-jwt-assertion": jwt ?? (await token()) };
  if (body !== undefined) { headers["content-type"] = "application/json"; headers.origin = origin; }
  return handleAdmin(new Request("https://support.fatestudio.id" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, d);
}
async function seed(env) {
  await worker.email(message(rawMail()), env);
  return env.DB.sqlite.prepare("SELECT id FROM tickets").get().id;
}

test("admin requires a valid Access token for an allowed email", async () => {
  const env = adminEnv();
  assert.equal((await handleAdmin(new Request("https://support.fatestudio.id/admin"), env, deps)).status, 403);
  assert.equal((await call(env, "/admin", { jwt: await token("orang@lain.com") })).status, 403);
  assert.equal((await call(env, "/admin", { jwt: await token(undefined, "aud-lain") })).status, 403);
  assert.equal((await call({ ...env, ADMIN_EMAILS: "" }, "/admin")).status, 403);
  const ok = await call(env, "/admin");
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-security-policy"), /script-src 'self'/);
  assert.match(await ok.text(), /Monitor Dukungan/);
  assert.equal((await call(env, "/admin/app.js")).headers.get("content-type"), "text/javascript; charset=utf-8");
});

test("list, detail and status", async () => {
  const env = adminEnv();
  const id = await seed(env);
  const list = await (await call(env, "/admin/api/tickets?status=baru")).json();
  assert.equal(list.tickets.length, 1);
  assert.equal(list.counts.baru, 1);
  assert.equal((await (await call(env, "/admin/api/tickets?q=budi")).json()).tickets.length, 1);
  assert.equal((await (await call(env, "/admin/api/tickets?q=100%25")).json()).tickets.length, 0);
  const one = await (await call(env, `/admin/api/tickets/${id}`)).json();
  assert.equal(one.ticket.id, id);
  assert.equal((await call(env, `/admin/api/tickets/${id}/status`, { method: "POST", body: { status: "selesai" } })).status, 200);
  assert.equal((await call(env, `/admin/api/tickets/${id}/status`, { method: "POST", body: { status: "aneh" } })).status, 400);
  assert.equal((await call(env, `/admin/api/tickets/${id}/status`, { method: "POST", body: { status: "spam" }, origin: "https://evil.example" })).status, 403);
});

test("draft, edit and send through Mailtrap once", async () => {
  const env = adminEnv();
  const id = await seed(env);
  const sent = [];
  const d = { ...deps, fetch: async (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return Response.json({ success: true, message_ids: ["mt-1"] }); } };
  const r = await call(env, `/admin/api/tickets/${id}/drafts`, { method: "POST", body: { body: "Halo Budi, coba ini." } });
  assert.equal(r.status, 201);
  const mid = (await r.json()).id;
  assert.equal((await call(env, `/admin/api/messages/${mid}`, { method: "PUT", body: { body: "Halo Budi, coba langkah ini." } })).status, 200);
  assert.equal((await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d })).status, 200);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://send.api.mailtrap.io/api/send");
  assert.equal(sent[0].init.headers.Authorization, "Bearer k");
  const p = sent[0].body;
  assert.equal(p.from.email, "support-zenoir@fatestudio.id");
  assert.equal(p.reply_to.email, "support-zenoir@fatestudio.id");
  assert.deepEqual(p.to, [{ email: "budi@example.com", name: "Budi" }]);
  assert.equal(p.subject, `Jawaban pertanyaan dengan nomor tiket ${id}`);
  assert.equal(p.headers["In-Reply-To"], "<m1@example.com>");
  assert.equal(p.headers.References, "<m1@example.com>");
  assert.match(p.headers["Message-ID"], new RegExp(`^<${id.toLowerCase()}\\.[0-9a-f-]{36}@fatestudio\\.id>$`));
  assert.match(p.text, /^Halo Budi, coba langkah ini\.\n\n--\nTiket FS-[^\n]+\n[^\n]+\n\nPada .+ budi@example\.com menulis:\n> Halo, OTP tidak masuk\.$/);

  const row = env.DB.sqlite.prepare("SELECT * FROM ticket_messages WHERE id = ?").get(mid);
  assert.equal(row.status, "sent");
  assert.equal(row.message_id, p.headers["Message-ID"]);
  assert.equal(row.provider_id, "mailtrap:mt-1");
  assert.equal(row.author, "admin@fatestudio.id");
  assert.equal(env.DB.sqlite.prepare("SELECT status FROM tickets").get().status, "dibalas");
  // kirim dua kali / ubah setelah terkirim ditolak
  assert.equal((await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d })).status, 409);
  assert.equal((await call(env, `/admin/api/messages/${mid}`, { method: "PUT", body: { body: "x y" } })).status, 409);
  assert.equal(sent.length, 1);
});

test("failed send is recorded and can be edited and retried", async () => {
  const env = adminEnv();
  const id = await seed(env);
  const mid = (await (await call(env, `/admin/api/tickets/${id}/drafts`, { method: "POST", body: { body: "Halo." } })).json()).id;
  const bad = { ...deps, fetch: async () => Response.json({ success: false, errors: ["quota"] }, { status: 400 }) };
  const orig = console.error; console.error = () => {};
  let r;
  try { r = await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d: bad }); } finally { console.error = orig; }
  assert.equal(r.status, 502);
  const row = env.DB.sqlite.prepare("SELECT status, error FROM ticket_messages WHERE id = ?").get(mid);
  assert.equal(row.status, "failed");
  assert.match(row.error, /quota/);
  assert.equal(env.DB.sqlite.prepare("SELECT status FROM tickets").get().status, "baru");
  assert.equal((await call(env, `/admin/api/messages/${mid}`, { method: "PUT", body: { body: "Halo lagi." } })).status, 200);
  assert.equal((await call(env, `/admin/api/messages/${mid}`, { method: "DELETE", body: {} })).status, 200);
});

test("conversation: Re: stacks and replies thread by subject or by our Message-ID", async () => {
  const env = adminEnv();
  const id = await seed(env);
  const sent = [];
  const d = { ...deps, fetch: async (url, init) => { sent.push(JSON.parse(init.body)); return Response.json({ success: true, message_ids: ["mt-" + sent.length] }); } };
  const reply = async (text) => {
    const mid = (await (await call(env, `/admin/api/tickets/${id}/drafts`, { method: "POST", body: { body: text } })).json()).id;
    assert.equal((await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d })).status, 200);
    return sent.at(-1);
  };
  const r1 = await reply("Jawaban satu.");
  const first = `Jawaban pertanyaan dengan nomor tiket ${id}`;
  assert.equal(r1.subject, first);

  // pengguna membalas dari kotak masuknya
  await worker.email(message(rawMail({ subject: `Re: ${first}`, body: "Masih gagal.\n\nPada 29 Des, Dukungan menulis:\n> Jawaban satu.", mid: "<u2@example.com>" })), env);
  const detail = await (await call(env, `/admin/api/tickets/${id}`)).json();
  assert.equal(detail.next_subject, `Re: Re: ${first}`);
  const r2 = await reply("Jawaban dua.");
  assert.equal(r2.subject, `Re: Re: ${first}`);
  assert.equal(r2.headers["In-Reply-To"], "<u2@example.com>");
  assert.equal(r2.headers.References.split(" ").length, 3);
  assert.match(r2.text, /menulis:\n> Masih gagal\.\n> \n> Pada 29 Des, Dukungan menulis:\n>> Jawaban satu\.$/);

  // pengguna mengganti subjek tapi tetap membalas email kita: masuk utas lewat In-Reply-To
  const raw = rawMail({ subject: "Pertanyaan lain", body: "Satu lagi.", mid: "<u3@example.com>" })
    .replace("MIME-Version", `In-Reply-To: ${r2.headers["Message-ID"]}\r\nMIME-Version`);
  await worker.email(message(raw), env);
  assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM tickets").get().n, 1);
  assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM ticket_messages WHERE direction = 'in'").get().n, 2);
  // subjek tanpa nomor: balasan berikutnya kembali ke subjek pertama
  assert.equal((await reply("Jawaban tiga.")).subject, `Re: ${first}`);
});

test("SES is the primary sender; Mailtrap only when SES fails", async () => {
  const env = { ...adminEnv(), SES_ACCESS_KEY_ID: "AKIDEXAMPLE", SES_SECRET_ACCESS_KEY: "secret", SES_REGION: "ap-southeast-2", SES_CONFIG_SET: "fatestudio-support", SES_TENANT: "support" };
  const id = await seed(env);
  const calls = [];
  let sesUp = true;
  const d = { ...deps, fetch: async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    if (String(url).includes("amazonaws.com")) return sesUp ? Response.json({ MessageId: "0108abc-1" }) : Response.json({ message: "Throttling" }, { status: 429 });
    return Response.json({ success: true, message_ids: ["mt-9"] });
  } };
  const send = async (text) => {
    const mid = (await (await call(env, `/admin/api/tickets/${id}/drafts`, { method: "POST", body: { body: text } })).json()).id;
    const r = await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d });
    return { r, row: env.DB.sqlite.prepare("SELECT * FROM ticket_messages WHERE id = ?").get(mid) };
  };

  const a = await send("Lewat SES.");
  assert.equal(a.r.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://email.ap-southeast-2.amazonaws.com/v2/email/outbound-emails");
  assert.match(calls[0].init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/ap-southeast-2\/ses\/aws4_request/);
  const b = calls[0].body;
  assert.equal(b.FromEmailAddress, "Zenoir Guard Support <support-zenoir@fatestudio.id>");
  assert.deepEqual(b.Destination, { ToAddresses: ["budi@example.com"] });
  assert.deepEqual(b.ReplyToAddresses, ["support-zenoir@fatestudio.id"]);
  assert.equal(b.ConfigurationSetName, "fatestudio-support");
  assert.equal(b.TenantName, "support");
  assert.equal(b.Content.Simple.Subject.Data, `Jawaban pertanyaan dengan nomor tiket ${id}`);
  const h = Object.fromEntries(b.Content.Simple.Headers.map((x) => [x.Name, x.Value]));
  assert.equal(h["In-Reply-To"], "<m1@example.com>");
  assert.equal(h["X-FATE-Ticket"], id);
  assert.equal(h["Message-ID"], undefined); // SES menolak header ini
  assert.equal(a.row.provider_id, "ses:0108abc-1");
  assert.equal(a.row.message_id, "<0108abc-1@ap-southeast-2.amazonses.com>");

  // pengguna membalas; SES mengganti Message-ID jadi <MessageId@region.amazonses.com>: tetap masuk tiket ini
  const raw = rawMail({ subject: "Tanpa nomor", body: "Balasan.", mid: "<u9@example.com>" })
    .replace("MIME-Version", "In-Reply-To: <0108abc-1@ap-southeast-2.amazonses.com>\r\nMIME-Version");
  await worker.email(message(raw), env);
  assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM tickets").get().n, 1);

  // SES gagal -> Mailtrap
  sesUp = false;
  const orig = console.error; console.error = () => {};
  let c;
  try { c = await send("Lewat cadangan."); } finally { console.error = orig; }
  assert.equal(c.r.status, 200);
  assert.deepEqual(calls.slice(1).map((x) => new URL(x.url).host), ["email.ap-southeast-2.amazonaws.com", "send.api.mailtrap.io"]);
  assert.equal(c.row.provider_id, "mailtrap:mt-9");

  // keduanya gagal -> draf gagal dengan dua penyebab
  const bad = { ...deps, fetch: async (url) => String(url).includes("amazonaws") ? Response.json({ message: "Email address is not verified." }, { status: 400 }) : Response.json({ success: false, errors: ["quota"] }, { status: 400 }) };
  const mid = (await (await call(env, `/admin/api/tickets/${id}/drafts`, { method: "POST", body: { body: "Gagal semua." } })).json()).id;
  console.error = () => {};
  try { assert.equal((await call(env, `/admin/api/messages/${mid}/send`, { method: "POST", body: {}, d: bad })).status, 502); } finally { console.error = orig; }
  assert.match(env.DB.sqlite.prepare("SELECT error FROM ticket_messages WHERE id = ?").get(mid).error, /^SES 400: Email address is not verified\.; lalu Mailtrap 400: quota$/);
});

function fakeLive() {
  const notes = [], upgrades = [];
  const stub = { fetch: async (req, init) => {
    if (typeof req === "string") { notes.push(JSON.parse(init.body)); return Response.json({ sent: 1 }); }
    upgrades.push(req.url); return new Response("ws-ok");
  } };
  return { notes, upgrades, ns: { idFromName: (n) => n, get: () => stub } };
}

test("live: WebSocket route checks upgrade and origin, inbound mail is broadcast", async () => {
  const live = fakeLive();
  const env = { ...adminEnv(), LIVE: live.ns };
  const ws = async (headers) => handleAdmin(new Request("https://support.fatestudio.id/admin/api/live", { headers: { "cf-access-jwt-assertion": await token(), ...headers } }), env, deps);
  assert.equal((await ws({})).status, 426);
  assert.equal((await ws({ upgrade: "websocket", origin: "https://evil.example" })).status, 403);
  assert.equal(await (await ws({ upgrade: "websocket", origin: "https://support.fatestudio.id" })).text(), "ws-ok");
  // tanpa token Access tidak sampai ke Durable Object
  assert.equal((await handleAdmin(new Request("https://support.fatestudio.id/admin/api/live", { headers: { upgrade: "websocket", origin: "https://support.fatestudio.id" } }), env, deps)).status, 403);
  assert.equal(live.upgrades.length, 1);

  await worker.email(message(rawMail()), env);
  const id = env.DB.sqlite.prepare("SELECT id FROM tickets").get().id;
  await worker.email(message(rawMail({ subject: `Re: Tidak bisa login (${id})`, body: "Masih.", mid: "<m2@example.com>" })), env);
  assert.deepEqual(live.notes.map((n) => [n.type, n.id, n.kind, n.source, n.from]), [["ticket", id, "new", "email", "Budi"], ["ticket", id, "reply", "email", "Budi"]]);

  // Durable Object gagal: email tetap tersimpan dan diteruskan
  const broken = { idFromName: (n) => n, get: () => ({ fetch: async () => { throw new Error("down"); } }) };
  const env2 = { ...adminEnv(), LIVE: broken };
  const orig = console.error; console.error = () => {};
  const m = message(rawMail({ mid: "<m3@example.com>" }));
  try { await worker.email(m, env2); } finally { console.error = orig; }
  assert.equal(env2.DB.sqlite.prepare("SELECT count(*) n FROM tickets").get().n, 1);
  assert.equal(m.forwarded.length, 1);
});

test("live: Durable Object broadcasts to every open socket", async () => {
  const sent = [];
  const sockets = [{ send: (x) => sent.push(["a", x]) }, { send: () => { throw new Error("closed"); } }, { send: (x) => sent.push(["c", x]) }];
  const ctx = { getWebSockets: () => sockets, setWebSocketAutoResponse() {}, acceptWebSocket() {} };
  const live = new SupportLive(ctx, {});
  const r = await live.fetch(new Request("https://live/notify", { method: "POST", body: '{"type":"ticket"}' }));
  assert.deepEqual(await r.json(), { sent: 2 });
  assert.deepEqual(sent, [["a", '{"type":"ticket"}'], ["c", '{"type":"ticket"}']]);
  assert.equal((await live.fetch(new Request("https://live/"))).status, 426);
});
