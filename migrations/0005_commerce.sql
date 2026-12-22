-- Additive commerce tables the payment pipeline depends on. Orders, plans and
-- event receipts were described in the contract but never created, so the
-- webhook, the relay and checkout all failed on a fresh database.
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),tier TEXT NOT NULL CHECK(tier IN ('pro','pro-year','studio','studio-year')),checkout_id TEXT UNIQUE,invoice_id TEXT UNIQUE,subscription_id TEXT,amount_cents INTEGER NOT NULL,currency TEXT NOT NULL DEFAULT 'usd',intro INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,paid_at INTEGER,refunded_at INTEGER);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id,status,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS orders_pending ON orders(user_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS orders_subscription ON orders(subscription_id);
CREATE TABLE IF NOT EXISTS plans(user_id TEXT PRIMARY KEY REFERENCES users(id),subscription_id TEXT NOT NULL UNIQUE,tier TEXT NOT NULL,status TEXT NOT NULL,anchor_at INTEGER NOT NULL,paid_until INTEGER NOT NULL,renewal_at INTEGER,cancel_at_end INTEGER NOT NULL DEFAULT 0,refunded_at INTEGER,verified_at INTEGER NOT NULL,event_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS plans_exp ON plans(status,paid_until);
CREATE TABLE IF NOT EXISTS payment_events(event_id TEXT PRIMARY KEY,event_at INTEGER NOT NULL,processed_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS payment_events_exp ON payment_events(processed_at);
