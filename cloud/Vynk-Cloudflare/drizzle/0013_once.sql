ALTER TABLE messages ADD COLUMN once_kind TEXT;
--> statement-breakpoint
CREATE TABLE once_receipts (
 mid INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 opened INTEGER NOT NULL,
 PRIMARY KEY(mid,uid)
);
