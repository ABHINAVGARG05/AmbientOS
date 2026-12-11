-- Google login establishes an identity only. A separate grant allows control.
CREATE TABLE controller_sessions (
  hash TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX controller_expiry ON controller_sessions(expires);
CREATE TABLE display_access (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  device TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  UNIQUE(subject,device)
);
CREATE INDEX display_members ON display_access(device);
CREATE TABLE display_codes (
  device TEXT PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  hash TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
);
