CREATE TABLE IF NOT EXISTS sync_groups (id TEXT PRIMARY KEY, owner TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sync_codes (code TEXT PRIMARY KEY, group_id TEXT NOT NULL, owner TEXT NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sync_rows (group_id TEXT NOT NULL, table_name TEXT NOT NULL, row_id TEXT NOT NULL, data TEXT, version TEXT NOT NULL, PRIMARY KEY(group_id,table_name,row_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sync_rate (owner TEXT NOT NULL, action TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(owner,action,bucket));
