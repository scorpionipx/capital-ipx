-- Migration 0004: backfill uncategorized transactions to the default
-- "misc/other" bucket. Going forward, the API assigns this default itself
-- whenever a transaction is created/imported/edited without a category.
UPDATE transactions SET category_id = 'cat-misc-other' WHERE category_id IS NULL AND type = 'expense';
UPDATE transactions SET category_id = 'cat-income-other' WHERE category_id IS NULL AND type = 'income';
