import test from 'node:test';
import assert from 'node:assert/strict';
import { initialPreviewOrder, movePreviewEvent, movePreviewItem } from '../src/lib/previewOrder.js';
import { groupPublicResults } from '../src/lib/groupPublicResults.js';
const rows = [
  { id:'a',event_id:'x',placement:1,published_at:'2026-01-01',event_order:null,item_order:null },
  { id:'b',event_id:'x',placement:2,published_at:'2026-01-01',event_order:null,item_order:null },
  { id:'c',event_id:'y',placement:1,published_at:'2026-01-02',event_order:null,item_order:null },
];
test('preview arrows reorder events and participants without changing placement', () => {
  let groups=initialPreviewOrder(rows);
  assert.deepEqual(groups.map(g=>g.event_id),['y','x']);
  groups=movePreviewEvent(groups,'x',-1);
  groups=movePreviewItem(groups,'x','b',-1);
  const view=groupPublicResults(rows,{customOrder:groups});
  assert.deepEqual(view.map(g=>g.eventId),['x','y']);
  assert.deepEqual(view[0].rows.map(r=>r.id),['b','a']);
  assert.deepEqual(view[0].rows.map(r=>r.placement),[2,1]);
  assert.deepEqual(rows.map(r=>r.placement),[1,2,1]);
});
test('public applies saved order, and keeps old automatic order without metadata', () => {
  assert.deepEqual(groupPublicResults(rows).map(g=>g.eventId),['y','x']);
  const saved = rows.map(r => ({...r,event_order:r.event_id==='x'?1:2,item_order:r.id==='b'?1:2}));
  const view=groupPublicResults(saved);
  assert.deepEqual(view.map(g=>g.eventId),['x','y']);
  assert.deepEqual(view[0].rows.map(r=>r.id),['b','a']);
});
test('arrows at boundaries and missing ids are harmless', () => {
  const order=initialPreviewOrder(rows);
  assert.deepEqual(movePreviewEvent(order,'y',-1),order);
  assert.deepEqual(movePreviewItem(order,'x','missing',1),order);
});
