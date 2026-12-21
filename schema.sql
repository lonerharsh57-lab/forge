CREATE TABLE IF NOT EXISTS forge_snapshots (
  owner TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  snapshot TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY (owner, revision)
);
