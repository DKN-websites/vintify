import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { uid } from "./context";

export const DATA_DIR = process.env.VINTIFY_DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const g = globalThis as unknown as { __vintifyDb?: Database.Database };

function open() {
  // `next build` imports every route in parallel workers, which would fight over one new file (SQLITE_BUSY)
  // and fail the deploy, so each gets its own throwaway database. Running the site uses the real file.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const db = new Database(building ? ":memory:" : path.join(DATA_DIR, "vintify.db"));
  db.pragma("busy_timeout = 15000");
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
  migrate(db);
  // Fakeometer reports. Photos are small copies saved by Vintify (never links to the marketplace's own images).
  db.exec(`
    CREATE TABLE IF NOT EXISTS checks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      source TEXT NOT NULL,
      url TEXT,
      title TEXT,
      description TEXT,
      details TEXT,
      price REAL,
      postage REAL,
      photos TEXT NOT NULL DEFAULT '[]',
      result TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS checks_user ON checks(user_id, created_at DESC);
  `);
  return db;
}

/** Schema changes for accounts and subscriptions (PRAGMA user_version tracks what has run). */
function migrate(db: Database.Database) {
  // Several processes (e.g. Next build workers) can open the DB at once.
  // Take the write lock first, then re-check the version so only one applies the migration.
  {
    db.transaction(() => {
      const v = db.pragma("user_version", { simple: true }) as number;
      if (v >= 1) return;
      db.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          is_admin INTEGER NOT NULL DEFAULT 0,
          plan TEXT,                                   -- base | pro (what they pay for)
          plan_status TEXT,                            -- Stripe subscription status: active | trialing | past_due | canceled ...
          period_end TEXT,
          stripe_customer_id TEXT UNIQUE,
          stripe_subscription_id TEXT
        );
        CREATE TABLE IF NOT EXISTS user_settings (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          PRIMARY KEY (user_id, key)
        );
        CREATE INDEX IF NOT EXISTS user_settings_value ON user_settings(key, value);
        CREATE TABLE IF NOT EXISTS usage (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          month TEXT NOT NULL,                         -- YYYY-MM
          items INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, month)
        );
        ALTER TABLE items ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
        ALTER TABLE items ADD COLUMN ai_calls INTEGER NOT NULL DEFAULT 0;
        CREATE INDEX IF NOT EXISTS items_user ON items(user_id, created_at DESC);
        ALTER TABLE watches ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;

        CREATE TABLE deals_v1 (
          id TEXT PRIMARY KEY,
          user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          watch_id TEXT REFERENCES watches(id) ON DELETE SET NULL,
          source TEXT NOT NULL,
          external_id TEXT NOT NULL,
          title TEXT NOT NULL,
          price REAL NOT NULL,
          shipping REAL NOT NULL DEFAULT 0,
          currency TEXT NOT NULL DEFAULT 'GBP',
          url TEXT NOT NULL,
          image TEXT,
          est_resale REAL NOT NULL,
          est_profit REAL NOT NULL,
          score INTEGER NOT NULL,
          reasons TEXT NOT NULL,
          listed_at TEXT,
          found_at TEXT NOT NULL DEFAULT (datetime('now')),
          status TEXT NOT NULL DEFAULT 'new',
          UNIQUE (user_id, external_id)
        );
        INSERT INTO deals_v1 (id, watch_id, source, external_id, title, price, shipping, currency, url, image, est_resale, est_profit, score, reasons, listed_at, found_at, status)
          SELECT id, watch_id, source, external_id, title, price, shipping, currency, url, image, est_resale, est_profit, score, reasons, listed_at, found_at, status FROM deals;
        DROP TABLE deals;
        ALTER TABLE deals_v1 RENAME TO deals;
        CREATE INDEX deals_status ON deals(user_id, status, score DESC);

        CREATE TABLE notifications_v1 (
          id TEXT PRIMARY KEY,
          user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          body TEXT,
          href TEXT,
          dedupe_key TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          read_at TEXT,
          UNIQUE (user_id, dedupe_key)
        );
        INSERT INTO notifications_v1 (id, type, title, body, href, dedupe_key, created_at, read_at)
          SELECT id, type, title, body, href, dedupe_key, created_at, read_at FROM notifications;
        DROP TABLE notifications;
        ALTER TABLE notifications_v1 RENAME TO notifications;
        CREATE INDEX notifications_user ON notifications(user_id, created_at DESC);
      `);
      db.pragma("user_version = 1");
    }).immediate();
  }
  // v2: listing helper. Views and likes the seller reads off their own Vinted/Depop listing,
  // and "post it now" reminders at a good time of day.
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 2) return;
    db.exec(`
      ALTER TABLE platform_listings ADD COLUMN views INTEGER;
      ALTER TABLE platform_listings ADD COLUMN likes INTEGER;
      ALTER TABLE platform_listings ADD COLUMN stats_at TEXT;
      ALTER TABLE platform_listings ADD COLUMN listed_at TEXT;
      UPDATE platform_listings SET listed_at = updated_at WHERE status = 'live';
      CREATE TABLE IF NOT EXISTS post_reminders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'post',             -- post | repost
        due_at TEXT NOT NULL,                          -- UTC ISO time
        sent_at TEXT,
        UNIQUE (item_id, platform, kind)
      );
      CREATE INDEX IF NOT EXISTS post_reminders_due ON post_reminders(user_id, sent_at, due_at);
    `);
    db.pragma("user_version = 2");
  }).immediate();
  // v3: selling dashboard. When and for how much things sold, listings read from the seller's own
  // Vinted/Depop page, and phones/browsers that want push alerts.
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 3) return;
    db.exec(`
      ALTER TABLE items ADD COLUMN sold_at TEXT;
      ALTER TABLE items ADD COLUMN sold_price REAL;
      UPDATE items SET sold_at = (SELECT MAX(updated_at) FROM platform_listings WHERE item_id = items.id AND status = 'sold') WHERE status = 'sold';
      CREATE TABLE IF NOT EXISTS page_listings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,                        -- vinted | depop
        external_id TEXT NOT NULL,
        item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        price REAL NOT NULL DEFAULT 0,
        url TEXT NOT NULL,
        image TEXT,
        status TEXT NOT NULL DEFAULT 'live',           -- live | sold | gone | removed
        ask INTEGER NOT NULL DEFAULT 0,                -- 1 = waiting for the seller to say if it sold
        pos INTEGER NOT NULL DEFAULT 0,                -- place on the page when last read
        listed_at TEXT,                                -- only known if it appeared after the first read
        first_seen TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen TEXT NOT NULL DEFAULT (datetime('now')),
        sold_at TEXT,
        UNIQUE (user_id, platform, external_id)
      );
      CREATE INDEX IF NOT EXISTS page_listings_user ON page_listings(user_id, status);
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        endpoint TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);
      CREATE TABLE IF NOT EXISTS app_keys (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    db.pragma("user_version = 3");
  }).immediate();
  // v4: views and likes over time for the seller's own listings, and price drops on deals.
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 4) return;
    db.exec(`
      ALTER TABLE page_listings ADD COLUMN views INTEGER;
      ALTER TABLE page_listings ADD COLUMN likes INTEGER;
      ALTER TABLE deals ADD COLUMN was_price REAL;
      CREATE TABLE IF NOT EXISTS listing_stats (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,
        listing_id TEXT NOT NULL,                      -- the site's own id for the listing
        at TEXT NOT NULL,                              -- UTC ISO time
        views INTEGER,
        likes INTEGER,
        PRIMARY KEY (user_id, platform, listing_id, at)
      );
    `);
    db.pragma("user_version = 4");
  }).immediate();
  // v5: free plan and weekly limits. Each item, Fakeometer check and search used is one row.
  // Anyone already paying for Pro keeps the monthly limits they signed up for.
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 5) return;
    db.exec(`
      CREATE TABLE IF NOT EXISTS usage_events (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,                            -- item | item_refunded | check | search
        key TEXT NOT NULL,
        at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, kind, key)
      );
      CREATE INDEX IF NOT EXISTS usage_events_at ON usage_events(user_id, kind, at);
      ALTER TABLE users ADD COLUMN early_pro INTEGER NOT NULL DEFAULT 0;
      UPDATE users SET early_pro = 1 WHERE plan = 'pro' AND plan_status IN ('active', 'trialing', 'past_due');
    `);
    db.pragma("user_version = 5");
  }).immediate();
  // v6: password resets, signing out other devices, and what subscribers have been told by email.
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 6) return;
    db.exec(`
      ALTER TABLE users ADD COLUMN password_changed_at INTEGER NOT NULL DEFAULT 0;  -- unix seconds; older sign-ins stop working
      ALTER TABLE users ADD COLUMN cancel_at TEXT;                                  -- when a cancelled subscription ends
      ALTER TABLE users ADD COLUMN subscribed_at TEXT;                              -- when the current subscription started
      CREATE TABLE IF NOT EXISTS password_resets (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL                    -- unix seconds
      );
      CREATE TABLE IF NOT EXISTS sent_emails (
        key TEXT PRIMARY KEY,                          -- so each notice goes out once
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    db.pragma("user_version = 6");
  }).immediate();
  // v7: profit tracker. What the seller paid, and fees and postage, plus things they typed in themselves (see profit.ts).
  db.transaction(() => {
    const v = db.pragma("user_version", { simple: true }) as number;
    if (v >= 7) return;
    db.exec(`
      CREATE TABLE IF NOT EXISTS money (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        ref TEXT NOT NULL,                             -- item:<id> | page:<id> | own:<id> | deal:<id>
        name TEXT,
        paid REAL,
        costs REAL,                                    -- fees and postage. NULL = use the site's usual fee
        bought_at TEXT,                                -- YYYY-MM-DD
        sold_price REAL,                               -- these three are only for own: and deal:
        sold_on TEXT,                                  -- vinted | ebay | depop | other
        sold_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (user_id, ref)
      );
    `);
    db.pragma("user_version = 7");
  }).immediate();
}

export const db = g.__vintifyDb ?? (g.__vintifyDb = open());

/** Per-user settings (eBay connection, postcode, extension key...) for the user in context. */
export function getSetting(key: string): string | null {
  const r = db.prepare("SELECT value FROM user_settings WHERE user_id = ? AND key = ?").get(uid(), key) as { value: string } | undefined;
  return r?.value ?? null;
}
export function setSetting(key: string, value: string | null) {
  if (value === null) db.prepare("DELETE FROM user_settings WHERE user_id = ? AND key = ?").run(uid(), key);
  else db.prepare("INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value").run(uid(), key, value);
}
