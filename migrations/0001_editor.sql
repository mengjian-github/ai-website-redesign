-- Fresh databases start with the contract's users and contact schema. Existing
-- databases receive the additive commerce tables in 0003.
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,google_sub TEXT NOT NULL UNIQUE,email TEXT NOT NULL,customer_id TEXT UNIQUE,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS auth_states(state_hash TEXT PRIMARY KEY,cookie_hash TEXT NOT NULL,verifier TEXT NOT NULL,nonce TEXT NOT NULL,next_path TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS auth_states_exp ON auth_states(expires_at);
CREATE TABLE IF NOT EXISTS shipsite_contact_messages(id TEXT PRIMARY KEY,request_key TEXT NOT NULL UNIQUE,email TEXT NOT NULL,name TEXT,subject TEXT,message TEXT NOT NULL,created_at INTEGER NOT NULL,resolved_at INTEGER);
CREATE INDEX IF NOT EXISTS contact_inbox ON shipsite_contact_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS contact_resolved ON shipsite_contact_messages(resolved_at);
CREATE TABLE IF NOT EXISTS quota_keys(kid TEXT PRIMARY KEY,private_jwk TEXT NOT NULL,public_jwk TEXT NOT NULL,active INTEGER NOT NULL,created_at INTEGER NOT NULL,retire_at INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS quota_active_key ON quota_keys(active) WHERE active=1;
CREATE TABLE IF NOT EXISTS quota_batches(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),period_start INTEGER NOT NULL,expires_at INTEGER NOT NULL,browser_hash TEXT NOT NULL,tier TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),directions INTEGER NOT NULL CHECK(directions IN (1,3)),kid TEXT NOT NULL REFERENCES quota_keys(kid),issued_at INTEGER NOT NULL,UNIQUE(user_id,period_start,browser_hash));
CREATE INDEX IF NOT EXISTS quota_exp ON quota_batches(expires_at);
CREATE TABLE IF NOT EXISTS shipsite_events(id TEXT PRIMARY KEY, name TEXT, path TEXT, props TEXT, occurred_at TEXT, sid TEXT);
CREATE INDEX IF NOT EXISTS events_time ON shipsite_events(occurred_at);
CREATE TABLE IF NOT EXISTS shipsite_page_reviews(id TEXT PRIMARY KEY,path TEXT NOT NULL,rating INTEGER NOT NULL,comment TEXT,metadata TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shipsite_sessions(id TEXT PRIMARY KEY,token_hash TEXT UNIQUE NOT NULL,user_sub TEXT NOT NULL,user_email TEXT NOT NULL,expires_at TEXT NOT NULL);
