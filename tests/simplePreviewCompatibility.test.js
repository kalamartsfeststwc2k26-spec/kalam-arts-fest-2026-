import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const src = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('read-only preview uses existing public results loader and excludes writes', async () => {
  const page = await src('src/pages/AllResultsPreviewPage.jsx');
  const records = await src('src/lib/publicRecords.js');
  assert.match(page, /fetchResultsData\(\)/);
  assert.match(page, /readAllAdminRows\('results'/);
  assert.doesNotMatch(page, /\.rpc\(|\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
  assert.match(records, /page\('public_published_results'/);
  assert.doesNotMatch(records, /public_result_display_order|edit_revision|publish_preview_with_order/);
});

test('existing result editing and publication do not depend on preview schema', async () => {
  const manager = await src('src/components/admin/ResultsManager.jsx');
  assert.match(manager, /Preview all results/);
  assert.match(manager, /publish_selected_draft_results/);
  assert.doesNotMatch(manager, /edit_revision|publish_preview_with_order|public_result_display_order/);
  assert.match(manager, /Unsaved changes will be discarded/);
});

test('preview requires verified Super Admin and hides during access rechecks', async () => {
  const page = await src('src/pages/AllResultsPreviewPage.jsx');
  assert.match(page, /access\.profile\?\.role === 'super_admin'/);
  assert.match(page, /hidden=\{locked\}/);
  assert.match(page, /node\.inert = locked/);
});
