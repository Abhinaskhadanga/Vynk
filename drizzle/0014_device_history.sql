CREATE TABLE IF NOT EXISTS device_history (
 uid TEXT NOT NULL,
 device TEXT NOT NULL,
 mid INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
 payload TEXT NOT NULL,
 PRIMARY KEY(uid, device, mid)
);
CREATE INDEX IF NOT EXISTS device_history_message ON device_history(mid);
