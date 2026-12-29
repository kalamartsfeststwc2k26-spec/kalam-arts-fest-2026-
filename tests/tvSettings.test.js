import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTvModel, publicTvResults } from '../src/lib/tvModel.js';
import { validTvProgrammeCount, fetchTvProgrammeCount } from '../src/lib/tvSettings.js';
import { adminTabsForRole } from '../src/lib/adminCapabilities.js';
const rows = Array.from({length: 8}, (_, i) => ({id:`r${i}`, event_id:`e${i}`, event_name:`Event ${i}`, status:'published', published_at:`2026-01-${String(i+1).padStart(2,'0')}T00:00:00Z`, placement:1, student_id:`s${i}`, student_name:`Student ${i}`, team_id:'t1', points:10}));
const raw = {results:rows, teams:[{id:'t1',name:'A'}]};
const programmes = model => model.slides.filter(s => s.type === 'programme' || s.type === 'programme-empty');
test('programme count changes recent distinct programme slides, not standings', () => {
  const a=buildTvModel(raw,3), b=buildTvModel(raw,6);
  assert.equal(programmes(a).length,3); assert.equal(programmes(b).length,6);
  assert.deepEqual(programmes(a).map(s=>s.title),['Event 7','Event 6','Event 5']);
  assert.deepEqual(a.slides.filter(s=>s.type==='teams'||s.type==='individuals'),b.slides.filter(s=>s.type==='teams'||s.type==='individuals'));
});
test('fallback count, placeholders, publication filter and continuation ties', () => {
  const tie={...rows[7],id:'tie', student_id:'tie',student_name:'Tie'};
  const draft={...rows[0],id:'draft',event_id:'draft',status:'draft'};
  const model=buildTvModel({results:[rows[7],tie,draft]},6);
  assert.equal(model.slides.filter(s=>s.type==='programme').length,2);
  assert.equal(model.slides.filter(s=>s.type==='programme-empty').length,5);
  assert.equal(model.slides.find(s=>s.continued && s.type==='programme').rows[0].id,'tie');
  assert.equal(publicTvResults([draft]).length,0);
  assert.equal(programmes(buildTvModel({results:[]},999)).length,5);
});
test('validate counts and role-specific admin tab', () => {
  [1,3,5,6,20].forEach(x=>assert.ok(validTvProgrammeCount(x)));
  [0,21,2.5,'5',NaN,null].forEach(x=>assert.ok(!validTvProgrammeCount(x)));
  assert.ok(adminTabsForRole('super_admin').some(t=>t.key==='tv_settings'));
  assert.ok(!adminTabsForRole('group_admin').some(t=>t.key==='tv_settings'));
});
test('settings query validates response and fails closed on errors', async () => {
  function client(data,error=null) { const q={select:()=>q,eq:()=>q,abortSignal:()=>q,maybeSingle:async()=>({data,error})}; return {from:()=>q}; }
  assert.equal(await fetchTvProgrammeCount(client({programme_count:6})),6);
  await assert.rejects(fetchTvProgrammeCount(client({programme_count:0})));
  await assert.rejects(fetchTvProgrammeCount(client(null,{message:'failed'})));
});
