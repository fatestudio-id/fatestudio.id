import { test } from "node:test";
import assert from "node:assert/strict";
import { validateTicket, ticketId } from "../src/validate.js";
import worker from "../src/index.js";

const good = { app: "zenoir", email: "User@Example.com", subject: "Tidak bisa login", message: "OTP tidak pernah datang ke HP saya." };

test("valid ticket is normalised", () => {
  const v = validateTicket({ ...good, name: " Budi\n ", lang: "en" });
  assert.equal(v.ok, true);
  assert.equal(v.data.email, "user@example.com");
  assert.equal(v.data.name, "Budi");
  assert.equal(v.data.lang, "en");
});

test("invalid fields are reported", () => {
  const v = validateTicket({ app: "nope", email: "x", subject: "", message: "pendek" });
  assert.deepEqual(v.errors, { app: "invalid", email: "invalid", subject: "required", message: "too_short" });
  assert.equal(validateTicket({ ...good, message: "a".repeat(5001) }).errors.message, "too_long");
});

test("honeypot marks spam", () => {
  assert.equal(validateTicket({ ...good, website: "http://spam" }).spam, true);
});

test("header injection is flattened", () => {
  const v = validateTicket({ ...good, subject: "Hi\r\nBcc: a@b.c" });
  assert.equal(v.data.subject.includes("\n"), false);
});

test("ticket id format", () => {
  assert.match(ticketId(new Date("2026-12-29T10:00:00Z")), /^FS-261229-[2-9A-HJKMNP-Z]{5}$/);
});

// ---- handler with in-memory D1 and email fakes
function fakeEnv({ sendFails = false } = {}) {
  const rows = [], sent = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...a) {
          return {
            async first() {
              const [ip, email, since] = a;
              return {
                by_ip: rows.filter((r) => r.ip_hash === ip && r.created_at > since).length,
                by_email: rows.filter((r) => r.email === email && r.created_at > since).length,
              };
            },
            async run() {
              if (sql.startsWith("INSERT")) rows.push({ id: a[0], app: a[1], email: a[3], ip_hash: a[9], created_at: new Date().toISOString() });
              if (sql.startsWith("UPDATE")) Object.assign(rows.find((r) => r.id === a[0]), { notified: a[1], notify_error: a[2] });
            },
          };
        },
      };
    },
  };
  const EMAIL = { async send(m) { if (sendFails) throw Object.assign(new Error("nope"), { code: "E_X" }); sent.push(m); return { messageId: "m1" }; } };
  return { env: { DB, EMAIL, NOTIFY_TO: "inbox@example.org", IP_SALT: "s" }, rows, sent };
}
const post = (body, headers = {}) => new Request("https://support.fatestudio.id/api/tickets", {
  method: "POST", body: JSON.stringify(body),
  headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4", origin: "https://fatestudio.id", ...headers },
});

test("POST stores ticket, notifies with reply-to, sets CORS", async () => {
  const { env, rows, sent } = fakeEnv();
  const res = await worker.fetch(post({ ...good, name: "Budi" }), env);
  const body = await res.json();
  assert.equal(res.status, 201);
  assert.match(body.id, /^FS-/);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://fatestudio.id");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].notified, 1);
  assert.deepEqual(sent[0].replyTo, { email: "user@example.com", name: "Budi" });
  assert.equal(sent[0].to, "inbox@example.org");
  assert.match(sent[0].subject, /^\[Zenoir Guard\] Tidak bisa login \(FS-/);
});

test("email failure keeps ticket and records error", async () => {
  const { env, rows } = fakeEnv({ sendFails: true });
  const res = await worker.fetch(post(good), env);
  assert.equal(res.status, 201);
  assert.equal(rows[0].notified, 0);
  assert.match(rows[0].notify_error, /E_X/);
});

test("rate limit per email", async () => {
  const { env } = fakeEnv();
  for (let i = 0; i < 3; i++) assert.equal((await worker.fetch(post(good, { "cf-connecting-ip": `9.9.9.${i}` }), env)).status, 201);
  assert.equal((await worker.fetch(post(good, { "cf-connecting-ip": "9.9.9.99" }), env)).status, 429);
});

test("invalid input returns 422 with fields", async () => {
  const { env } = fakeEnv();
  const res = await worker.fetch(post({ app: "zenoir" }), env);
  assert.equal(res.status, 422);
  assert.equal((await res.json()).fields.email, "required");
});

test("no-JS form post redirects back to the page", async () => {
  const { env } = fakeEnv();
  const form = new URLSearchParams({ ...good });
  const res = await worker.fetch(new Request("https://support.fatestudio.id/api/tickets", {
    method: "POST", body: form, headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "5.5.5.5" },
  }), env);
  assert.equal(res.status, 303);
  assert.match(res.headers.get("location"), /^https:\/\/fatestudio\.id\/support\/\?app=zenoir&sent=FS-/);
});

test("other paths redirect to the support page; foreign origins get no CORS", async () => {
  const { env } = fakeEnv();
  const r = await worker.fetch(new Request("https://support.fatestudio.id/"), env);
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("location"), "https://fatestudio.id/support/");
  const x = await worker.fetch(post(good, { origin: "https://evil.example" }), env);
  assert.equal(x.headers.get("access-control-allow-origin"), null);
});
