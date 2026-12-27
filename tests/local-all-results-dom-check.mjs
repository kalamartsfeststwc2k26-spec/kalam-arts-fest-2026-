// Fictional data and mocked dependencies; not a real browser or Supabase test.
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const plugin={name:'stubs',setup(build){
 for (const name of ['adminRows','publicRecords','supabaseClient','useAdminAccess']) build.onResolve({filter:new RegExp('/lib/'+name+'$')},()=>({path:name,namespace:'stub'}));
 build.onLoad({filter:/.*/,namespace:'stub'},args=>({loader:'js',contents:({
  useAdminAccess:`export function useAdminAccess(){return globalThis.__access}`,
  publicRecords:`export async function fetchResultsData(){globalThis.__reads++;return globalThis.__published}`,
  adminRows:`export async function readAllAdminRows(table,fields,configure){globalThis.__reads++;let ids=null,status=null;let q={in:(k,v)=>{ids=v;return q},eq:(k,v)=>{status=v;return q},order:()=>q};configure(q);return {data:(globalThis.__tables[table]||[]).filter(x=>(!ids||ids.includes(x.id))&&(!status||x.status===status)),error:null}}`,
  supabaseClient:`export const supabase={from:()=>({select:()=>({in:async()=>({data:[],error:null})})})}`
 })[args.path]}));
}};
await build({entryPoints:['src/pages/AllResultsPreviewPage.jsx'],outfile:'.preview-check/all-results.js',bundle:true,format:'esm',platform:'node',jsx:'automatic',external:['react','react/jsx-runtime','react-router-dom','lucide-react'],plugins:[plugin],logLevel:'silent'});
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
const React=(await import('react')).default; const {render,fireEvent,screen,waitFor,cleanup}=await import('@testing-library/react');
const {MemoryRouter}=await import('react-router-dom'); const {default:Page}=await import(pathToFileURL(resolve('.preview-check/all-results.js')));
const e=(id,name,pub)=>({id,name,is_published:pub,division:'D',competition_type:'On-stage',item_category:'Art'});
const d=(id,event_id,name,status)=>({id,event_id,student_id:id+'s',team_id:null,placement:1,grade:'A',points:5,status,published_at:status==='published'?'2026-01-01T00:00:00Z':null,student_name:name,event_name:'Poetry',division:'D',competition_type:'On-stage',item_category:'Art'});
const published=d('p','e1','Public Person','published'),draft=d('d','e1','Draft Person','draft'),unpublished=d('u','e2','Private Person','draft');
globalThis.__published=[published];globalThis.__tables={results:[draft,unpublished],events:[e('e1','Poetry',true),e('e2','Painting',false)],students:[{id:'ds',name:'Draft Person'},{id:'us',name:'Private Person'}],teams:[]};globalThis.__reads=0;
const access=(role,status='ready')=>({status,user:{id:'user'},profile:{role},retry(){}});const wrap=()=>React.createElement(MemoryRouter,null,React.createElement(Page));
globalThis.__access=access('group_admin');let v=render(wrap());assert.ok(screen.getByText(/Super Admin access is required/));assert.equal(globalThis.__reads,0);cleanup();
globalThis.__access=access('super_admin');v=render(wrap());await screen.findByText('Draft Person');assert.ok(screen.getByText('Public Person'));assert.ok(screen.getByText('Private Person'));assert.ok(screen.getAllByText(/programme unpublished/).length);
fireEvent.click(screen.getByText(/Choose drafts to hide/));fireEvent.click(screen.getByRole('checkbox',{name:/Hide Draft Person/}));
const articleText=()=>[...document.querySelectorAll('article')].map(x=>x.textContent).join(' ');
assert.ok(!articleText().includes('Draft Person'));assert.ok(articleText().includes('Public Person'));assert.ok(articleText().includes('Private Person'));
globalThis.__access=access('super_admin','rechecking');v.rerender(wrap());assert.ok(document.querySelector('fieldset').hidden);
globalThis.__access=access('super_admin','ready');v.rerender(wrap());await waitFor(()=>assert.ok(!document.querySelector('fieldset').hidden));assert.ok(!articleText().includes('Draft Person'));
fireEvent.click(screen.getByRole('checkbox',{name:/Hide Draft Person/}));assert.ok(articleText().includes('Draft Person'));cleanup();
console.log('PASS mocked role gate, complete display, unpublished warning, hide/restore and locked-state preservation; no live database or real browser tested.');
