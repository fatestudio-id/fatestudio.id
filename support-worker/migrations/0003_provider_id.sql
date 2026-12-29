-- Balasan keluar: message_id sekarang berisi Message-ID RFC buatan kita (<fs-...@fatestudio.id>) untuk
-- threading (In-Reply-To/References); id kiriman Mailtrap disimpan terpisah.
ALTER TABLE ticket_messages ADD COLUMN provider_id TEXT;
UPDATE ticket_messages SET provider_id = message_id, message_id = NULL WHERE direction = 'out' AND message_id IS NOT NULL AND message_id NOT LIKE '<%';
CREATE INDEX ticket_messages_mid ON ticket_messages (message_id) WHERE message_id IS NOT NULL;
