-- Tiket dukungan FATE Studio (semua aplikasi). Satu baris = satu kiriman form.
CREATE TABLE tickets (
  id           TEXT PRIMARY KEY,                       -- FS-YYMMDD-XXXXX
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  app          TEXT NOT NULL,                          -- kunci aplikasi, lihat src/apps.js
  name         TEXT,
  email        TEXT NOT NULL,
  subject      TEXT NOT NULL,
  message      TEXT NOT NULL,
  app_version  TEXT,
  device       TEXT,
  lang         TEXT NOT NULL DEFAULT 'id',
  ip_hash      TEXT,                                   -- SHA-256(IP + salt), hanya untuk batas kiriman
  user_agent   TEXT,
  status       TEXT NOT NULL DEFAULT 'baru',           -- baru | dibalas | selesai | spam
  notified     INTEGER NOT NULL DEFAULT 0,             -- 1 = email notifikasi terkirim
  notify_error TEXT
);
CREATE INDEX tickets_created ON tickets (created_at);
CREATE INDEX tickets_ip ON tickets (ip_hash, created_at);
CREATE INDEX tickets_email ON tickets (email, created_at);
CREATE INDEX tickets_status ON tickets (status, created_at);
