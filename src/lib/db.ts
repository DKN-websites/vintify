import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

export const DATA_DIR = process.env.VINTIFY_DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const g = globalThis as unknown as { __vintifyDb?: Database.Database };

function open() {
  const db = new Database(path.join(DATA_DIR, "vintify.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'draft',          -- draft | ready | listed | sold
      sold_platform TEXT,
      attributes TEXT,                               -- JSON: ItemAttributes
      pricing TEXT,                                  -- JSON: PricingResult
      listings TEXT,                                 -- JSON: Record<platform, ListingDraft>
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS photos (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      original_file TEXT NOT NULL,
      enhanced_file TEXT
    );
    CREATE TABLE IF NOT EXISTS platform_listings (
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      status TEXT NOT NULL,                          -- live | needs_delist | delisted | sold
      url TEXT,
      external_id TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (item_id, platform)
    );
  `);
  return db;
}

export const db = g.__vintifyDb ?? (g.__vintifyDb = open());
