CREATE TABLE foregrounds (
  photo TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  content BLOB NOT NULL
);
