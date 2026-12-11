-- Keep removed provider items out of subsequent snapshots without retaining
-- their names, URLs, image bytes or original file IDs.
CREATE TABLE photo_exclusions (
  source TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  PRIMARY KEY (source, fingerprint)
);
