# Results preview and public ordering — review package

Base: GitHub main commit `895b785c8ddffe92c315fac8fd4bd52e50520d40`.

## Important: do not deploy this GitHub update yet

This update requires BOTH database migrations included in `supabase/migrations`. The changed public Results page queries the new `public_result_display_order` view, and result edits expect the new `edit_revision` column. Deploying the frontend before the database migrations will break result loading and/or editing. Adding SQL files to GitHub alone does not apply them to Supabase. Check whether your GitHub/Vercel workflow deploys automatically before uploading or merging.

No migration has been applied by the assistant. Staging was kept inactive at your request. Before production, have the database changes reviewed, tested against a representative isolated Supabase project, and approved. Apply migrations in numerical order before releasing the frontend, using your normal reviewed migration process. Do not rerun existing migrations. Verify production backup and migration history first.

## Files

The `src` and `supabase` paths in this ZIP are relative to the repository root. All included source files are required; upload them preserving their paths. The `tests` files are recommended and are also relative to the root. No `package.json`, credentials, videos, node_modules, or build output are included.

1. `supabase/migrations/20261227000000_result_edit_revision.sql`
2. `supabase/migrations/20261227000001_result_preview_public_order.sql`

The two migrations are ordered and the second depends on the first. They must be reviewed for compatibility with your current migration history; the current production schema and authenticated Supabase behavior have not been migration-tested.

## What it does

- Super Admin selects up to 500 saved draft results and opens **Preview selected**.
- Preview uses the same result display component as the public Results page, including student photos, filters and cards. A private-preview banner and controls are added.
- Arrows move programme groups and individual cards. Display order does not change placement, grades or points. Editing a draft opens the existing result form, closes the preview, and discards unsaved preview ordering; reopen the preview after saving.
- **Publish and apply order** requires confirmation; the database operation checks the caller, draft statuses, current result revisions, programme publication, and the complete displayed ordering. It publishes selected drafts and saves the order in one transaction. It also records an order audit entry; existing result audit and validation triggers remain in place. Unselected drafts remain private.
- The public view exposes ordering only for publicly published results. Direct access to private ordering tables is revoked. The public Results page uses the saved order; new entries without a saved order fall after manually ordered entries and otherwise use the existing automatic order.
- The original Publish selected button remains available and does not apply a preview order. PDFs, CSV, homepage and leaderboard retain their existing ordering behavior.
- When dashboard access is rechecked, the private preview closes and unsaved preview ordering is discarded. This can happen during routine access checks.

## Limits and checks

- A timestamp for a draft does not yet exist; it is assigned when published. Names, photos and programme details can change between preview and publication. Therefore an exact future snapshot cannot be guaranteed. Refresh and review before publishing.
- The atomic order operation briefly locks the events and results tables and may delay concurrent writes. Its behavior and performance under real traffic need testing.
- The revision feature requires the first migration before any new frontend edit action works. It protects edits made through the updated interface; older clients that do not send a revision are not automatically protected against stale saves.
- The preview only includes saved drafts for published programmes. It is private, but an already-authorized browser may retain data in memory. No public share link is created.
- Only local testing completed: clean `npm ci`, 63 automated Node tests, production build, mocked DOM preview/order/publication-payload check, and disposable PostgreSQL fixture tests of permissions, stale revisions and transaction rollback. The DOM check used `jsdom@24` and `@testing-library/react@16` installed temporarily with no package changes.
- Real authenticated browser/mobile/screen-reader behavior, actual Supabase RLS/PostgREST, live trigger interactions, production deployment and load/concurrency behavior remain untested. The PostgreSQL fixture models key interfaces but is not a copy of production.

## Suggested pre-release verification

Use a representative isolated test environment and fictional data: verify anonymous and Group Admin cannot read drafts or write order metadata; check active and suspended Super Admins; preview individual and team results/photos; edit a draft and test a competing edit; reorder mixed published/draft groups and cards; verify failed/unauthorized/stale operations roll back both publication and ordering; check audit, public refresh, placement/points/standings, exports, mobile and screen-reader behavior. Confirm only intended results were published. Do not use production records for test writes without separate approval.
