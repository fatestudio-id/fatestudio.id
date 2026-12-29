-- Utas percakapan tiket: email masuk ke support@/support-zenoir@, draf balasan, dan balasan terkirim.
-- Pesan pertama tiket tetap di tickets.message (dari form atau dari email pertama).
ALTER TABLE tickets ADD COLUMN source TEXT NOT NULL DEFAULT 'form';   -- form | email
ALTER TABLE tickets ADD COLUMN source_message_id TEXT;                -- Message-ID email pertama (source = email)
ALTER TABLE tickets ADD COLUMN updated_at TEXT;                       -- aktivitas terakhir (pesan masuk/keluar, ganti status)
CREATE UNIQUE INDEX tickets_source_mid ON tickets (source_message_id) WHERE source_message_id IS NOT NULL;

CREATE TABLE ticket_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id    TEXT NOT NULL REFERENCES tickets (id),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  direction    TEXT NOT NULL,                          -- in | out
  status       TEXT NOT NULL,                          -- in: received | out: draft, sent, failed
  from_addr    TEXT,
  to_addr      TEXT,
  subject      TEXT,
  body         TEXT NOT NULL,
  message_id   TEXT,                                   -- in: Message-ID; out: id dari Mailtrap
  in_reply_to  TEXT,
  attachments  TEXT,                                   -- JSON [{filename, mimeType, size}], isi tidak disimpan
  author       TEXT,                                   -- out: "agent" atau email admin yang menyetujui
  error        TEXT,
  sent_at      TEXT
);
CREATE INDEX ticket_messages_ticket ON ticket_messages (ticket_id, id);
CREATE UNIQUE INDEX ticket_messages_in_mid ON ticket_messages (message_id) WHERE direction = 'in' AND message_id IS NOT NULL;
