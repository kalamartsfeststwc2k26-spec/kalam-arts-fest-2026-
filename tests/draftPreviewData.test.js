import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDraftPreview } from '../src/lib/draftPreviewData.js';
const event = { id: 'e', name: 'Poetry', is_published: true };
const draft = { id: 'd', event_id: 'e', status: 'draft', student_id: 's', team_id: 't', published_at: '2020-01-01' };
const invoke = (ids, rows = [draft], events = [event]) => makeDraftPreview(ids, rows, events, [{ id: 's', name: 'Student' }], [{ id: 't', name: 'Team' }], [{ id: 'p', status: 'published' }]);
test('preview includes only selected drafts and existing public rows without publication timestamp', () => {
  const { results } = invoke(['d'], [draft, { ...draft, id: 'other' }]);
  assert.deepEqual(results.map(r => r.id), ['p', 'd']);
  assert.equal(results[1].student_name, 'Student');
  assert.equal(results[1].team_name, 'Team');
  assert.equal(results[1].published_at, null);
  assert.equal(results[1].status, 'draft');
});
test('refuses empty, duplicate, missing or no-longer-draft selections', () => {
  for (const ids of [[], ['d','d'], ['missing']]) assert.throws(() => invoke(ids));
  assert.throws(() => invoke(['d'], [{...draft,status:'published'}]));
});
test('refuses missing and unpublished programmes', () => {
  assert.throws(() => invoke(['d'], [draft], []));
  assert.throws(() => invoke(['d'], [draft], [{...event,is_published:false}]));
});
test('public snapshot and separately fetched revision must represent the same record', async () => {
  const { samePublicResult } = await import('../src/lib/draftPreviewData.js');
  const row = { id:'p', event_id:'e', student_id:'s', team_id:'t', placement:1, grade:'A', points:8, status:'published', published_at:'2026-01-01T00:00:00Z' };
  assert.equal(samePublicResult(row, {...row, edit_revision:2}), true);
  for (const changed of [{ points:9 }, { placement:2 }, { status:'draft' }, { event_id:'other' }, { grade:'B' }, {published_at:null}]) assert.equal(samePublicResult(row, {...row,...changed}), false);
});
