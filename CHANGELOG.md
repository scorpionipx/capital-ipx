# Changelog

All notable changes to Capital IPX are documented in this file. Format loosely
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.6.0] - 2026-07-26

### Added

- Dashboard "average per day by category" chart: clicking a category name (marked with a list icon) opens a modal listing every transaction in that category for the current period, with search and sortable date/amount columns.

## [0.5.0] - 2026-07-26

### Added

- Dashboard chart gallery: mark a chart as favorite (star toggle next to the title) — it opens first the next time the Dashboard loads. Stored per-device.

## [0.4.0] - 2026-07-26

### Changed

- **Transactions** page: filtering by a main (parent) category now also includes transactions in all of its subcategories, instead of only exact matches on that category.

## [0.3.0] - 2026-07-26

### Removed

- **ING PDF importer**: reverted parsing of the statement's "pending / not yet settled" transactions page — back to only importing settled transactions from the main ledger table. Duplicate detection during import is unaffected.

## [0.2.0] - 2026-07-26

### Added

- App version tracking (`src/web/lib/version.ts`) surfaced under Settings, plus this changelog.

## [0.1.0] - 2026-07-26

Initial feature set of the rebuilt app.

### Added

- **Import**: skip individual payments before confirming (per-row + select-all checkboxes, checked by default).
- **Transactions** page: new nav item; browse by period (this month by default, 7/30 days, or a custom range); filter by every column (account, category, type, description search, amount range); edit or delete a transaction inline; bulk-select and bulk-delete; other rows dim while one is being edited.
- Transactions/imports left without a category now default to **Misc → Other** (or **Other Income**) instead of staying uncategorized; a migration backfills existing rows.
- **Dashboard**: category breakdown is now a chart gallery — spending by category (bar), spending share (donut), average per day by category (bar), and a spending calendar (green→red gradient per day, exact amounts always shown as text).
- New **Savings & Investments → Roundup** subcategory; bank round-up transfers are now auto-categorized there on import instead of landing in Brokerage.
- Categories are sorted alphabetically (by the active UI language) in the Categories page and everywhere a category is picked for a transaction.
- New **Advanced** section with a **Rules** page listing (and allowing deletion of) the category rules learned from manual corrections made during import.
- Import review: filter to show only transactions that still need a category.
- **ING PDF importer**: cross-checks parsed rows against the account's transactions from the past month and flags likely duplicates (unchecked by default, with a tooltip naming the existing match) so re-imports don't silently double up.

### Fixed

- Buttons across the app now show a pointer cursor on hover (Tailwind's preflight had reset it to the default arrow).
