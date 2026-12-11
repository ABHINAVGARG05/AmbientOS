-- Single household, one owner. Key sessions and TV pairing stay independent.
CREATE TABLE google_owner (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  subject TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL
);
CREATE TABLE google_sessions (
  hash TEXT PRIMARY KEY,
  subject TEXT NOT NULL REFERENCES google_owner(subject) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE TABLE google_challenges (
  hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
