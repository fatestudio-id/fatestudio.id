// Aset halaman monitor /admin (disajikan Worker; CSP tanpa inline, jadi CSS dan JS terpisah).
// Semua data tiket ditulis lewat textContent, tidak pernah sebagai HTML.

export const PAGE_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="dark">
<title>Monitor Dukungan · FATE Studio</title>
<link rel="stylesheet" href="/admin/app.css">
<script src="/admin/app.js" defer></script>
</head>
<body>
<header class="top">
  <a class="brand" href="#/">Dukungan <span>FATE Studio</span></a>
  <span id="me" class="me"></span>
</header>
<main>
  <section id="view-list" hidden>
    <div class="filters">
      <div class="chips" role="radiogroup" aria-label="Status">
        <label><input type="radio" name="status" value="baru" checked> Perlu dibalas <b data-count="baru"></b></label>
        <label><input type="radio" name="status" value="dibalas"> Dibalas <b data-count="dibalas"></b></label>
        <label><input type="radio" name="status" value="selesai"> Selesai <b data-count="selesai"></b></label>
        <label><input type="radio" name="status" value="spam"> Spam <b data-count="spam"></b></label>
        <label><input type="radio" name="status" value=""> Semua</label>
      </div>
      <div class="row">
        <label class="visually-hidden" for="f-app">Aplikasi</label>
        <select id="f-app"><option value="">Semua aplikasi</option></select>
        <label class="visually-hidden" for="f-q">Cari</label>
        <input id="f-q" type="search" placeholder="Cari ID, email, subjek" autocomplete="off">
      </div>
    </div>
    <p id="list-status" class="muted" role="status"></p>
    <ul id="tickets" class="tickets"></ul>
  </section>

  <section id="view-ticket" hidden>
    <a class="back" href="#/">&larr; Semua tiket</a>
    <h1 id="t-subject"></h1>
    <dl id="t-meta" class="meta"></dl>
    <div class="status-bar">
      <label for="t-status">Status</label>
      <select id="t-status">
        <option value="baru">Perlu dibalas</option>
        <option value="dibalas">Dibalas</option>
        <option value="selesai">Selesai</option>
        <option value="spam">Spam</option>
      </select>
    </div>
    <ol id="thread" class="thread"></ol>
    <form id="new-draft" class="compose">
      <label for="nd-body">Balas</label>
      <p class="hint">Subjek email: <strong id="next-subject"></strong></p>
      <textarea id="nd-body" rows="8" maxlength="10000" required></textarea>
      <p class="hint">Tersimpan sebagai draf dulu. Saat dikirim, nomor tiket dan kutipan pesan terakhir ditambahkan otomatis di bawah balasan.</p>
      <button type="submit">Simpan draf</button>
    </form>
  </section>
  <p id="toast" class="toast" role="status"></p>
</main>

<dialog id="confirm" aria-labelledby="confirm-title">
  <h1 id="confirm-title">Kirim balasan ini?</h1>
  <p id="confirm-to"></p>
  <p id="confirm-subject" class="muted"></p>
  <pre id="confirm-body"></pre>
  <form method="dialog" class="actions">
    <button value="cancel" autofocus>Batal</button>
    <button value="send" class="primary">Kirim sekarang</button>
  </form>
</dialog>
</body>
</html>`;

export const PAGE_CSS = `
:root { --bg:#0B0F17; --panel:#121826; --line:#243047; --text:#E8EDF6; --muted:#93A0B8; --accent:#4D9DFF;
  --ok:#3FBF7F; --warn:#F2B33D; --bad:#FF6B6B; color-scheme: dark; accent-color: var(--accent); }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--text); font:16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
a { color: var(--accent); }
.top { position:sticky; top:0; z-index:1; display:flex; justify-content:space-between; align-items:center; gap:1rem;
  padding:.75rem 1rem; background:rgba(11,15,23,.92); border-bottom:1px solid var(--line); }
.brand { color:var(--text); text-decoration:none; font-weight:700; }
.brand span { color: var(--muted); font-weight:500; }
.me { color:var(--muted); font-size:.85rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
main { max-width: 52rem; margin: 0 auto; padding: 1rem; }
.visually-hidden { position:absolute !important; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0; }
.muted, .hint { color: var(--muted); font-size: .9rem; }
.filters { display:grid; gap:.75rem; margin-bottom: .5rem; }
.chips { display:flex; flex-wrap:wrap; gap:.5rem; }
.chips label { display:inline-flex; align-items:center; gap:.35rem; min-height:44px; padding:.35rem .8rem; border:1px solid var(--line);
  border-radius:999px; cursor:pointer; font-size:.95rem; }
.chips input { position:absolute; opacity:0; pointer-events:none; }
.chips label:has(input:checked) { background: var(--accent); border-color: var(--accent); color:#06101F; font-weight:600; }
.chips label:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.chips b:empty { display:none; }
.chips b { font-size:.8rem; padding:0 .4rem; border-radius:999px; background: rgba(255,255,255,.12); }
.row { display:flex; gap:.5rem; flex-wrap:wrap; }
select, input[type=search], textarea { font: inherit; font-size: max(1rem, 1em); color: var(--text); background: var(--panel);
  border:1px solid var(--line); border-radius:.6rem; padding:.6rem .75rem; min-height:44px; }
input[type=search] { flex:1 1 12rem; }
textarea { width:100%; resize: vertical; }
button { font: inherit; min-height:44px; padding:.55rem 1rem; border-radius:.6rem; border:1px solid var(--line);
  background: var(--panel); color: var(--text); cursor:pointer; }
button.primary, form.compose button[type=submit] { background: var(--accent); border-color: var(--accent); color:#06101F; font-weight:600; }
button.danger { color: var(--bad); }
button:disabled { opacity:.5; cursor: progress; }
.tickets { list-style:none; margin:0; padding:0; display:grid; gap:.6rem; }
.tickets a { display:block; padding:.8rem 1rem; background: var(--panel); border:1px solid var(--line); border-radius:.8rem;
  color: var(--text); text-decoration:none; }
.tickets a:hover, .tickets a:focus-visible { border-color: var(--accent); }
.tickets .subj { font-weight:600; display:block; overflow-wrap:anywhere; }
.tickets .sub { color: var(--muted); font-size:.85rem; display:flex; flex-wrap:wrap; gap:.25rem .75rem; }
.tag { display:inline-block; font-size:.75rem; padding:.05rem .5rem; border-radius:999px; border:1px solid var(--line); color: var(--muted); }
.tag.draft { border-color: var(--warn); color: var(--warn); }
.back { display:inline-block; margin-bottom:.5rem; min-height:44px; line-height:44px; }
h1 { font-size: 1.3rem; margin:.25rem 0 .5rem; overflow-wrap:anywhere; }
.meta { display:grid; grid-template-columns: max-content 1fr; gap:.15rem .75rem; margin:0 0 1rem; font-size:.9rem; }
.meta dt { color: var(--muted); }
.meta dd { margin:0; overflow-wrap:anywhere; }
.status-bar { display:flex; align-items:center; gap:.75rem; margin-bottom:1rem; }
.thread { list-style:none; margin:0 0 1.5rem; padding:0; display:flex; flex-direction:column; gap:.75rem; }
.day { align-self:center; font-size:.75rem; color: var(--muted); padding:.1rem .75rem; border:1px solid var(--line); border-radius:999px; }
.msg { max-width: min(36rem, 90%); border:1px solid var(--line); border-radius:1rem; padding:.6rem .9rem; background: var(--panel); }
.msg.in { align-self:flex-start; border-bottom-left-radius:.3rem; }
.msg.out { align-self:flex-end; border-bottom-right-radius:.3rem; background:#13294A; border-color:#1F4479; }
.msg.draft, .msg.failed, .msg.sending { align-self:flex-end; width: min(36rem, 100%); max-width:100%; background:#171D2B; border:1px dashed var(--warn); }
.msg.failed { border-color: var(--bad); }
.msg header { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.15rem .75rem; color: var(--muted); font-size:.8rem; margin-bottom:.3rem; }
.msg .who { font-weight:600; color: var(--text); }
.msg .subj { font-size:.8rem; color: var(--muted); margin:0 0 .35rem; overflow-wrap:anywhere; }
.msg .body { white-space: pre-wrap; overflow-wrap:anywhere; margin:0; font: inherit; }
.msg details { margin-top:.4rem; font-size:.85rem; color: var(--muted); }
.msg details summary { cursor:pointer; min-height:32px; line-height:32px; }
.msg details pre { white-space: pre-wrap; overflow-wrap:anywhere; margin:.25rem 0 0; font: inherit; }
.msg .err { color: var(--bad); font-size:.85rem; }
.msg .actions, dialog .actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:.6rem; }
.compose { display:grid; gap:.5rem; }
.compose label { font-weight:600; }
.toast { position: fixed; left: 50%; bottom: 1rem; translate: -50% 0; margin:0; max-width: calc(100% - 2rem); padding:.6rem 1rem;
  border-radius:.6rem; background:#1E2A40; border:1px solid var(--line); visibility:hidden; }
.toast.show { visibility: visible; }
dialog { width: min(40rem, calc(100% - 2rem)); background: var(--panel); color: var(--text); border:1px solid var(--line); border-radius:1rem; padding:1rem 1.25rem; }
dialog:modal { overscroll-behavior: contain; }
dialog::backdrop { background: rgba(0,0,0,.6); overflow:hidden; overscroll-behavior: contain; }
dialog pre { white-space: pre-wrap; overflow-wrap:anywhere; max-height: 45vh; overflow:auto; background: var(--bg); padding:.75rem; border-radius:.6rem; font: inherit; font-size:.95rem; }
dialog .actions { justify-content: flex-end; }
`;

export const PAGE_JS = `
"use strict";
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
};
const STATUS = { baru: "Perlu dibalas", dibalas: "Dibalas", selesai: "Selesai", spam: "Spam" };
let APPS = {};
let current = null;
let nextSubject = "";

async function api(path, opts = {}) {
  const r = await fetch("/admin/api/" + path, {
    ...opts,
    headers: opts.body ? { "content-type": "application/json" } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.detail || d.error || "HTTP " + r.status), { status: r.status });
  return d;
}
const fmt = (iso) => iso ? new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "";
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 4000);
}

async function boot() {
  try {
    const me = await api("me");
    APPS = me.apps; $("#me").textContent = me.email;
    for (const [k, a] of Object.entries(APPS)) $("#f-app").append(el("option", { value: k, text: a.label }));
  } catch (e) { document.body.textContent = "Tidak bisa memuat: " + e.message; return; }
  for (const r of document.querySelectorAll("input[name=status]")) r.addEventListener("change", loadList);
  $("#f-app").addEventListener("change", loadList);
  let deb; $("#f-q").addEventListener("input", () => { clearTimeout(deb); deb = setTimeout(loadList, 300); });
  $("#t-status").addEventListener("change", onStatus);
  $("#new-draft").addEventListener("submit", onNewDraft);
  addEventListener("hashchange", route);
  route();
}

function route() {
  const m = location.hash.match(/^#\\/(FS-[\\w-]+)$/);
  $("#view-list").hidden = !!m; $("#view-ticket").hidden = !m;
  if (m) loadTicket(m[1]); else loadList();
}

async function loadList() {
  const p = new URLSearchParams();
  const st = document.querySelector("input[name=status]:checked").value;
  if (st) p.set("status", st);
  if ($("#f-app").value) p.set("app", $("#f-app").value);
  if ($("#f-q").value.trim()) p.set("q", $("#f-q").value.trim());
  $("#list-status").textContent = "Memuat…";
  try {
    const d = await api("tickets?" + p);
    for (const b of document.querySelectorAll("[data-count]")) b.textContent = d.counts[b.dataset.count] || "";
    const ul = $("#tickets"); ul.replaceChildren();
    for (const t of d.tickets) {
      ul.append(el("li", {}, el("a", { href: "#/" + t.id },
        el("span", { class: "subj", text: t.subject }),
        el("span", { class: "sub" },
          el("span", { text: t.id }), el("span", { text: (APPS[t.app] || {}).label || t.app }),
          el("span", { text: t.name ? t.name + " <" + t.email + ">" : t.email }),
          el("span", { text: fmt(t.updated_at) }),
          t.source === "email" ? el("span", { class: "tag", text: "email" }) : null,
          t.replies ? el("span", { class: "tag", text: t.replies + " pesan" }) : null,
          t.drafts ? el("span", { class: "tag draft", text: t.drafts + " draf" }) : null))));
    }
    $("#list-status").textContent = d.tickets.length ? d.tickets.length + " tiket" : "Tidak ada tiket.";
  } catch (e) { $("#list-status").textContent = "Gagal memuat: " + e.message; }
}

async function loadTicket(id) {
  try {
    const d = await api("tickets/" + encodeURIComponent(id));
    current = d.ticket; nextSubject = d.next_subject || ""; renderTicket(d);
  } catch (e) { $("#t-subject").textContent = "Gagal memuat: " + e.message; $("#thread").replaceChildren(); }
}

function renderTicket({ ticket: t, messages }) {
  document.title = t.subject + " · Monitor Dukungan";
  $("#t-subject").textContent = t.subject;
  const meta = $("#t-meta"); meta.replaceChildren();
  const row = (k, v) => { if (v) meta.append(el("dt", { text: k }), el("dd", { text: v })); };
  row("Tiket", t.id); row("Aplikasi", (APPS[t.app] || {}).label || t.app);
  row("Dari", t.name ? t.name + " <" + t.email + ">" : t.email); row("Masuk", fmt(t.created_at) + " · " + (t.source === "email" ? "email" : "form"));
  row("Versi", t.app_version); row("Perangkat", t.device); row("Bahasa", t.lang === "en" ? "Inggris" : "Indonesia");
  if (!t.notified && t.source === "form") row("Notifikasi", "gagal: " + (t.notify_error || "-"));
  $("#t-status").value = t.status;

  const ol = $("#thread"); ol.replaceChildren();
  const all = [{ direction: "in", status: "received", from_addr: t.email, created_at: t.created_at, body: t.message, subject: t.subject }, ...messages];
  let lastDay = "";
  for (const m of all) {
    const when = m.sent_at || m.created_at;
    const day = when ? new Date(when).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
    if (day && day !== lastDay) { ol.append(el("li", { class: "day", text: day })); lastDay = day; }
    ol.append(msgItem(m, t));
  }
  $("#next-subject").textContent = nextSubject;
  $("#nd-body").value = "";
}

// pisahkan teks baru dari kutipan email sebelumnya ("Pada ... menulis:", "On ... wrote:", baris ">")
const QUOTE_RE = /^(On\\s.+wrote:|Pada\\s.+menulis:|Le\\s.+a écrit\\s?:|Am\\s.+schrieb.+:|-{2,}\\s*(Original Message|Pesan Asli)\\s*-{2,}|From:\\s.+|Dari:\\s.+|>.*)$/im;
function splitQuote(body) {
  const lines = String(body || "").split("\\n");
  for (let i = 1; i < lines.length; i++) {
    // "On ... wrote:" kadang terpotong dua baris
    const two = lines[i] + " " + (lines[i + 1] || "");
    if (QUOTE_RE.test(lines[i]) || /^(On\\s.+wrote:|Pada\\s.+menulis:)$/i.test(two.trim())) {
      const main = lines.slice(0, i).join("\\n").trim();
      if (main) return [main, lines.slice(i).join("\\n").trim()];
    }
  }
  return [String(body || "").trim(), ""];
}

function msgItem(m, t) {
  const isDraft = m.status === "draft" || m.status === "failed";
  const who = m.direction === "in" ? (m.from_addr === t.email && t.name ? t.name : m.from_addr || t.email) : "FATE Studio";
  const note = m.direction === "in" ? "" :
    m.status === "sent" ? "terkirim" + (m.author ? " · " + m.author : "") :
    m.status === "failed" ? "gagal terkirim" : m.status === "sending" ? "sedang dikirim" : "draf" + (m.author ? " · " + m.author : "");
  const when = m.sent_at || m.created_at;
  const li = el("li", { class: "msg " + (m.direction === "in" ? "in" : "out") + " " + m.status },
    el("header", {}, el("span", {}, el("span", { class: "who", text: who }), note ? " · " + note : ""),
      el("time", { datetime: when, text: when ? new Date(when).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "" })));
  if (m.subject && !isDraft) li.append(el("p", { class: "subj", text: m.subject }));
  if (m.attachments) {
    try { li.append(el("p", { class: "muted", text: "Lampiran: " + JSON.parse(m.attachments).map((a) => a.filename).join(", ") })); } catch {}
  }
  if (m.error) li.append(el("p", { class: "err", text: m.error }));
  if (!isDraft) {
    const [main, quoted] = m.direction === "in" ? splitQuote(m.body) : [m.body, ""];
    li.append(el("pre", { class: "body", text: main }));
    if (quoted) li.append(el("details", {}, el("summary", { text: "Tampilkan kutipan" }), el("pre", { text: quoted })));
    return li;
  }

  const ta = el("textarea", { rows: "8", maxlength: "10000", "aria-label": "Isi draf" }); ta.value = m.body;
  li.append(el("p", { class: "subj", text: "Subjek: " + nextSubject }), ta, el("div", { class: "actions" },
    el("button", { type: "button", class: "primary", text: "Kirim…", onclick: (e) => onSend(m, ta, e.currentTarget) }),
    el("button", { type: "button", text: "Simpan perubahan", onclick: (e) => onSaveDraft(m, ta, e.currentTarget) }),
    el("button", { type: "button", class: "danger", text: "Hapus draf", onclick: (e) => onDeleteDraft(m, e.currentTarget) })));
  return li;
}

async function busy(btn, fn) {
  btn.disabled = true;
  try { await fn(); } catch (e) { toast("Gagal: " + e.message); } finally { btn.disabled = false; }
}
const reload = () => loadTicket(current.id);

function onStatus(e) {
  const s = e.target.value;
  busy(e.target, async () => { await api("tickets/" + current.id + "/status", { method: "POST", body: { status: s } }); toast("Status: " + STATUS[s]); });
}
function onNewDraft(e) {
  e.preventDefault();
  const btn = e.submitter;
  busy(btn, async () => { await api("tickets/" + current.id + "/drafts", { method: "POST", body: { body: $("#nd-body").value } }); toast("Draf disimpan."); await reload(); });
}
function onSaveDraft(m, ta, btn) {
  busy(btn, async () => { await api("messages/" + m.id, { method: "PUT", body: { body: ta.value } }); toast("Draf diperbarui."); await reload(); });
}
function onDeleteDraft(m, btn) {
  busy(btn, async () => { await api("messages/" + m.id, { method: "DELETE", body: {} }); toast("Draf dihapus."); await reload(); });
}
function onSend(m, ta, btn) {
  const dlg = $("#confirm");
  $("#confirm-to").textContent = "Ke " + (current.name ? current.name + " <" + current.email + ">" : current.email) +
    " dari " + ((APPS[current.app] || {}).email || "") + ".";
  $("#confirm-subject").textContent = "Subjek: " + nextSubject;
  $("#confirm-body").textContent = ta.value;
  dlg.returnValue = "";
  dlg.addEventListener("close", () => {
    const ok = dlg.returnValue === "send"; dlg.returnValue = "";
    if (!ok) return;
    busy(btn, async () => {
      try {
        if (ta.value !== m.body) await api("messages/" + m.id, { method: "PUT", body: { body: ta.value } });
        await api("messages/" + m.id + "/send", { method: "POST", body: {} });
        toast("Balasan terkirim.");
      } finally { await reload(); }
    }).then(() => {}, () => {});
  }, { once: true });
  dlg.showModal();
}

boot();
`;
