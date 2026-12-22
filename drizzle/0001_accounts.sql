CREATE TABLE invites (uid TEXT PRIMARY KEY REFERENCES users(id), token TEXT UNIQUE NOT NULL);
--> statement-breakpoint
CREATE TABLE limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX limits_expiry ON limits(expires);
--> statement-breakpoint
CREATE INDEX members_user ON members(uid,cid);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires);
