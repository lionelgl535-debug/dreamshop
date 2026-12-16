CREATE TABLE catalog_products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  audience TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('vetements', 'chaussures', 'accessoires')),
  price INTEGER NOT NULL CHECK(price >= 0),
  sizes TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('published', 'draft')),
  image_key TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX catalog_products_status_updated ON catalog_products(status, updated_at DESC);
