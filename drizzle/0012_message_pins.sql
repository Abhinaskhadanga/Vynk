CREATE TABLE message_pins (
 mid INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
 cid TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
 created INTEGER NOT NULL, until_ms INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX message_pins_chat ON message_pins(cid,until_ms);
