ALTER TABLE messages ADD COLUMN poll TEXT;
--> statement-breakpoint
CREATE TABLE poll_votes (
 mid INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 choices TEXT NOT NULL, PRIMARY KEY(mid,uid)
);
--> statement-breakpoint
CREATE TABLE chat_lists (
 uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, contents TEXT NOT NULL
);
