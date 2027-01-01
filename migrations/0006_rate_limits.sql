-- The contract's shared fixed-window rate limiter (backend-contract.md,
-- 0004_contact_limits). contactSubmit and the event route both key it by
-- (bucket_hash, window_start); the table was never created by an earlier
-- migration, so every guarded write failed. CREATE IF NOT EXISTS keeps an
-- environment that already made the table by hand unchanged.
CREATE TABLE IF NOT EXISTS rate_limits(bucket_hash TEXT NOT NULL,window_start INTEGER NOT NULL,hits INTEGER NOT NULL,expires_at INTEGER NOT NULL,PRIMARY KEY(bucket_hash,window_start));
CREATE INDEX IF NOT EXISTS rate_limits_exp ON rate_limits(expires_at);
