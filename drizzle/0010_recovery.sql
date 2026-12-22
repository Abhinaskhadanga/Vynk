CREATE TABLE recovery_methods (
 kind TEXT NOT NULL, key_id TEXT NOT NULL, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 material TEXT NOT NULL, created INTEGER NOT NULL, failures INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(kind,key_id)
);
--> statement-breakpoint
CREATE INDEX recovery_by_user ON recovery_methods(uid,kind);
--> statement-breakpoint
CREATE TABLE recovery_requests (
 ticket TEXT PRIMARY KEY, purpose TEXT NOT NULL, uid TEXT, detail TEXT UNIQUE, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX recovery_cleanup ON recovery_requests(expires);
