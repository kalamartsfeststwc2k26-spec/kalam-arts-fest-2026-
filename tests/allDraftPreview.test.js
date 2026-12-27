import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleAllDraftPreview, visiblePreviewRows } from '../src/lib/allDraftPreview.js';
const events=[{id:'e',name:'Poetry',is_published:true},{id:'u',name:'Unpublished',is_published:false}];
const drafts=[{id:'d',event_id:'e',status:'draft',student_id:'s'},{id:'d2',event_id:'u',status:'draft',team_id:'t'}];
const published=[{id:'p',event_id:'e',status:'published'}];
test('all saved drafts and published results appear, even if programme is unpublished',()=>{
 const state=assembleAllDraftPreview(drafts,events,[{id:'s',name:'Amina'}],[{id:'t',name:'Blue'}],published);
 assert.deepEqual(state.results.map(r=>r.id),['p','d','d2']);
 assert.equal(state.drafts[0].student_name,'Amina'); assert.equal(state.drafts[1].team_name,'Blue');
 assert.equal(state.drafts[1].event_is_published,false);
});
test('hide applies only to presentation and never hides a published result',()=>{
 const state=assembleAllDraftPreview(drafts,events,[],[],published);
 const hidden=visiblePreviewRows(state.results,['d','p']);
 assert.deepEqual(hidden.map(r=>r.id),['p','d2']);
 assert.deepEqual(state.drafts.map(r=>r.id),['d','d2']);
 assert.deepEqual(visiblePreviewRows(state.results,[]).map(r=>r.id),['p','d','d2']);
});
test('rejects non-drafts or missing event metadata rather than silently omitting rows',()=>{
 assert.throws(()=>assembleAllDraftPreview([{id:'x',event_id:'e',status:'published'}],events,[],[],[]));
 assert.throws(()=>assembleAllDraftPreview([{id:'x',event_id:'missing',status:'draft'}],events,[],[],[]));
});
