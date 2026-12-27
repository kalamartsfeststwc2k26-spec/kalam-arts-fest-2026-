import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
test('result edits require an optimistic database revision and fail closed', async () => {
  const s = await read('../src/components/admin/ResultsManager.jsx');
  assert.match(s, /Number\.isSafeInteger\(editingRevision\)/);
  assert.match(s, /\.eq\('id', editing\)\.eq\('edit_revision', editingRevision\)/);
  assert.match(s, /The result could not be saved/);
});
test('preview is unmounted if admin access is not ready and limits private reads to selected ids', async () => {
  const manager = await read('../src/components/admin/ResultsManager.jsx');
  const page = await read('../src/pages/AdminPages.jsx');
  const preview = await read('../src/components/admin/DraftResultsPreview.jsx');
  assert.match(manager, /accessReady && previewIds && <DraftResultsPreview/);
  assert.match(manager, /if \(!accessReady\) setPreviewIds\(null\)/);
  assert.match(page, /accessReady=\{!locked\}/);
  assert.match(preview, /\.in\('id', batch\)/);
  assert.match(preview, /resultRows\.map\(row => row\.student_id\)/);
  assert.doesNotMatch(preview, /readAllAdminRows\('results', '\*'/);
});
