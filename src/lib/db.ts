import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Database } from "node-sqlite3-wasm";

type SqlValue = string | number | bigint | Uint8Array | null;

export interface PreparedStatement {
  run: (...params: unknown[]) => { changes: number; lastInsertRowid: number | bigint };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

export interface DbClient {
  exec: (sql: string) => void;
  prepare: (sql: string) => PreparedStatement;
}

declare global {
  // eslint-disable-next-line no-var
  var __rawmetDb: DbClient | undefined;
  // eslint-disable-next-line no-var
  var __rawmetRawDb: Database | undefined;
  // eslint-disable-next-line no-var
  var __rawmetSeeded: boolean | undefined;
  // eslint-disable-next-line no-var
  var __rawmetS3ETag: string | undefined;
  // eslint-disable-next-line no-var
  var __rawmetSyncPromise: Promise<void> | undefined;
}

function normalizeParams(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    if (typeof p === "string" || typeof p === "number" || typeof p === "bigint" || p instanceof Uint8Array) {
      return p;
    }
    return String(p);
  });
}

function wrapWasmDb(rawDb: Database): DbClient {
  return {
    exec(sql: string) {
      rawDb.exec(sql);
    },
    prepare(sql: string): PreparedStatement {
      return {
        run(...params: unknown[]) {
          const stmt = rawDb.prepare(sql);
          try {
            const bound = normalizeParams(params);
            const res = bound.length > 0 ? stmt.run(bound) : stmt.run();
            return {
              changes: Number(res.changes ?? 0),
              lastInsertRowid: Number(res.lastInsertRowid ?? 0),
            };
          } finally {
            stmt.finalize();
          }
        },
        get(...params: unknown[]) {
          const stmt = rawDb.prepare(sql);
          try {
            const bound = normalizeParams(params);
            const row = bound.length > 0 ? stmt.get(bound) : stmt.get();
            return row ? { ...(row as Record<string, unknown>) } : undefined;
          } finally {
            stmt.finalize();
          }
        },
        all(...params: unknown[]) {
          const stmt = rawDb.prepare(sql);
          try {
            const bound = normalizeParams(params);
            const rows = bound.length > 0 ? stmt.all(bound) : stmt.all();
            return rows.map((r) => ({ ...(r as Record<string, unknown>) }));
          } finally {
            stmt.finalize();
          }
        },
      };
    },
  };
}

import { downloadDbFromS3, getMissingS3EnvVars, headDbInS3, isS3Configured, uploadDbToS3 } from "./s3";

let lastS3SyncMs = 0;

export function markLocalDbWrite(): void {
  globalThis.__rawmetS3ETag = undefined;
}

export async function syncDbFromS3(force = false): Promise<void> {
  const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (!isReadOnlyEnv || !isS3Configured()) return;

  if (globalThis.__rawmetSyncPromise) {
    return globalThis.__rawmetSyncPromise;
  }

  const targetPath = resolveWritableDbPath();
  // Prevent RootLayout + child page.tsx in the same SSR request from racing and closing each other's DB handle
  if (fs.existsSync(targetPath) && Date.now() - lastS3SyncMs < 1500) {
    return;
  }

  globalThis.__rawmetSyncPromise = (async () => {
    try {
      const head = await Promise.race([
        headDbInS3(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);

      if (
        head?.etag &&
        head.etag === globalThis.__rawmetS3ETag &&
        fs.existsSync(targetPath) &&
        (!force || Date.now() - lastS3SyncMs < 1500)
      ) {
        lastS3SyncMs = Date.now();
        return;
      }

      const tmpPath = `${targetPath}.download.tmp`;
      const downloaded = await Promise.race([
        downloadDbFromS3(tmpPath),
        new Promise<{ ok: boolean; etag?: string }>((resolve) => setTimeout(() => resolve({ ok: false }), 5000)),
      ]);
      if (downloaded.ok && fs.existsSync(tmpPath)) {
        // Close open WASM DB handle only after temp download succeeds, then atomically replace DB file
        if (globalThis.__rawmetRawDb) {
          try {
            globalThis.__rawmetRawDb.close();
          } catch {}
          globalThis.__rawmetRawDb = undefined;
        }
        globalThis.__rawmetDb = undefined;
        fs.renameSync(tmpPath, targetPath);
        globalThis.__rawmetS3ETag = downloaded.etag || head?.etag || "";
        lastS3SyncMs = Date.now();
      }
    } catch (err) {
      console.error("syncDbFromS3 error:", err);
    } finally {
      globalThis.__rawmetSyncPromise = undefined;
    }
  })();

  return globalThis.__rawmetSyncPromise;
}

export async function syncDbToS3(): Promise<void> {
  markLocalDbWrite();
  const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const targetPath = resolveWritableDbPath();

  // Close open WASM DB handle so Emscripten VFS flushes 100% of SQLite pages to disk before S3 upload
  if (globalThis.__rawmetRawDb) {
    try {
      globalThis.__rawmetRawDb.close();
    } catch {}
    globalThis.__rawmetRawDb = undefined;
  }
  globalThis.__rawmetDb = undefined;

  if (!isReadOnlyEnv) return;
  if (!isS3Configured()) {
    const missing = getMissingS3EnvVars();
    console.error("[S3 Config Missing] Cannot persist DB to AWS S3. Missing env vars:", missing);
    throw new Error(
      `AWS S3 is not configured (missing: ${missing.join(", ")}). Add them in Vercel Project Settings -> Environment Variables and redeploy.`
    );
  }

  const uploaded = await Promise.race([
    uploadDbToS3(targetPath),
    new Promise<{ ok: boolean; etag?: string }>((_, reject) =>
      setTimeout(() => reject(new Error("AWS S3 upload timeout")), 10000)
    ),
  ]);
  if (!uploaded.ok) {
    throw new Error("Failed to persist database to AWS S3.");
  }
  globalThis.__rawmetS3ETag = uploaded.etag || "";
  lastS3SyncMs = Date.now();
}

export async function withDbMutation<T>(fn: (db: DbClient) => T | Promise<T>): Promise<T> {
  await syncDbFromS3(true);
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  let result: T;
  try {
    result = await fn(db);
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    throw err;
  }
  await syncDbToS3();
  return result;
}

export async function withDbWrite<T>(fn: (db: DbClient) => T | Promise<T>): Promise<T> {
  return withDbMutation(fn);
}

function resolveWritableDbPath(): string {
  const isReadOnlyEnv = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const candidateDir = isReadOnlyEnv ? path.join(os.tmpdir(), "rawmet-data") : path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(candidateDir)) {
      fs.mkdirSync(candidateDir, { recursive: true });
    }
    const dbFile = path.join(candidateDir, "rawmet.db");
    if (isReadOnlyEnv && !fs.existsSync(dbFile)) {
      const sourceDb = path.join(process.cwd(), "data", "rawmet.db");
      if (fs.existsSync(sourceDb)) {
        try {
          fs.copyFileSync(sourceDb, dbFile);
        } catch {}
      }
    }
    // Clean stale lock folder if an invocation exited unexpectedly
    const lockDir = `${dbFile}.lock`;
    if (fs.existsSync(lockDir)) {
      try {
        fs.rmSync(lockDir, { recursive: true, force: true });
      } catch {}
    }
    return dbFile;
  } catch {
    return ":memory:";
  }
}

function initializeSchema(db: DbClient): void {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      mobile TEXT NOT NULL UNIQUE,
      whatsapp TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','vendor','customer')) DEFAULT 'customer',
      status TEXT NOT NULL CHECK(status IN ('active','suspended')) DEFAULT 'active',
      otp_code TEXT DEFAULT '',
      otp_expires_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      email TEXT NOT NULL,
      business_category TEXT NOT NULL,
      product_service_category TEXT NOT NULL,
      gst_number TEXT NOT NULL,
      id_proof_type TEXT NOT NULL DEFAULT 'GST Certificate',
      id_proof_url TEXT DEFAULT '',
      logo_url TEXT DEFAULT '/images/rawmet-logo.png',
      address TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      product_details TEXT NOT NULL DEFAULT '',
      verification_status TEXT NOT NULL CHECK(verification_status IN ('pending','approved','rejected','suspended')) DEFAULT 'pending',
      whatsapp_opt_in INTEGER NOT NULL DEFAULT 1,
      whatsapp_categories TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vendor_catalog_selections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      business_type TEXT NOT NULL,
      category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
      category_slug TEXT NOT NULL DEFAULT '',
      category_name TEXT NOT NULL DEFAULT '',
      subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE CASCADE,
      subcategory_slug TEXT NOT NULL DEFAULT '',
      subcategory_name TEXT NOT NULL DEFAULT '',
      is_other INTEGER NOT NULL DEFAULT 0,
      other_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_vcs_vendor ON vendor_catalog_selections(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_vcs_cat ON vendor_catalog_selections(category_slug);

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('product','machinery','service')),
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '/images/cat-products.png',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER DEFAULT NULL REFERENCES vendors(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK(type IN ('product','machinery','service')),
      category_slug TEXT NOT NULL,
      subcategory_slug TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      specifications TEXT NOT NULL DEFAULT '{}',
      location TEXT NOT NULL DEFAULT '',
      price_display TEXT NOT NULL DEFAULT 'Request Quote',
      availability TEXT NOT NULL DEFAULT 'In Stock',
      image_url TEXT NOT NULL DEFAULT '/images/cat-products.png',
      gallery_urls TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')) DEFAULT 'pending',
      featured INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS requirements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      business_name TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      category_type TEXT NOT NULL CHECK(category_type IN ('product','machinery','service')) DEFAULT 'product',
      category_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      quantity TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      attachment_url TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('open','matched','closed')) DEFAULT 'open',
      matched_vendors_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
      vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      business_name TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('new','contacted','closed')) DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS saved_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, listing_id)
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      duration_months INTEGER NOT NULL,
      bonus_months INTEGER NOT NULL DEFAULT 0,
      price_inr INTEGER NOT NULL,
      gst_included INTEGER NOT NULL DEFAULT 1,
      badge_text TEXT NOT NULL DEFAULT '',
      highlight_text TEXT NOT NULL DEFAULT '',
      features TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL UNIQUE,
      payment_id TEXT DEFAULT '',
      signature TEXT DEFAULT '',
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES subscription_plans(id),
      amount_inr INTEGER NOT NULL,
      gst_amount_inr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('created','pending','paid','failed','cancelled')) DEFAULT 'created',
      payment_method TEXT DEFAULT 'UPI / Card / NetBanking',
      invoice_number TEXT DEFAULT '',
      failure_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      verified_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES subscription_plans(id),
      payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('active','expired','cancelled')) DEFAULT 'active',
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requirement_id INTEGER REFERENCES requirements(id) ON DELETE CASCADE,
      vendor_id INTEGER REFERENCES vendors(id) ON DELETE CASCADE,
      vendor_name TEXT NOT NULL,
      vendor_whatsapp TEXT NOT NULL,
      category_slug TEXT NOT NULL,
      message_preview TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued','sent','skipped')) DEFAULT 'sent',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      location TEXT NOT NULL,
      reference_details TEXT NOT NULL,
      referral_code TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('new','approved','rewarded')) DEFAULT 'new',
      reward_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_content (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscription_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_type TEXT NOT NULL DEFAULT 'seller',
      name TEXT NOT NULL,
      business_name TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      plan_name TEXT NOT NULL DEFAULT 'Subscription Form (₹1,500)',
      amount_inr INTEGER NOT NULL DEFAULT 1500,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','converted')) DEFAULT 'pending',
      admin_remarks TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('credit','debit')),
      amount REAL NOT NULL,
      source TEXT NOT NULL DEFAULT 'referral_reward',
      description TEXT NOT NULL DEFAULT '',
      reference_id INTEGER DEFAULT NULL,
      receipt_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS withdrawal_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      bank_account_name TEXT NOT NULL DEFAULT '',
      bank_account_number TEXT NOT NULL DEFAULT '',
      ifsc_code TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      qr_code_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('pending','paid','rejected')) DEFAULT 'pending',
      admin_receipt_url TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      processed_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_category_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_kind TEXT NOT NULL CHECK(request_kind IN ('category','subcategory')) DEFAULT 'category',
      category_type TEXT NOT NULL DEFAULT 'product',
      parent_category_slug TEXT NOT NULL DEFAULT '',
      requested_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')) DEFAULT 'pending',
      created_category_slug TEXT DEFAULT '',
      created_subcategory_slug TEXT DEFAULT '',
      admin_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT DEFAULT ''
    );
  `);

  runSafeMigrations(db);
}

function runSafeMigrations(db: DbClient): void {
  const migrations = [
    "ALTER TABLE subscription_plans ADD COLUMN user_type TEXT NOT NULL DEFAULT 'all'",
    "ALTER TABLE subscription_plans ADD COLUMN listing_allowance INTEGER NOT NULL DEFAULT -1",
    "ALTER TABLE subscription_plans ADD COLUMN contact_unlock_allowance INTEGER NOT NULL DEFAULT -1",
    "ALTER TABLE subscription_plans ADD COLUMN enquiry_allowance INTEGER NOT NULL DEFAULT -1",
    "ALTER TABLE subscription_plans ADD COLUMN description TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE listings ADD COLUMN rejection_reason TEXT DEFAULT ''",
    "ALTER TABLE listings ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE vendors ADD COLUMN rejection_reason TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN rejection_reason TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN last_login_at TEXT DEFAULT ''",
    "ALTER TABLE listings ADD COLUMN master_product_id INTEGER DEFAULT NULL",
    "ALTER TABLE listings ADD COLUMN price_numeric REAL DEFAULT 0",
    "ALTER TABLE listings ADD COLUMN price_unit TEXT DEFAULT 'Kg'",
    "ALTER TABLE listings ADD COLUMN min_order_qty TEXT DEFAULT '1'",
    "ALTER TABLE listings ADD COLUMN supply_location TEXT DEFAULT ''",
    "ALTER TABLE listings ADD COLUMN commercial_details TEXT DEFAULT ''",
    "ALTER TABLE listings ADD COLUMN is_master INTEGER DEFAULT 0",
    "ALTER TABLE vendors ADD COLUMN business_type TEXT DEFAULT 'Manufacturer & Bulk Supplier'",
    "ALTER TABLE users ADD COLUMN otp_attempts INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN otp_last_sent_at TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN reset_token_hash TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN reset_token_expires_at TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN country TEXT DEFAULT 'India'",
    "ALTER TABLE vendors ADD COLUMN door_no TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN address_line1 TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN address_line2 TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN pincode TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN business_proof_type TEXT DEFAULT 'GST Registration'",
    "ALTER TABLE vendors ADD COLUMN business_proof_number TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN primary_category TEXT DEFAULT 'Products'",
    "ALTER TABLE users ADD COLUMN session_version INTEGER DEFAULT 1",
    "ALTER TABLE users ADD COLUMN reset_requested_at TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN approved_at TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN rejected_at TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN reviewed_by_admin_id INTEGER DEFAULT NULL",
    "ALTER TABLE vendors ADD COLUMN updated_at TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN legal_name TEXT DEFAULT ''",
    "ALTER TABLE audit_logs ADD COLUMN entity_type TEXT DEFAULT ''",
    "ALTER TABLE audit_logs ADD COLUMN entity_id INTEGER DEFAULT NULL",
    "ALTER TABLE audit_logs ADD COLUMN target_user_id INTEGER DEFAULT NULL",
    "ALTER TABLE audit_logs ADD COLUMN admin_id INTEGER DEFAULT NULL",
    "ALTER TABLE audit_logs ADD COLUMN previous_status TEXT DEFAULT ''",
    "ALTER TABLE audit_logs ADD COLUMN new_status TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN selected_business_types TEXT DEFAULT '[]'",
    "ALTER TABLE vendors ADD COLUMN selected_categories TEXT DEFAULT '[]'",
    "ALTER TABLE vendors ADD COLUMN selected_subcategories TEXT DEFAULT '[]'",
    "ALTER TABLE vendors ADD COLUMN other_business_type TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN other_categories TEXT DEFAULT '[]'",
    "ALTER TABLE vendors ADD COLUMN other_subcategories TEXT DEFAULT '[]'",
    "ALTER TABLE vendors ADD COLUMN location_link TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN latitude TEXT DEFAULT ''",
    "ALTER TABLE vendors ADD COLUMN longitude TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN referral_code TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN referred_by_user_id INTEGER DEFAULT NULL",
    "ALTER TABLE users ADD COLUMN referred_by_code TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN wallet_balance REAL NOT NULL DEFAULT 0",
    "ALTER TABLE payments ADD COLUMN wallet_used_inr REAL NOT NULL DEFAULT 0",
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch {
      // Column already present
    }
  }

  // Allow NULL vendor_id for Admin-created master listings on existing DBs
  try {
    const cols = db.prepare(`PRAGMA table_info(listings)`).all() as Array<{ name: string; notnull: number }>;
    const vendorCol = cols.find((c) => c.name === "vendor_id");
    if (vendorCol && vendorCol.notnull === 1) {
      const colNames = cols.map((c) => c.name).join(", ");
      db.exec(`
        PRAGMA foreign_keys = OFF;
        PRAGMA legacy_alter_table = ON;
        ALTER TABLE listings RENAME TO listings_old_fk_mig;
        CREATE TABLE listings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          vendor_id INTEGER DEFAULT NULL REFERENCES vendors(id) ON DELETE SET NULL,
          type TEXT NOT NULL CHECK(type IN ('product','machinery','service')),
          category_slug TEXT NOT NULL,
          subcategory_slug TEXT NOT NULL DEFAULT '',
          title TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          short_description TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          specifications TEXT NOT NULL DEFAULT '{}',
          location TEXT NOT NULL DEFAULT '',
          price_display TEXT NOT NULL DEFAULT 'Request Quote',
          availability TEXT NOT NULL DEFAULT 'In Stock',
          image_url TEXT NOT NULL DEFAULT '/images/cat-products.png',
          gallery_urls TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')) DEFAULT 'pending',
          featured INTEGER NOT NULL DEFAULT 0,
          views_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          rejection_reason TEXT DEFAULT '',
          is_published INTEGER NOT NULL DEFAULT 1,
          master_product_id INTEGER DEFAULT NULL,
          price_numeric REAL DEFAULT 0,
          price_unit TEXT DEFAULT 'Kg',
          min_order_qty TEXT DEFAULT '1',
          supply_location TEXT DEFAULT '',
          commercial_details TEXT DEFAULT '',
          is_master INTEGER DEFAULT 0
        );
        INSERT INTO listings (${colNames}) SELECT ${colNames} FROM listings_old_fk_mig;
        DROP TABLE listings_old_fk_mig;
        PRAGMA legacy_alter_table = OFF;
        PRAGMA foreign_keys = ON;
      `);
    }

    // Repair enquiries / saved_listings if an earlier rename rewrote their FK to listings_old_fk_mig
    const enqSql = (
      db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='enquiries'`).get() as
        | { sql?: string }
        | undefined
    )?.sql;
    if (enqSql && enqSql.includes("listings_old_fk_mig")) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        PRAGMA legacy_alter_table = ON;
        ALTER TABLE enquiries RENAME TO enquiries_fk_repair;
        CREATE TABLE enquiries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
          vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          business_name TEXT NOT NULL DEFAULT '',
          mobile TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('new','contacted','closed')) DEFAULT 'new',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO enquiries (id, listing_id, vendor_id, user_id, name, business_name, mobile, email, message, status, created_at)
        SELECT id, listing_id, vendor_id, user_id, name, business_name, mobile, email, message, status, created_at FROM enquiries_fk_repair;
        DROP TABLE enquiries_fk_repair;
        PRAGMA legacy_alter_table = OFF;
        PRAGMA foreign_keys = ON;
      `);
    }

    const savedSql = (
      db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='saved_listings'`).get() as
        | { sql?: string }
        | undefined
    )?.sql;
    if (savedSql && savedSql.includes("listings_old_fk_mig")) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        PRAGMA legacy_alter_table = ON;
        ALTER TABLE saved_listings RENAME TO saved_listings_fk_repair;
        CREATE TABLE saved_listings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(user_id, listing_id)
        );
        INSERT INTO saved_listings (id, user_id, listing_id, created_at)
        SELECT id, user_id, listing_id, created_at FROM saved_listings_fk_repair;
        DROP TABLE saved_listings_fk_repair;
        PRAGMA legacy_alter_table = OFF;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch (err) {
    console.error("Listings vendor_id nullable migration failed:", err);
  }
}

export function getDb(): DbClient {
  if (!globalThis.__rawmetDb) {
    const dbPath = resolveWritableDbPath();
    let rawDb: Database | null = null;
    const lockDir = `${dbPath}.lock`;

    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        if (fs.existsSync(lockDir)) {
          try {
            fs.rmSync(lockDir, { recursive: true, force: true });
          } catch {}
        }
        rawDb = new Database(dbPath);
        try {
          rawDb.exec("PRAGMA busy_timeout = 30000;");
        } catch {}
        break;
      } catch (err) {
        if (attempt === 5) {
          console.error(`Failed to open SQLite database after 5 attempts at ${dbPath}:`, err);
          rawDb = new Database(":memory:");
        } else {
          // Clean stale lock before retry
          try {
            fs.rmSync(lockDir, { recursive: true, force: true });
          } catch {}
        }
      }
    }

    if (!rawDb) {
      rawDb = new Database(":memory:");
    }

    globalThis.__rawmetRawDb = rawDb;
    const client = wrapWasmDb(rawDb);
    initializeSchema(client);
    globalThis.__rawmetDb = client;
  }
  return globalThis.__rawmetDb;
}
