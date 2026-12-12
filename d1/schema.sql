CREATE TABLE IF NOT EXISTS organizations (
  slug TEXT PRIMARY KEY,
  document TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS images (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS postal_codes (
  code TEXT PRIMARY KEY,
  document TEXT NOT NULL
);
