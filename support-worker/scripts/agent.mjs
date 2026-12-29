#!/usr/bin/env node
// Alat agent untuk tiket dukungan di D1 production (lewat wrangler, token dari lingkungan).
// AGENT_LOCAL=1 memakai D1 lokal (.wrangler) untuk uji.
// Agent hanya membaca dan menulis DRAF; pengiriman tetap lewat tombol Kirim di support.fatestudio.id/admin.
//
//   node scripts/agent.mjs list [baru|dibalas|selesai|spam|semua]
//   node scripts/agent.mjs show FS-YYMMDD-XXXXX
//   node scripts/agent.mjs draft FS-YYMMDD-XXXXX <berkas-teks>
//   node scripts/agent.mjs status FS-YYMMDD-XXXXX <baru|dibalas|selesai|spam>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DB = "fatestudio-support";
const STATUSES = ["baru", "dibalas", "selesai", "spam"];
const ID_RE = /^FS-\d{6}-[2-9A-HJKMNP-Z]{5}$/;
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

function sql(statement) {
  const dir = mkdtempSync(join(tmpdir(), "fs-agent-"));
  try {
    const f = join(dir, "q.sql");
    writeFileSync(f, statement);
    const out = execFileSync("npx", ["wrangler", "d1", "execute", DB, process.env.AGENT_LOCAL ? "--local" : "--remote", "--json", "--file", f], {
      cwd: new URL("..", import.meta.url).pathname, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
    });
    return JSON.parse(out).flatMap((r) => r.results || []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const [cmd, a, b] = process.argv.slice(2);
const needId = () => { if (!ID_RE.test(a || "")) { console.error("ID tiket tidak valid"); process.exit(2); } };

if (cmd === "list") {
  const st = a || "baru";
  const where = st === "semua" ? "" : STATUSES.includes(st) ? `WHERE t.status = ${q(st)}` : process.exit(2);
  const rows = sql(`SELECT t.id, t.status, t.app, t.email, t.subject, coalesce(t.updated_at, t.created_at) AS updated,
    (SELECT count(*) FROM ticket_messages m WHERE m.ticket_id = t.id AND m.status = 'draft') AS drafts
    FROM tickets t ${where} ORDER BY updated DESC LIMIT 50`);
  for (const r of rows) console.log(`${r.id}  ${r.status.padEnd(7)}  ${r.app.padEnd(6)}  ${r.updated}  ${r.drafts ? `[${r.drafts} draf] ` : ""}${r.subject}  <${r.email}>`);
  if (!rows.length) console.log("(kosong)");
} else if (cmd === "show") {
  needId();
  const [t] = sql(`SELECT * FROM tickets WHERE id = ${q(a)}`);
  if (!t) { console.error("tidak ditemukan"); process.exit(1); }
  console.log(`# ${t.subject}\n${t.id} · ${t.app} · ${t.status} · ${t.source} · bahasa ${t.lang}\nDari: ${t.name ? `${t.name} <${t.email}>` : t.email}`);
  if (t.app_version || t.device) console.log(`Versi: ${t.app_version || "-"} · Perangkat: ${t.device || "-"}`);
  console.log(`\n--- [masuk ${t.created_at}]\n${t.message}`);
  for (const m of sql(`SELECT * FROM ticket_messages WHERE ticket_id = ${q(a)} ORDER BY id`)) {
    const head = m.direction === "in" ? `masuk dari ${m.from_addr}` : `${m.status} #${m.id}${m.author ? ` (${m.author})` : ""}`;
    console.log(`\n--- [${head} ${m.sent_at || m.created_at}]${m.error ? `\n!! ${m.error}` : ""}\n${m.body}`);
  }
} else if (cmd === "draft") {
  needId();
  const body = readFileSync(b, "utf8").replace(/\r\n/g, "\n").trim();
  if (body.length < 2 || body.length > 10000) { console.error("isi draf 2-10000 karakter"); process.exit(2); }
  const [r] = sql(`INSERT INTO ticket_messages (ticket_id, direction, status, body, author)
    SELECT id, 'out', 'draft', ${q(body)}, 'agent' FROM tickets WHERE id = ${q(a)} RETURNING id`);
  if (!r) { console.error("tiket tidak ditemukan"); process.exit(1); }
  console.log(`draf #${r.id} disimpan untuk ${a}; setujui dan kirim di https://support.fatestudio.id/admin#/${a}`);
} else if (cmd === "status") {
  needId();
  if (!STATUSES.includes(b)) { console.error(`status: ${STATUSES.join("|")}`); process.exit(2); }
  sql(`UPDATE tickets SET status = ${q(b)}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ${q(a)}`);
  console.log(`${a} -> ${b}`);
} else {
  console.error("pakai: list [status|semua] | show ID | draft ID berkas | status ID status");
  process.exit(2);
}
