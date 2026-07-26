-- Migration 0002: Capital IPX domain tables.
-- Money is ALWAYS integer minor units (bani/cents), never floats.
-- Every user-owned table references user(id) ON DELETE CASCADE so deleting a
-- user hard-deletes all their data in one operation.

CREATE TABLE currencies (
  code TEXT NOT NULL PRIMARY KEY,           -- ISO-4217, e.g. 'RON'
  name TEXT NOT NULL,
  symbol TEXT NOT NULL,
  decimal_places INTEGER NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 4),
  active INTEGER NOT NULL DEFAULT 1
);

INSERT INTO currencies (code, name, symbol, decimal_places) VALUES
  ('RON', 'Romanian Leu', 'lei', 2),
  ('EUR', 'Euro', '€', 2),
  ('USD', 'US Dollar', '$', 2);

-- One row per bank/cash account. Created implicitly on first statement import,
-- or manually by the user.
CREATE TABLE accounts (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  name TEXT NOT NULL,
  institution TEXT,                          -- e.g. 'ing', 'bt' — importer/institution id
  account_ref TEXT,                          -- IBAN or masked account number, when known
  currency_code TEXT NOT NULL REFERENCES currencies (code),
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_accounts_user ON accounts (user_id);

-- user_id NULL = system default category, visible to every user. parent_id
-- NULL = top-level category; one level of subcategories only.
-- name_key, when set, is an i18n lookup key for a default category's
-- translated label (see src/web/lib/i18n); user-created categories always
-- have name_key NULL and use the literal "name" the user typed.
CREATE TABLE categories (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT REFERENCES "user" ("id") ON DELETE CASCADE,
  parent_id TEXT REFERENCES categories (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  name TEXT NOT NULL,
  name_key TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_categories_user ON categories (user_id);
CREATE INDEX idx_categories_parent ON categories (parent_id);

-- Learned merchant → category rules. Created automatically whenever a user
-- manually assigns a category to an imported transaction; matched against
-- future imports before falling back to keyword guessing.
CREATE TABLE category_rules (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, pattern, kind)
);

CREATE INDEX idx_category_rules_user_kind ON category_rules (user_id, kind);

CREATE TABLE transactions (
  id TEXT NOT NULL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency_code TEXT NOT NULL REFERENCES currencies (code),
  category_id TEXT REFERENCES categories (id) ON DELETE SET NULL,
  description TEXT,
  occurred_on TEXT NOT NULL,                -- ISO date, user-timezone local
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'import')),
  -- Dedup guard so re-uploading a statement that overlaps a previous import
  -- doesn't double-book transactions. NULL for manual entries (no dedup).
  import_dedup_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tx_user_date ON transactions (user_id, occurred_on);
CREATE INDEX idx_tx_user_account ON transactions (user_id, account_id);
CREATE INDEX idx_tx_user_category ON transactions (user_id, category_id);
CREATE UNIQUE INDEX idx_tx_dedup ON transactions (account_id, import_dedup_key)
  WHERE import_dedup_key IS NOT NULL;
