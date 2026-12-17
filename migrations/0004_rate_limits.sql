CREATE TABLE IF NOT EXISTS shipsite_rate_limits(
  bucket TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(bucket, expires_at)
);
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON shipsite_rate_limits(expires_at);
