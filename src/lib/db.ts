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
    CREATE TABLE IF NOT EXISTS watches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      query TEXT NOT NULL,
      max_price REAL,
      min_profit REAL NOT NULL DEFAULT 8,
      include_misspellings INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_scan_at TEXT
    );
    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      watch_id TEXT REFERENCES watches(id) ON DELETE SET NULL,
      source TEXT NOT NULL,                          -- ebay | demo
      external_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      price REAL NOT NULL,
      shipping REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'GBP',
      url TEXT NOT NULL,
      image TEXT,
      est_resale REAL NOT NULL,
      est_profit REAL NOT NULL,
      score INTEGER NOT NULL,
      reasons TEXT NOT NULL,                         -- JSON string[] of reason codes
      listed_at TEXT,
      found_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'new'             -- new | saved | dismissed | bought
    );
    CREATE INDEX IF NOT EXISTS deals_status ON deals(status, score DESC);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,                            -- deal | delist | stale | system
      title TEXT NOT NULL,
      body TEXT,
      href TEXT,
      dedupe_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      read_at TEXT
    );
  `);
  return db;
}

export const db = g.__vintifyDb ?? (g.__vintifyDb = open());

export function getSetting(key: string): string | null {
  const r = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return r?.value ?? null;
}
export function setSetting(key: string, value: string | null) {
  if (value === null) db.prepare("DELETE FROM settings WHERE key = ?").run(key);
  else db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
