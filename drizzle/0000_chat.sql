CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, handle TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, about TEXT DEFAULT 'Available', seen INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid TEXT REFERENCES users(id), expires INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, title TEXT, kind TEXT NOT NULL, owner TEXT REFERENCES users(id), created INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members(cid TEXT REFERENCES chats(id), uid TEXT REFERENCES users(id), lastread INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0, muted INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, PRIMARY KEY(cid,uid));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,cid TEXT REFERENCES chats(id),sender TEXT REFERENCES users(id),body TEXT NOT NULL, kind TEXT DEFAULT 'text', name TEXT, mime TEXT, attachment BLOB, reply INTEGER, created INTEGER, edited INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS reactions(mid INTEGER REFERENCES messages(id), uid TEXT REFERENCES users(id), emoji TEXT, PRIMARY KEY(mid,uid));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS stars(mid INTEGER REFERENCES messages(id),uid TEXT REFERENCES users(id),PRIMARY KEY(mid,uid));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS status(id TEXT PRIMARY KEY,uid TEXT REFERENCES users(id),body TEXT,created INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS typing(cid TEXT,uid TEXT,until INTEGER,PRIMARY KEY(cid,uid));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS signals(id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT, target TEXT, payload TEXT, created INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS blocks(uid TEXT, other TEXT,PRIMARY KEY(uid,other));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,caller TEXT,callee TEXT,kind TEXT,state TEXT,created INTEGER);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS msg_chat ON messages(cid,id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sig_target ON signals(target,id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS device_keys(uid TEXT, device TEXT, jwk TEXT NOT NULL, created INTEGER, PRIMARY KEY(uid,device));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pairing(token TEXT PRIMARY KEY, uid TEXT, expires INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS phones(phone TEXT PRIMARY KEY, uid TEXT UNIQUE);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expiry(cid TEXT PRIMARY KEY, seconds INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expiring(mid INTEGER PRIMARY KEY, expires INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS communities(id TEXT PRIMARY KEY, name TEXT, owner TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS community_chats(community TEXT, cid TEXT UNIQUE);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS push_subs(uid TEXT, endpoint TEXT PRIMARY KEY, subscription TEXT);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS group_rooms(id TEXT PRIMARY KEY,cid TEXT, owner TEXT, created INTEGER);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS room_members(room TEXT,uid TEXT,seen INTEGER,PRIMARY KEY(room,uid));
