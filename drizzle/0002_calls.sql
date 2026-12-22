CREATE TABLE call_devices(endpoint TEXT PRIMARY KEY,uid TEXT NOT NULL,session_hash TEXT NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX call_devices_user ON call_devices(uid);
--> statement-breakpoint
CREATE INDEX calls_incoming ON calls(callee,state,created);
--> statement-breakpoint
CREATE TABLE media_window(call_id TEXT NOT NULL, sender TEXT NOT NULL, slot INTEGER NOT NULL, seq INTEGER NOT NULL, packet TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(call_id,sender,slot));
--> statement-breakpoint
CREATE INDEX media_age ON media_window(created);
