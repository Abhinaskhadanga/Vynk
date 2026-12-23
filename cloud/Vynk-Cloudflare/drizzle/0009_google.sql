CREATE TABLE IF NOT EXISTS google_links (
 uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 subject TEXT UNIQUE NOT NULL,
 email TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS google_tickets (
 ticket TEXT PRIMARY KEY,
 purpose TEXT NOT NULL,
 subject TEXT,
 email TEXT,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS google_expiry ON google_tickets(expires);
