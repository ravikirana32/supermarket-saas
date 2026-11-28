-- P14 local persistence contract only. P19 owns offline transaction execution and synchronization.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS local_schema_version (
 version INTEGER PRIMARY KEY,
 applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS terminal_profile (
 id TEXT PRIMARY KEY,
 tenant_id TEXT NOT NULL,
 store_id TEXT NOT NULL,
 terminal_code TEXT NOT NULL,
 display_name TEXT NOT NULL,
 registered_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cached_catalogue_snapshot (
 variant_id TEXT PRIMARY KEY,
 product_id TEXT NOT NULL,
 sku TEXT NOT NULL,
 barcode TEXT,
 product_name TEXT NOT NULL,
 variant_name TEXT,
 payload_json TEXT NOT NULL,
 fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cached_catalogue_sku_idx ON cached_catalogue_snapshot(sku);
CREATE INDEX IF NOT EXISTS cached_catalogue_barcode_idx ON cached_catalogue_snapshot(barcode);
