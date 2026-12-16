ALTER TABLE catalog_products ADD COLUMN tryon_job TEXT;
--> statement-breakpoint
ALTER TABLE catalog_products ADD COLUMN tryon_state TEXT NOT NULL DEFAULT 'none';
--> statement-breakpoint
ALTER TABLE catalog_products ADD COLUMN tryon_response TEXT;
--> statement-breakpoint
ALTER TABLE catalog_products ADD COLUMN tryon_due INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE catalog_products ADD COLUMN tryon_asset TEXT;
--> statement-breakpoint
ALTER TABLE catalog_products ADD COLUMN tryon_error TEXT;
--> statement-breakpoint
CREATE INDEX catalog_products_tryon_due ON catalog_products(tryon_state, tryon_due);
