// Local mocked DOM check; not a substitute for authenticated real-browser testing.
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const plugin={name:'stubs',setup(build){
  for (const name of ['adminRows','publicRecords','supabaseClient']) build.onResolve({filter:new RegExp('/lib/'+name+'$')},()=>({path:name,namespace:'stub'}));
  build.onLoad({filter:/.*/,namespace:'stub'},args=>({loader:'js',contents:({
    adminRows:`export async function readAllAdminRows(table,fields,configure){let ids=[];let q={in:(k,v)=>{ids=v;return q},order:()=>q};configure(q);return {data:(globalThis.__tables[table]||[]).filter(x=>ids.includes(x.id)),error:null}}`,
    publicRecords:`export async function fetchResultsData(){return globalThis.__published}`,
    supabaseClient:`export const supabase={rpc:async(name,args)=>{globalThis.__call={name,args};return {data:1,error:null}},from:()=>({select:()=>({in:async()=>({data:[],error:null})})})}`
  })[args.path]}));
}};
await build({entryPoints:['src/components/admin/DraftResultsPreview.jsx'],outfile:'.preview-check/preview.js',bundle:true,format:'esm',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime','react-router-dom','lucide-react'],plugins:[plugin],logLevel:'silent'});
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.confirm=()=>true;
const React=(await import('react')).default;const {render,fireEvent,screen,within,waitFor,cleanup}=await import('@testing-library/react');
const {MemoryRouter}=await import('react-router-dom');const {default:Preview}=await import(pathToFileURL(resolve('.preview-check/preview.js')));
const event=(id,name)=>({id,name,is_published:true,division:'D',competition_type:'On-stage',item_category:'Art'});
const result=(id,event_id,name,placement,status)=>({id,event_id,student_id:id+'s',team_id:null,placement,grade:'A',points:10,status,published_at:status==='published'?'2026-01-01T00:00:00+00:00':null,student_name:name,event_name:event_id==='e1'?'Poetry':'Drawing',division:'D',competition_type:'On-stage',item_category:'Art',edit_revision:1});
const published1=result('p1','e1','Amina',1,'published'), published2=result('p2','e2','Bilal',1,'published'), draft=result('d1','e1','Fathima',2,'draft');
globalThis.__published=[published1,published2];globalThis.__tables={results:[published1,published2,draft],events:[event('e1','Poetry'),event('e2','Drawing')],students:[{id:'d1s',name:'Fathima'}],teams:[]};globalThis.__call=null;let done=0;
let accessReady=true; const selectedIds=['d1']; const make=()=>React.createElement(MemoryRouter,null,React.createElement(Preview,{selectedIds,onClose(){},onEdit(){},onPublished(n){done=n},accessReady})); const view=render(make());
await screen.findByText('Fathima');assert.equal(globalThis.__call,null);
const article=screen.getByText('Fathima').closest('article');assert.deepEqual(within(article).getAllByText(/Place [12]/).map(x=>x.textContent),['Place 1','Place 2']);
fireEvent.click(screen.getByRole('button',{name:'Move Fathima up'}));assert.deepEqual(within(article).getAllByText(/Place [12]/).map(x=>x.textContent),['Place 2','Place 1']);
accessReady=false;view.rerender(make());assert.equal(document.querySelector('dialog').open,false);assert.equal(document.querySelector('dialog').hidden,true);accessReady=true;view.rerender(make());assert.equal(document.querySelector('dialog').open,true);assert.deepEqual(within(article).getAllByText(/Place [12]/).map(x=>x.textContent),['Place 2','Place 1']);
fireEvent.click(screen.getByRole('button',{name:'Publish and apply order'}));await waitFor(()=>assert.equal(done,1));
assert.equal(globalThis.__call.name,'publish_preview_with_order');assert.deepEqual(globalThis.__call.args.p_ids,['d1']);
assert.deepEqual(globalThis.__call.args.p_groups.find(x=>x.event_id==='e1').result_ids,['d1','p1']);assert.equal(globalThis.__call.args.p_versions.length,3);
cleanup();console.log('PASS mocked preview display, move controls and atomic-publication payload. No real browser or live database tested.');
