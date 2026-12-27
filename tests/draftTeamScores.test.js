import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeDraftTeamScores } from '../src/lib/draftTeamScores.js';
import { makeTeamStandings } from '../src/lib/rankings.js';
import { visiblePreviewRows } from '../src/lib/allDraftPreview.js';

const teams = [{id:'a',name:'Alpha'}, {id:'b',name:'Beta'}, {id:'c',name:'Gamma'}];
const pub = [{id:'p1',team_id:'a',points:100,status:'published'}, {id:'p2',team_id:'b',points:12.25,status:'published'}];
const drafts = [{id:'d1',team_id:'a',points:25.5,status:'draft',event_is_published:false}, {id:'d2',team_id:'b',points:2,status:'draft'}];
const penalties = [{team_id:'a',deduction_points:5},{team_id:'b',deduction_points:20}];

test('adds published and all draft points and subtracts team minus marks', () => {
  const rows = makeDraftTeamScores(teams, pub, drafts, penalties);
  assert.deepEqual(rows.map(r => [r.id,r.publishedPoints,r.draftPoints,r.deductionPoints,r.total]), [
    ['a',100,25.5,5,120.5], ['c',0,0,0,0], ['b',12.25,2,20,-5.75],
  ]);
  assert.deepEqual(rows.map(r=>[r.id,r.total]), makeTeamStandings(teams,[...pub,...drafts],[],penalties).map(r=>[r.id,r.points]));
});

test('hiding a draft only changes displayed rows, never the score', () => {
  const full = [...pub,...drafts];
  assert.equal(visiblePreviewRows(full,['d1']).length,3);
  assert.equal(makeDraftTeamScores(teams,pub,drafts,penalties).find(r=>r.id==='a').total,120.5);
});

test('same result cannot be counted twice when its status changes while loading', () => {
  assert.throws(() => makeDraftTeamScores(teams,pub,[{...drafts[0],id:'p1'}],penalties), /changed during loading/);
  assert.throws(() => makeDraftTeamScores(teams,pub,[drafts[0],drafts[0]],penalties), /changed during loading/);
});

test('saved result without a known team, valid points, id or correct status blocks all scores', () => {
  for (const bad of [
    {...drafts[0], team_id:null}, {...drafts[0],team_id:'unknown'}, {...drafts[0], points:null},
    {...drafts[0], points:-1}, {...drafts[0], points:'bad'}, {...drafts[0],id:null}, {...drafts[0],status:'retracted'},
  ]) assert.throws(() => makeDraftTeamScores(teams,pub,[bad],penalties));
});

test('missing, duplicate or invalid penalty data blocks scores instead of silently understating minus marks', () => {
  assert.throws(() => makeDraftTeamScores(teams,pub,drafts,null));
  assert.throws(() => makeDraftTeamScores(teams,pub,drafts,[penalties[0],penalties[0]]));
  for(const deduction_points of [null,-1,'invalid']) assert.throws(() => makeDraftTeamScores(teams,pub,drafts,[{team_id:'a',deduction_points}]));
  assert.throws(() => makeDraftTeamScores(teams,pub,drafts,[{team_id:'unknown',deduction_points:1}]));
});

test('zero and equal totals remain visible, values are stable and no rank tie is assumed', () => {
  assert.deepEqual(makeDraftTeamScores(teams,[],[],[]).map(x=>[x.id,x.total]),[['a',0],['b',0],['c',0]]);
});

test('score section is inside the existing super-admin gate and uses all drafts, not the hidden display rows', async () => {
  const page = await readFile(new URL('../src/pages/AllResultsPreviewPage.jsx',import.meta.url),'utf8');
  const bar = await readFile(new URL('../src/components/admin/DraftTeamScores.jsx',import.meta.url),'utf8');
  assert.match(page,/access\.profile\?\.role === 'super_admin'/);
  assert.match(page,/hidden=\{locked\}/);
  assert.match(page,/makeDraftTeamScores\(scoreTeams\.data, published, combined\.drafts, scorePenalties\.data\)/);
  assert.doesNotMatch(page,/makeDraftTeamScores\([^\n]*visible/);
  assert.doesNotMatch(page,/\.rpc\(|\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
  assert.match(bar,/not as one atomic snapshot/);
});
