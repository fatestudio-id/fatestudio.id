// Aset halaman monitor /admin (disajikan Worker; CSP tanpa inline, jadi CSS dan JS terpisah).
// Semua data tiket ditulis lewat textContent, tidak pernah sebagai HTML.
// Desain: model A (daftar tabel + percakapan kartu email), tema terang/gelap mengikuti perangkat.

const LOGO = `<svg class="logo" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false"><rect width="1024" height="1024" rx="220" fill="#005EBB"/><g fill="#fff" transform="translate(550 541) scale(1.12) translate(-550 -541)"><path d="M385.8 265.4Q391.3 257 401.3 257L800 257Q810 257 804.5 265.4L724.2 388.6Q718.7 397 708.7 397L310 397Q300 397 305.5 388.6Z"/><path d="M525.8 453.4Q531.3 445 541.3 445L881 445Q891 445 885.5 453.4L805.2 576.6Q799.7 585 789.7 585L450 585Q440 585 445.5 576.6Z"/><path d="M403.2 641.4Q408.7 633 418.7 633L567 633Q577 633 571.5 641.4L456.6 817.6Q451.2 826 441.2 826L292.9 826Q282.9 826 288.3 817.6Z"/></g></svg>`;

export const PAGE_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>Monitor Dukungan · FATE Studio</title>
<link rel="stylesheet" href="/admin/app.css">
<script src="/admin/app.js" defer></script>
</head>
<body>
<div id="view-list" class="app" hidden>
  <aside class="side">
    <div class="brand">${LOGO}<p>Dukungan<span>FATE Studio</span></p></div>
    <fieldset class="status-nav">
      <legend>Status</legend>
      <label><input type="radio" name="status" value="baru" checked><span>Perlu dibalas</span><b data-count="baru"></b></label>
      <label><input type="radio" name="status" value="dibalas"><span>Dibalas</span><b data-count="dibalas"></b></label>
      <label><input type="radio" name="status" value="selesai"><span>Selesai</span><b data-count="selesai"></b></label>
      <label><input type="radio" name="status" value="spam"><span>Spam</span><b data-count="spam"></b></label>
      <label><input type="radio" name="status" value=""><span>Semua</span><b data-count=""></b></label>
    </fieldset>
    <div class="field">
      <label for="f-app">Aplikasi</label>
      <select id="f-app"><option value="">Semua aplikasi</option></select>
    </div>
    <p class="me">Masuk sebagai<span id="me"></span><span class="live-state" data-live="off">Menghubungkan…</span></p>
  </aside>
  <main class="list-main">
    <header class="hdr">
      <div class="hdr-text"><h1 id="l-title">Perlu dibalas</h1><p id="l-sub" class="mut" role="status"></p></div>
      <div class="srch">
        <label class="vh" for="f-q">Cari tiket</label>
        <input id="f-q" type="search" placeholder="Cari nomor tiket, email, atau subjek" autocomplete="off">
      </div>
    </header>
    <div id="l-error" class="alert" role="alert" hidden>
      <p><strong>Daftar tiket tidak bisa dimuat.</strong> <span id="l-error-msg"></span> Tiket tetap aman tersimpan; coba muat lagi sebentar lagi.</p>
      <button type="button" id="l-retry" class="btn ghost-bad">Muat ulang</button>
    </div>
    <section id="l-body" aria-label="Daftar tiket"></section>
  </main>
</div>

<div id="view-ticket" class="tview" hidden>
  <div class="topbar">${LOGO}<a id="back" href="#/">&larr; Perlu dibalas</a><span class="live-state" data-live="off">Menghubungkan…</span><span id="me2" class="mut"></span></div>
  <header class="t-hd"><h1 id="t-subject"></h1><p id="t-meta" class="mut"></p></header>
  <div id="t-error" class="alert t-alert" role="alert" hidden>
    <p><strong>Tiket tidak bisa dimuat.</strong> <span id="t-error-msg"></span></p>
    <button type="button" id="t-retry" class="btn ghost-bad">Muat ulang</button>
  </div>
  <div id="t-wrap" class="t-wrap">
    <div class="t-main">
      <ol id="thread" class="thread" aria-label="Utas email"></ol>
      <div id="composers" class="composers"></div>
    </div>
    <aside class="panel" aria-label="Detail tiket">
      <div class="field">
        <label for="t-status">Status</label>
        <select id="t-status">
          <option value="baru">Perlu dibalas</option>
          <option value="dibalas">Dibalas</option>
          <option value="selesai">Selesai</option>
          <option value="spam">Spam</option>
        </select>
      </div>
      <dl id="t-info" class="info"></dl>
    </aside>
  </div>
</div>

<p id="toast" class="toast" role="status"></p>

<dialog id="confirm" aria-labelledby="confirm-title">
  <h1 id="confirm-title">Kirim balasan?</h1>
  <dl class="kv">
    <dt>Kepada</dt><dd id="confirm-to"></dd>
    <dt>Dari</dt><dd id="confirm-from"></dd>
    <dt>Subjek</dt><dd id="confirm-subject"></dd>
  </dl>
  <pre id="confirm-body" class="body preview"></pre>
  <p class="mut small">Email langsung terkirim dan tidak bisa ditarik kembali.</p>
  <form method="dialog" class="actions end">
    <button value="cancel" class="btn" autofocus>Batal</button>
    <button value="send" class="btn pri">Kirim sekarang</button>
  </form>
</dialog>
</body>
</html>`;

export const PAGE_CSS = `
@font-face { font-family: "Plus Jakarta Sans"; src: url("https://fatestudio.id/fonts/plus-jakarta-sans.woff2") format("woff2");
  font-weight: 200 800; font-style: normal; font-display: swap; }
:root { --bg:#F4F6FA; --sf:#FFFFFF; --sf2:#F7F9FC; --ln:#E1E6EE; --ink:#0F1A2B; --mut:#5A6678; --acc:#1D5FD1; --acc-ink:#FFFFFF;
  --acc-t:#E8F0FE; --acc-tx:#1D5FD1; --ok-bg:#E4F5EC; --ok:#17663C; --bad-bg:#FEECEB; --bad:#B42318; --sel:#EEF4FF; --sk:#E6EBF2;
  --scrim:rgba(15,26,43,.45); color-scheme: light dark; accent-color: var(--acc); }
@media (prefers-color-scheme: dark) {
  :root { --bg:#000000; --sf:#0A0A0A; --sf2:#050505; --ln:#262626; --ink:#EDEDED; --mut:#A3A3A3; --acc:#4D9DFF; --acc-ink:#000000;
    --acc-t:#1A1A1A; --acc-tx:#7DB5FF; --ok-bg:#0B1F14; --ok:#5FD39A; --bad-bg:#24100F; --bad:#FF8A80; --sel:#161616; --sk:#1C1C1C;
    --scrim:rgba(0,0,0,.7); }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.55 "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
a { color: var(--acc-tx); }
:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
h1, h2 { overflow-wrap: anywhere; }
.vh { position:absolute !important; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0; }
.mut { color: var(--mut); }
.small { font-size: 13px; }
.logo { width:32px; height:32px; flex:none; }
select, input[type=search], textarea { font: inherit; font-size: 16px; color: var(--ink); background: var(--sf); border:1px solid var(--ln);
  border-radius:8px; min-height:44px; }
select { padding: 0 10px; }
.btn { font: inherit; font-size: 15px; font-weight: 600; min-height: 44px; padding: 0 18px; border-radius: 8px; border: 1px solid var(--ln);
  background: var(--sf); color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; }
.btn.pri { background: var(--acc); border-color: var(--acc); color: var(--acc-ink); }
.btn.del { border-color: transparent; background: transparent; color: var(--bad); }
.btn.ghost-bad { border-color: currentColor; background: transparent; color: var(--bad); }
.btn.link { border-color: transparent; background: transparent; color: var(--acc-tx); }
.btn:disabled { opacity: .7; cursor: progress; }
.spin { width:16px; height:16px; border-radius:50%; border:2px solid currentColor; border-right-color:transparent; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.alert { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:14px 16px; border-radius:10px; background:var(--bad-bg); color:var(--bad); }
.alert p { margin:0; flex:1 1 220px; }

/* ---- daftar */
.app { display:flex; min-height:100vh; min-height:100dvh; }
.side { width:248px; flex:none; padding:20px 14px; border-right:1px solid var(--ln); background:var(--sf); display:flex; flex-direction:column; gap:24px;
  position:sticky; top:0; height:100vh; height:100dvh; overflow:auto; }
.brand { display:flex; align-items:center; gap:10px; padding:0 6px; }
.brand p { margin:0; font-weight:700; font-size:15px; line-height:1.2; }
.brand span { display:block; font-weight:500; color:var(--mut); font-size:13px; }
.status-nav { border:0; margin:0; padding:0; display:flex; flex-direction:column; gap:2px; min-width:0; }
.status-nav legend { font-size:13px; font-weight:600; color:var(--mut); padding:0 10px 6px; }
.status-nav label { display:flex; justify-content:space-between; align-items:center; gap:8px; min-height:40px; padding:0 10px; border-radius:8px; cursor:pointer; }
.status-nav input { position:absolute; opacity:0; pointer-events:none; }
.status-nav b { font-weight:400; color:var(--mut); font-variant-numeric: tabular-nums; }
.status-nav label:hover { background: var(--sel); }
.status-nav label:has(input:checked) { background:var(--acc-t); color:var(--acc-tx); font-weight:600; }
.status-nav label:has(input:checked) b { color:var(--acc-tx); font-weight:600; }
.status-nav label:has(input:focus-visible) { outline:2px solid var(--acc); outline-offset:2px; }
.field { display:flex; flex-direction:column; gap:6px; }
.side .field { padding:0 10px; }
.field label { font-size:13px; font-weight:600; color:var(--mut); }
.panel .field label { font-size:14px; color:var(--ink); }
.me { margin:auto 0 0; padding:0 10px; font-size:13px; color:var(--mut); overflow-wrap:anywhere; }
.me span { display:block; color:var(--ink); }
.list-main { flex:1; min-width:0; display:flex; flex-direction:column; }
.hdr { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:24px 32px 16px; }
.hdr-text { flex:1; min-width:200px; }
.hdr h1 { margin:0; font-size:24px; line-height:1.25; }
.hdr p { margin:2px 0 0; font-size:13px; min-height:1.5em; }
.srch { width:340px; max-width:100%; }
.srch input { width:100%; padding:0 14px; }
.list-main > .alert { margin:0 32px 16px; }
#l-body { padding:0 32px 32px; }
.box { background:var(--sf); border:1px solid var(--ln); border-radius:10px; }
.t { width:100%; border-collapse:separate; border-spacing:0; font-size:14px; }
.t th { text-align:left; font-size:13px; font-weight:600; color:var(--mut); padding:12px 14px; border-bottom:1px solid var(--ln); white-space:nowrap; }
.t td { padding:12px 14px; border-bottom:1px solid var(--ln); vertical-align:top; overflow-wrap:anywhere; }
.t tbody tr:last-child td { border-bottom:0; }
.t tbody tr:hover td { background:var(--sel); }
.t .id { color:var(--mut); font-variant-numeric:tabular-nums; white-space:nowrap; overflow-wrap:normal; }
.t .subj { color:var(--ink); font-weight:600; text-decoration:none; }
.t .subj:hover { text-decoration:underline; }
.t .sub, .card .sub { display:block; font-size:13px; color:var(--mut); }
.t .when { white-space:nowrap; overflow-wrap:normal; }
.chip { display:inline-block; padding:2px 10px; border-radius:999px; background:var(--acc-t); color:var(--acc-tx); font-size:13px; font-weight:600; white-space:nowrap; }
.chip.bad { background:var(--bad-bg); color:var(--bad); }
.cards { list-style:none; margin:0; padding:0; display:none; }
.cards li + li { margin-top:10px; }
.card { display:flex; flex-direction:column; gap:4px; padding:14px 16px; background:var(--sf); border:1px solid var(--ln); border-radius:10px; color:var(--ink); text-decoration:none; }
.card .top { display:flex; justify-content:space-between; gap:8px; font-size:13px; color:var(--mut); }
.card .top span:last-child { white-space:nowrap; }
.card .s { font-weight:600; font-size:15px; overflow-wrap:anywhere; }
.card .bottom { display:flex; flex-wrap:wrap; gap:6px; align-items:center; font-size:13px; color:var(--mut); }
.foot { margin:12px 0 0; font-size:13px; }
.empty { padding:48px 24px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:8px; }
.empty h2 { margin:0; font-size:18px; }
.empty p { margin:0; max-width:52ch; color:var(--mut); }
.empty .actions { justify-content:center; margin-top:8px; }
.sk-row { display:flex; gap:16px; align-items:center; padding:14px; border-bottom:1px solid var(--ln); }
.sk-row:last-child { border-bottom:0; }
.sk { background:var(--sk); border-radius:6px; height:14px; animation: pulse 1s ease-in-out infinite alternate; }
@keyframes pulse { from { opacity:.55; } to { opacity:1; } }

/* ---- percakapan */
.topbar { display:flex; align-items:center; gap:12px; padding:6px 24px; background:var(--sf); border-bottom:1px solid var(--ln); position:sticky; top:0; z-index:2; }
.topbar .logo { width:28px; height:28px; }
.topbar a { display:inline-flex; align-items:center; min-height:44px; font-weight:600; text-decoration:none; }
.topbar #me2 { margin-left:auto; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
.t-hd { padding:24px 32px 8px; max-width:1240px; margin:0 auto; }
.t-hd h1 { margin:0; font-size:26px; line-height:1.25; }
.t-hd p { margin:4px 0 0; font-size:14px; }
.t-alert { max-width:1176px; margin:8px auto 0; }
.t-wrap { display:flex; flex-wrap:wrap; gap:24px; padding:16px 32px 48px; max-width:1240px; margin:0 auto; }
.t-main { flex:999 1 560px; min-width:0; display:flex; flex-direction:column; gap:16px; }
.thread { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:16px; }
.mail { background:var(--sf); border:1px solid var(--ln); border-radius:12px; overflow:hidden; }
.mail.out { background:var(--acc-t); }
.mail > header { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 16px; padding:14px 18px; border-bottom:1px solid var(--ln); }
.mail .who { font-weight:700; overflow-wrap:anywhere; }
.mail .who span { font-weight:400; color:var(--mut); font-size:14px; }
.mail .route { font-size:13px; color:var(--mut); overflow-wrap:anywhere; }
.mail .stamp { text-align:right; font-size:13px; color:var(--mut); }
.mail .tag { font-weight:600; }
.mail.out .tag { color:var(--acc-tx); }
.mail .content { padding:14px 18px 18px; display:flex; flex-direction:column; gap:12px; }
.mail .msubj { font-size:14px; color:var(--mut); overflow-wrap:anywhere; }
.mail .msubj b { color:var(--ink); font-weight:600; }
.body { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font:inherit; max-width:72ch; }
.att { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:10px 12px; border:1px solid var(--ln); border-radius:8px; background:var(--sf2); font-size:14px; }
.att ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:2px; flex:1 1 auto; min-width:0; }
.att li b { font-weight:600; overflow-wrap:anywhere; }
.att p { margin:0; flex-basis:100%; color:var(--mut); }
.att svg { flex:none; align-self:flex-start; margin-top:2px; }
.mail details { font-size:14px; color:var(--mut); }
.mail summary { cursor:pointer; min-height:32px; line-height:32px; }
.mail details .body { margin-top:6px; }
.compose { background:var(--sf); border:1px solid var(--ln); border-radius:12px; padding:18px; display:flex; flex-direction:column; gap:12px; }
.compose.draft { border-color:var(--acc); }
.compose.failed { border-color:var(--bad); }
.compose .c-hd { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 12px; align-items:baseline; }
.compose h2 { margin:0; font-size:18px; }
.compose .c-hd span { font-size:13px; color:var(--mut); }
.kv { margin:0; display:grid; grid-template-columns:max-content minmax(0,1fr); gap:2px 12px; font-size:14px; }
.kv dt { color:var(--mut); }
.kv dd { margin:0; overflow-wrap:anywhere; }
.compose > label { font-weight:600; font-size:14px; }
.compose textarea { width:100%; line-height:1.55; field-sizing:content; min-height:180px; max-height:70vh; padding:12px 14px; background:var(--bg); resize:vertical; }
.compose .alert { font-size:14px; padding:12px 14px; border-radius:8px; }
.actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.actions .push { margin-left:auto; }
.actions.end { justify-content:flex-end; }
.panel { flex:1 1 280px; max-width:100%; align-self:flex-start; background:var(--sf); border:1px solid var(--ln); border-radius:12px; padding:18px;
  display:flex; flex-direction:column; gap:14px; position:sticky; top:76px; }
.info { margin:0; display:flex; flex-direction:column; gap:10px; font-size:14px; }
.info dt { color:var(--mut); }
.info dd { margin:0; overflow-wrap:anywhere; }
.info .bad { color:var(--bad); }
.toast { position:fixed; left:50%; top:72px; translate:-50% 0; z-index:5; margin:0; max-width:calc(100% - 32px); padding:12px 18px; border-radius:10px;
  background:var(--ok-bg); color:var(--ok); border:1px solid var(--ok); font-weight:600; font-size:14px; box-shadow:0 8px 24px rgba(0,0,0,.15); visibility:hidden; }
.toast.bad { background:var(--bad-bg); color:var(--bad); border-color:var(--bad); }
.toast.show { visibility:visible; }
dialog { width:min(560px, calc(100% - 32px)); background:var(--sf); color:var(--ink); border:1px solid var(--ln); border-radius:14px; padding:22px;
  box-shadow:0 24px 60px rgba(0,0,0,.25); }
dialog[open] { display:flex; flex-direction:column; gap:14px; }
dialog h1 { margin:0; font-size:20px; line-height:1.3; }
dialog p { margin:0; }
dialog:modal { overscroll-behavior: contain; }
dialog::backdrop { background:var(--scrim); }
.preview { max-height:min(220px, 40vh); overflow:auto; padding:12px; border-radius:8px; background:var(--bg); font-size:14px; max-width:none; }

.boot-err { margin:24px; }
.sk.w1 { width:120px; } .sk.w2 { flex:1; } .sk.w3 { width:80px; }
.w15 { width:15%; } .w30 { width:30%; } .w12 { width:12%; } .w18 { width:18%; } .w8 { width:8%; } .w9 { width:9%; }
.hd-l { min-width:0; }
.hint { margin:0; }
.btn.send { min-width:178px; }

.live-state { display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--mut); }
.live-state::before { content:""; width:8px; height:8px; border-radius:50%; background:var(--mut); flex:none; }
.live-state[data-live="on"]::before { background:var(--ok); }
.live-state[data-live="off"]::before { background:var(--bad); }
.me .live-state { display:flex; margin-top:6px; }
.topbar .live-state { margin-left:auto; white-space:nowrap; }
.topbar .live-state + #me2 { margin-left:12px; }
@media (max-width: 760px) {
  .app { display:block; }
  .side { position:static; width:auto; height:auto; border-right:0; border-bottom:1px solid var(--ln); padding:12px 16px; gap:12px; display:grid;
    grid-template-columns:1fr auto; align-items:center; }
  .brand { padding:0; }
  .brand .logo { width:28px; height:28px; }
  .brand span { display:none; }
  .me { grid-column:2; grid-row:1; margin:0; padding:0; text-align:right; }
  .me { font-size:0; }
  .me span { font-size:13px; color:var(--mut); }
  .me .live-state { margin-top:2px; justify-content:flex-end; }
  .topbar .live-state { font-size:0; gap:0; }
  .status-nav { grid-column:1 / -1; flex-direction:row; flex-wrap:wrap; gap:8px; }
  .status-nav legend { padding:0 0 6px; }
  .status-nav label { border:1px solid var(--ln); border-radius:999px; padding:0 14px; justify-content:flex-start; }
  .status-nav label:has(input:checked) { background:var(--acc); border-color:var(--acc); color:var(--acc-ink); }
  .status-nav label:has(input:checked) b { color:var(--acc-ink); }
  .side .field { grid-column:1 / -1; padding:0; }
  .hdr { padding:16px 16px 12px; }
  .srch { width:100%; }
  .list-main > .alert { margin:0 16px 16px; }
  #l-body { padding:0 16px 24px; }
  .box.desk { display:none; }
  .cards { display:block; }
  .topbar { padding:6px 16px; }
  .t-hd { padding:16px 16px 4px; }
  .t-hd h1 { font-size:22px; }
  .t-alert { margin:8px 16px 0; }
  .t-wrap { padding:12px 16px 32px; gap:16px; }
  .panel { order:-1; position:static; }
  .mail > header, .mail .content { padding-left:14px; padding-right:14px; }
  .compose { padding:14px; }
}
@media (prefers-reduced-motion: reduce) {
  .sk { animation:none; }
  .spin { animation:none; border-right-color:currentColor; opacity:.6; }
}
`;

export const PAGE_JS = `
"use strict";
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids) if (c != null && c !== false) n.append(c);
  return n;
};
const STATUS = { baru: "Perlu dibalas", dibalas: "Dibalas", selesai: "Selesai", spam: "Spam", "": "Semua tiket" };
let APPS = {};
let ME = "";
let current = null;
let nextSubject = "";
let listSeq = 0;

async function api(path, opts = {}) {
  let r;
  try {
    r = await fetch("/admin/api/" + path, {
      ...opts,
      headers: opts.body ? { "content-type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
    });
  } catch { throw Object.assign(new Error("Tidak ada koneksi ke server dukungan."), { status: 0 }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.detail || d.error || "HTTP " + r.status), { status: r.status });
  return d;
}

// ---- waktu (zona waktu perangkat)
const pad = (n) => String(n).padStart(2, "0");
const hm = (d) => pad(d.getHours()) + "." + pad(d.getMinutes());
const sameDay = (a, b) => a.toDateString() === b.toDateString();
function shortWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return hm(d);
  if (sameDay(d, y)) return "Kemarin";
  const o = { day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) o.year = "numeric";
  return d.toLocaleDateString("id-ID", o);
}
const longWhen = (iso) => iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) + " " + hm(new Date(iso)) : "";

const appLabel = (k) => (APPS[k] || {}).label || k;
const appEmail = (k) => (APPS[k] || {}).email || "";
const fromName = (k) => k === "zenoir" ? "Zenoir Guard Support" : "FATE Studio Support";
const person = (t) => t.name ? t.name + " <" + t.email + ">" : t.email;
const sizeText = (b) => !b ? "" : b < 1024 ? b + " B" : b < 1048576 ? Math.round(b / 1024) + " KB" : (b / 1048576).toFixed(1).replace(".", ",") + " MB";

function toast(msg, bad) {
  const t = $("#toast"); t.textContent = msg; t.classList.toggle("bad", !!bad); t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), bad ? 8000 : 5000);
}

async function boot() {
  try {
    const me = await api("me");
    APPS = me.apps; ME = me.email;
    $("#me").textContent = ME; $("#me2").textContent = ME;
    for (const [k, a] of Object.entries(APPS)) $("#f-app").append(el("option", { value: k, text: a.label }));
  } catch (e) {
    document.body.replaceChildren(el("p", { class: "alert boot-err", role: "alert" }, "Monitor tidak bisa dimuat: " + e.message + ". Muat ulang halaman ini."));
    return;
  }
  for (const r of document.querySelectorAll("input[name=status]")) r.addEventListener("change", loadList);
  $("#f-app").addEventListener("change", loadList);
  let deb; $("#f-q").addEventListener("input", () => { clearTimeout(deb); deb = setTimeout(loadList, 300); });
  $("#l-retry").addEventListener("click", loadList);
  $("#t-retry").addEventListener("click", () => current ? loadTicket(current.id) : route());
  $("#t-status").addEventListener("change", onStatus);
  addEventListener("hashchange", route);
  route();
  connectLive();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (!ws || ws.readyState > 1) { liveRetry = 0; connectLive(); }
    refreshView();
  });
}

// ---- kabar langsung (WebSocket ke Durable Object). Saat tab disembunyikan atau koneksi putus,
// halaman memuat ulang data begitu terlihat/tersambung lagi, jadi tidak ada pesan yang terlewat.
let ws = null, liveRetry = 0, liveTimer = 0, pingTimer = 0, liveEver = false;
function setLive(state, text) {
  for (const n of document.querySelectorAll(".live-state")) { n.dataset.live = state; n.textContent = text; n.title = text; }
}
function connectLive() {
  if (ws && ws.readyState <= 1) return;
  clearTimeout(liveTimer);
  setLive("off", "Menghubungkan…");
  try { ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/admin/api/live"); }
  catch { scheduleLive(); return; }
  ws.onopen = () => {
    liveRetry = 0; setLive("on", "Pembaruan langsung aktif");
    clearInterval(pingTimer); pingTimer = setInterval(() => { if (ws && ws.readyState === 1) ws.send("ping"); }, 30000);
    if (liveEver) refreshView();
    liveEver = true;
  };
  ws.onmessage = (e) => {
    if (e.data === "pong") return;
    let ev; try { ev = JSON.parse(e.data); } catch { return; }
    if (ev && ev.type === "ticket") onLive(ev);
  };
  ws.onclose = () => { clearInterval(pingTimer); setLive("off", "Pembaruan langsung terputus, mencoba lagi…"); scheduleLive(); };
}
function scheduleLive() {
  clearTimeout(liveTimer);
  if (document.hidden) return;
  liveTimer = setTimeout(connectLive, Math.min(30000, 1000 * 2 ** liveRetry++));
}
const ticketOpen = () => !$("#view-ticket").hidden && current;
function refreshView() {
  if (ticketOpen()) liveReloadTicket(); else if (!$("#view-list").hidden) loadList();
}
function onLive(ev) {
  if (!ev.auto) toast((ev.kind === "new" ? "Tiket baru dari " : "Pesan baru dari ") + ev.from + ": " + ev.subject);
  if (ticketOpen()) { if (current.id === ev.id) liveReloadTicket(); }
  else if (!$("#view-list").hidden) loadList();
}
// muat ulang tiket yang sedang dibuka tanpa menghapus balasan yang sedang diketik
async function liveReloadTicket() {
  try {
    const d = await api("tickets/" + encodeURIComponent(current.id));
    current = d.ticket; nextSubject = d.next_subject || "";
    renderTicket(d, { keepComposers: composersDirty() });
  } catch {}
}
function composersDirty() {
  return [...document.querySelectorAll("#composers textarea")].some((t) => t.value !== t.dataset.orig || document.activeElement === t);
}

function route() {
  const m = location.hash.match(/^#\\/(FS-[\\w-]+)$/);
  $("#view-list").hidden = !!m; $("#view-ticket").hidden = !m;
  if (m) loadTicket(m[1]); else { document.title = "Monitor Dukungan · FATE Studio"; loadList(); }
}

// ---- daftar tiket
const statusVal = () => document.querySelector("input[name=status]:checked").value;
function setStatusFilter(v) { const r = document.querySelector("input[name=status][value='" + v + "']"); if (r) r.checked = true; }

async function loadList() {
  const seq = ++listSeq;
  const st = statusVal(), app = $("#f-app").value, q = $("#f-q").value.trim();
  const p = new URLSearchParams();
  if (st) p.set("status", st);
  if (app) p.set("app", app);
  if (q.length >= 2) p.set("q", q);
  $("#l-title").textContent = STATUS[st];
  $("#back").textContent = "\\u2190 " + STATUS[st];
  $("#l-sub").textContent = "Memuat…";
  $("#l-error").hidden = true;
  const body = $("#l-body");
  body.setAttribute("aria-busy", "true");
  if (!body.firstChild || body.dataset.kind !== "list") renderSkeleton(body);
  try {
    const d = await api("tickets?" + p);
    if (seq !== listSeq) return;
    let total = 0;
    for (const [k, n] of Object.entries(d.counts)) total += n;
    for (const b of document.querySelectorAll("[data-count]")) b.textContent = b.dataset.count ? (d.counts[b.dataset.count] || 0) : total;
    renderList(body, d.tickets, { st, app, q: q.length >= 2 ? q : "" });
  } catch (e) {
    if (seq !== listSeq) return;
    $("#l-sub").textContent = "Belum bisa dimuat";
    $("#l-error-msg").textContent = e.status ? "Server dukungan menjawab " + (e.status >= 500 ? "galat (HTTP " + e.status + ")." : e.message + ".") : e.message;
    $("#l-error").hidden = false;
    body.replaceChildren(); body.dataset.kind = "";
  } finally { if (seq === listSeq) body.removeAttribute("aria-busy"); }
}

function renderSkeleton(body) {
  const box = el("div", { class: "box", "aria-hidden": "true" });
  for (let i = 0; i < 6; i++) box.append(el("div", { class: "sk-row" }, el("div", { class: "sk w1" }), el("div", { class: "sk w2" }), el("div", { class: "sk w3" })));
  body.replaceChildren(box); body.dataset.kind = "skeleton";
}

function draftChip(t) {
  if (t.drafts) return el("span", { class: "chip", text: t.drafts > 1 ? t.drafts + " draf" : "Draf siap" });
  return null;
}

function renderList(body, tickets, f) {
  const n = tickets.length;
  if (!n) {
    body.dataset.kind = "empty";
    $("#l-sub").textContent = f.q ? "0 tiket cocok" : f.st === "baru" ? "Semua tiket sudah dibalas" : "0 tiket";
    const box = el("div", { class: "box empty" });
    if (f.q) {
      box.append(el("h2", { text: "Tidak ada tiket yang cocok dengan \\u201c" + f.q + "\\u201d" }),
        el("p", { text: "Pencarian hanya di status " + STATUS[f.st] + (f.app ? " dan aplikasi " + appLabel(f.app) : " dan semua aplikasi") + ". Pencarian mencocokkan nomor tiket, email, dan subjek." }),
        el("div", { class: "actions" },
          el("button", { type: "button", class: "btn", text: "Hapus pencarian", onclick: () => { $("#f-q").value = ""; loadList(); $("#f-q").focus(); } }),
          f.st || f.app ? el("button", { type: "button", class: "btn link", text: "Cari di semua status dan aplikasi", onclick: () => { setStatusFilter(""); $("#f-app").value = ""; loadList(); } }) : null));
    } else if (f.st === "baru") {
      box.append(el("h2", { text: "Tidak ada tiket yang perlu dibalas" }),
        el("p", { text: "Pertanyaan baru dari form fatestudio.id/support dan email support@ atau support-zenoir@ akan muncul di sini, begitu juga balasan pengguna pada tiket lama." }),
        el("div", { class: "actions" }, el("button", { type: "button", class: "btn", text: "Lihat semua tiket", onclick: () => { setStatusFilter(""); loadList(); } })));
    } else {
      box.append(el("h2", { text: f.st ? "Belum ada tiket berstatus " + STATUS[f.st] : "Belum ada tiket" }),
        el("p", { text: f.app ? "Filter aplikasi: " + appLabel(f.app) + "." : "Tiket dari form dan email dukungan akan muncul di sini." }));
    }
    body.replaceChildren(box);
    return;
  }
  body.dataset.kind = "list";
  $("#l-sub").textContent = n + " tiket" + (f.st === "baru" ? " menunggu balasan" : "") + (n >= 100 ? " (100 terbaru)" : "");
  const tbody = el("tbody");
  const cards = el("ul", { class: "cards" });
  for (const t of tickets) {
    const href = "#/" + t.id;
    const msgs = 1 + (t.replies || 0);
    const src = t.source === "email" ? "Email" : "Form";
    tbody.append(el("tr", {},
      el("td", { class: "id", text: t.id }),
      el("td", {}, el("a", { class: "subj", href, text: t.subject }), el("span", { class: "sub", text: msgs + " pesan" })),
      el("td", { text: appLabel(t.app) }),
      el("td", {}, t.name || t.email, t.name ? el("span", { class: "sub", text: t.email }) : null),
      el("td", { text: src }),
      el("td", {}, draftChip(t) || el("span", { class: "mut", text: "Belum ada" })),
      el("td", { class: "when" }, el("time", { datetime: t.updated_at, title: longWhen(t.updated_at), text: shortWhen(t.updated_at) }))));
    cards.append(el("li", {}, el("a", { class: "card", href },
      el("span", { class: "top" }, el("span", { text: (t.name || t.email) + " · " + appLabel(t.app) }), el("span", { text: shortWhen(t.updated_at) })),
      el("span", { class: "s", text: t.subject }),
      el("span", { class: "bottom" }, el("span", { text: t.id + " · " + src + " · " + msgs + " pesan" }), draftChip(t)))));
  }
  const head = el("tr", {});
  for (const [h, w] of [["Tiket", 15], ["Subjek", 30], ["Aplikasi", 12], ["Pengirim", 18], ["Sumber", 8], ["Draf", 9], ["Aktivitas", 8]])
    head.append(el("th", { scope: "col", class: "w" + w, text: h }));
  body.replaceChildren(
    el("div", { class: "box desk" }, el("table", { class: "t" }, el("caption", { class: "vh", text: STATUS[f.st] + ", paling baru di atas" }), el("thead", {}, head), tbody)),
    cards,
    el("p", { class: "foot mut", text: "Menampilkan " + n + " tiket, aktivitas terbaru di atas." }));
}

// ---- percakapan
async function loadTicket(id) {
  $("#t-error").hidden = true;
  if (!current || current.id !== id) {
    $("#t-subject").textContent = "Memuat…"; $("#t-meta").textContent = "";
    $("#thread").replaceChildren(); $("#composers").replaceChildren(); $("#t-info").replaceChildren();
    $("#t-wrap").hidden = true;
  }
  try {
    const d = await api("tickets/" + encodeURIComponent(id));
    current = d.ticket; nextSubject = d.next_subject || ""; renderTicket(d);
  } catch (e) {
    $("#t-subject").textContent = e.status === 404 ? "Tiket " + id + " tidak ditemukan" : "Tiket " + id;
    $("#t-error-msg").textContent = e.status === 404 ? "Nomor tiket ini tidak ada. Kembali ke daftar dan pilih tiket lain." : e.message + ".";
    $("#t-retry").hidden = e.status === 404;
    $("#t-error").hidden = false; $("#t-wrap").hidden = true;
  }
}

function renderTicket({ ticket: t, messages }, opts = {}) {
  document.title = t.subject + " · Monitor Dukungan";
  $("#t-wrap").hidden = false;
  const sent = messages.filter((m) => m.direction === "in" || m.status === "sent" || m.status === "sending");
  const drafts = messages.filter((m) => m.direction === "out" && (m.status === "draft" || m.status === "failed"));
  $("#t-subject").textContent = t.subject;
  $("#t-meta").textContent = [t.id, appLabel(t.app), "masuk lewat " + (t.source === "email" ? "email" : "form") + ", " + longWhen(t.created_at), (1 + sent.length) + " pesan"].join(" · ");
  $("#t-status").value = t.status;

  const info = $("#t-info"); info.replaceChildren();
  const row = (k, ...v) => info.append(el("div", {}, el("dt", { text: k }), el("dd", {}, ...v)));
  row("Pengirim", t.name || t.email, t.name ? el("br") : null, t.name ? t.email : null);
  row("Aplikasi", appLabel(t.app), el("br"), el("span", { class: "mut", text: appEmail(t.app) }));
  row("Sumber", t.source === "email" ? "Email ke " + appEmail(t.app).split("@")[0] + "@" : "Form fatestudio.id/support");
  if (t.app_version) row("Versi aplikasi", t.app_version);
  if (t.device) row("Perangkat", t.device);
  row("Bahasa balasan", t.lang === "en" ? "Inggris" : "Indonesia");
  row("Nomor tiket", t.id);
  if (t.source === "form" && !t.notified) row("Notifikasi ke Gmail", el("span", { class: "bad", text: "gagal: " + (t.notify_error || "-") }));

  const ol = $("#thread"); ol.replaceChildren();
  const first = { direction: "in", status: "received", from_addr: t.email, to_addr: t.source === "form" ? null : appEmail(t.app), created_at: t.created_at, body: t.message, subject: t.subject, form: t.source === "form" };
  for (const m of [first, ...sent]) ol.append(el("li", {}, mailCard(m, t)));

  if (opts.keepComposers) {
    // pengguna sedang mengetik: biarkan kotak balasan, cukup perbarui subjek berikutnya
    for (const n of document.querySelectorAll("#composers .c-subj")) n.textContent = nextSubject;
    return;
  }
  const box = $("#composers"); box.replaceChildren();
  if (drafts.length) for (const m of drafts) box.append(composer(t, m));
  else box.append(composer(t, null));
}

// pisahkan teks baru dari kutipan email sebelumnya ("Pada ... menulis:", "On ... wrote:", baris ">")
const QUOTE_RE = /^(On\\s.+wrote:|Pada\\s.+menulis:|Le\\s.+a écrit\\s?:|Am\\s.+schrieb.+:|-{2,}\\s*(Original Message|Pesan Asli)\\s*-{2,}|From:\\s.+|Dari:\\s.+|>.*)$/im;
function splitQuote(body) {
  const lines = String(body || "").split("\\n");
  for (let i = 1; i < lines.length; i++) {
    const two = lines[i] + " " + (lines[i + 1] || "");
    if (QUOTE_RE.test(lines[i]) || /^(On\\s.+wrote:|Pada\\s.+menulis:)$/i.test(two.trim())) {
      const main = lines.slice(0, i).join("\\n").trim();
      if (main) return [main, lines.slice(i).join("\\n").trim()];
    }
  }
  return [String(body || "").trim(), ""];
}

const CLIP = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5 12.6 21a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/></svg>';
function clipIcon() { const s = document.createElement("span"); s.innerHTML = CLIP; return s.firstChild; }

function mailCard(m, t) {
  const inbound = m.direction === "in";
  const when = m.sent_at || m.created_at;
  let who, addr, route, tag;
  if (inbound) {
    addr = m.from_addr || t.email;
    who = addr === t.email && t.name ? t.name : addr;
    if (who === addr) addr = "";
    route = m.form ? "lewat form fatestudio.id/support" : m.to_addr ? "kepada " + m.to_addr : "";
    tag = m.form ? "Form" : "Email masuk";
  } else {
    who = fromName(t.app); addr = m.from_addr || appEmail(t.app);
    route = "kepada " + (m.to_addr || t.email) + (m.author ? " · disetujui " + m.author : "");
    tag = m.status === "sending" ? "Sedang dikirim" : "Balasan terkirim";
  }
  const content = el("div", { class: "content" });
  if (m.subject) content.append(el("div", { class: "msubj" }, "Subjek: ", el("b", { text: m.subject })));
  const [main, quoted] = inbound && !m.form ? splitQuote(m.body) : [m.body || "", ""];
  content.append(el("pre", { class: "body", text: main }));
  if (m.attachments) {
    let list = [];
    try { list = JSON.parse(m.attachments); } catch {}
    if (list.length) {
      const ul = el("ul", {});
      for (const a of list) {
        const ext = (String(a.filename).match(/\\.([a-z0-9]{1,5})$/i) || [])[1];
        ul.append(el("li", {}, el("b", { text: a.filename }), " ", el("span", { class: "mut", text: [ext ? ext.toUpperCase() : a.mimeType, sizeText(a.size)].filter(Boolean).join(" · ") })));
      }
      content.append(el("div", { class: "att" }, clipIcon(), ul,
        el("p", { text: "Hanya nama file yang tercatat di monitor; file aslinya ada di email yang diteruskan ke Gmail." })));
    }
  }
  if (quoted) content.append(el("details", {}, el("summary", { text: "Tampilkan kutipan email sebelumnya" }), el("pre", { class: "body", text: quoted })));
  return el("article", { class: "mail " + (inbound ? "in" : "out") },
    el("header", {},
      el("div", { class: "hd-l" }, el("div", { class: "who" }, who, addr ? " " : null, addr ? el("span", { text: addr }) : null), route ? el("div", { class: "route", text: route }) : null),
      el("div", { class: "stamp" }, el("div", {}, el("time", { datetime: when, text: longWhen(when) })), el("div", { class: "tag", text: tag }))),
    content);
}

let composerSeq = 0;
function composer(t, m) {
  const k = ++composerSeq;
  const failed = m && m.status === "failed";
  const ids = { title: "c-title-" + k, body: "c-body-" + k, hint: "c-hint-" + k, err: "c-err-" + k };
  const ta = el("textarea", { id: ids.body, rows: "10", maxlength: "10000", "aria-describedby": ids.hint + (failed ? " " + ids.err : "") });
  ta.value = m ? m.body : ""; ta.dataset.orig = ta.value;
  const title = !m ? "Tulis balasan" : failed ? "Draf balasan · gagal terkirim" : m.author === "agent" ? "Draf balasan dari agent" : "Draf balasan";
  const meta = !m ? "Belum ada draf" : "Dibuat " + longWhen(m.created_at) + (m.author && m.author !== "agent" ? " oleh " + m.author : "") + " · belum terkirim";
  const sec = el("section", { class: "compose" + (m ? (failed ? " failed" : " draft") : ""), "aria-labelledby": ids.title },
    el("div", { class: "c-hd" }, el("h2", { id: ids.title, text: title }), el("span", { text: meta })),
    el("dl", { class: "kv" },
      el("dt", { text: "Kepada" }), el("dd", { text: person(t) }),
      el("dt", { text: "Dari" }), el("dd", { text: fromName(t.app) + " <" + appEmail(t.app) + ">" }),
      el("dt", { text: "Subjek" }), el("dd", { class: "c-subj", text: nextSubject })),
    el("label", { for: ids.body, text: "Isi balasan" }), ta,
    el("p", { id: ids.hint, class: "mut small hint", text: "Saat dikirim, nomor tiket dan kutipan pesan terakhir ditambahkan otomatis di bawah balasan." }));
  if (failed) sec.append(el("div", { id: ids.err, class: "alert", role: "alert" },
    el("p", {}, el("strong", { text: "Balasan belum terkirim." }), " " + (m.error ? m.error.replace(/[.\\s]*$/, ".") : "Penyebab tidak tercatat.") + " Draf tetap tersimpan; coba kirim lagi beberapa menit lagi.")));
  const actions = el("div", { class: "actions" });
  if (m) {
    const send = el("button", { type: "button", class: "btn pri send", text: failed ? "Coba kirim lagi…" : "Kirim balasan…" });
    const save = el("button", { type: "button", class: "btn", text: "Simpan perubahan" });
    const del = el("button", { type: "button", class: "btn del push", text: "Hapus draf" });
    const all = [send, save, del];
    send.addEventListener("click", () => onSend(m, ta, send, all));
    save.addEventListener("click", () => busy(all, ta, null, async () => { await api("messages/" + m.id, { method: "PUT", body: { body: ta.value } }); toast("Draf diperbarui."); await reload(); }));
    del.addEventListener("click", () => {
      if (!confirm("Hapus draf ini? Isinya tidak bisa dikembalikan.")) return;
      busy(all, ta, null, async () => { await api("messages/" + m.id, { method: "DELETE", body: {} }); toast("Draf dihapus."); await reload(); });
    });
    actions.append(...all);
  } else {
    const save = el("button", { type: "button", class: "btn pri", text: "Simpan sebagai draf" });
    save.addEventListener("click", () => {
      if (ta.value.trim().length < 2) { ta.focus(); toast("Tulis isi balasan dulu.", true); return; }
      busy([save], ta, null, async () => { await api("tickets/" + t.id + "/drafts", { method: "POST", body: { body: ta.value } }); toast("Draf disimpan."); await reload(); });
    });
    actions.append(save, el("span", { class: "mut small", text: "Draf bisa ditinjau dulu sebelum dikirim." }));
  }
  sec.append(actions);
  return sec;
}

const ERR = { body_required: "Isi balasan masih kosong", body_too_long: "Isi balasan lebih dari 10.000 karakter", not_draft: "Draf ini sudah berubah atau sudah terkirim; halaman dimuat ulang" };
async function busy(btns, ta, label, fn) {
  for (const b of btns) b.disabled = true;
  if (ta) ta.readOnly = true;
  let orig;
  if (label) { orig = label.btn.textContent; label.btn.setAttribute("aria-busy", "true"); label.btn.replaceChildren(el("span", { class: "spin", "aria-hidden": "true" }), label.text); }
  try { await fn(); }
  catch (e) {
    toast("Gagal: " + (ERR[e.message] || e.message) + ".", true);
    if (e.message === "not_draft") await reload();
  } finally {
    for (const b of btns) b.disabled = false;
    if (ta) ta.readOnly = false;
    if (label) { label.btn.removeAttribute("aria-busy"); label.btn.textContent = orig; }
  }
}
const reload = () => loadTicket(current.id);

function onStatus(e) {
  const sel = e.target, s = sel.value, prev = current.status;
  sel.disabled = true;
  api("tickets/" + current.id + "/status", { method: "POST", body: { status: s } })
    .then(() => { current.status = s; toast("Status tiket: " + STATUS[s] + "."); })
    .catch((err) => { sel.value = prev; toast("Status belum berubah: " + err.message + ".", true); })
    .finally(() => { sel.disabled = false; });
}

function onSend(m, ta, btn, all) {
  if (ta.value.trim().length < 2) { ta.focus(); toast("Isi balasan masih kosong.", true); return; }
  const dlg = $("#confirm");
  $("#confirm-title").textContent = "Kirim balasan ke " + (current.name || current.email) + "?";
  $("#confirm-to").textContent = current.email;
  $("#confirm-from").textContent = appEmail(current.app);
  $("#confirm-subject").textContent = nextSubject;
  $("#confirm-body").textContent = ta.value;
  dlg.returnValue = "";
  dlg.addEventListener("close", () => {
    const ok = dlg.returnValue === "send"; dlg.returnValue = "";
    if (!ok) { btn.focus(); return; }
    const t = current;
    busy(all, ta, { btn, text: "Mengirim…" }, async () => {
      try {
        if (ta.value !== m.body) await api("messages/" + m.id, { method: "PUT", body: { body: ta.value } });
        await api("messages/" + m.id + "/send", { method: "POST", body: {} });
        toast("Balasan terkirim ke " + t.email + "." + (t.status === "baru" ? " Status tiket: Dibalas." : ""));
      } finally { await reload(); }
    });
  }, { once: true });
  dlg.showModal();
}

boot();
`;
