-- Migration 0005: "Roundup" subcategory under Savings & Investments, so
-- round-up transfers (bank round-up-to-savings features) have a dedicated
-- bucket instead of falling into the generic Brokerage subcategory.
INSERT INTO categories (id, user_id, parent_id, kind, name, name_key) VALUES
  ('cat-savings-roundup', NULL, 'cat-savings', 'expense', 'Roundup', 'cat-savings-roundup');
