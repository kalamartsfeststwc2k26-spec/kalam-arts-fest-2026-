import test from 'node:test';
import assert from 'node:assert/strict';
import { makeIndividualStandings, makeTeamStandings } from '../src/lib/rankings.js';
import { rankHomeResults } from '../src/lib/homeRanking.js';
import { buildTvModel } from '../src/lib/tvModel.js';

const scores = [30, 26, 20, 18, 18, 18, 16, 16, 14, 14, 14, 14, 12, 12, 10];
const rows = scores.map((points, index) => ({
  id: `r${index}`, student_id: `s${index}`, student_name: `Student ${String(index).padStart(2, '0')}`,
  event_id: `e${index}`, event_name: `Programme ${index}`, placement: 1,
  team_id: `t${index}`, team_name: `Team ${String(index).padStart(2, '0')}`,
  status: 'published', published_at: '2026-01-01T00:00:00Z', points,
}));
const expected = [1, 2, 3, 4, 4, 4, 5, 5, 6, 6, 6, 6, 7, 7, 8];

test('individual ranks advance once per distinct score without changing totals or ties', () => {
  const actual = makeIndividualStandings(rows);
  assert.deepEqual(actual.map(row => row.rank), expected);
  assert.deepEqual(actual.map(row => row.points), scores);
  assert.deepEqual(actual.map(row => row.tied), scores.map(score => scores.filter(x => x === score).length > 1));
  assert.deepEqual(makeIndividualStandings([]), []);
});

test('organiser-approved tie-breaks resolve ties before consecutive ranks are assigned', () => {
  const tied = [
    {...rows[0], points: 10, placement: 1},
    {...rows[1], points: 10, placement: 2},
    {...rows[2], points: 10, placement: 2},
    {...rows[3], points: 9, placement: 1},
  ];
  const rules = [{placement: 1, direction: 'desc', priority: 1}];
  const leaderboard = makeIndividualStandings(tied, rules);
  assert.deepEqual(leaderboard.map(row => row.rank), [1, 2, 2, 3]);
  const names = new Map(tied.map(row => [row.student_id, row.student_name]));
  const home = rankHomeResults(tied, 'student_id', 'points', names, 10, rules, [], {consecutive: true});
  assert.deepEqual(home.map(row => [row.id, row.points, row.rank]), leaderboard.map(row => [row.id, row.points, row.rank]));
});

test('team ranks keep the existing competition ranking', () => {
  const teams = rows.map(row => ({id: row.team_id, name: row.team_name}));
  const leaderboard = makeTeamStandings(teams, rows);
  const names = new Map(teams.map(row => [row.id, row.name]));
  const home = rankHomeResults(rows, 'team_id', 'points', names, 20);
  const competition = [1, 2, 3, 4, 4, 4, 7, 7, 9, 9, 9, 9, 13, 13, 15];
  assert.deepEqual(leaderboard.map(row => row.rank), competition);
  assert.deepEqual(home.map(row => row.rank), competition);
});

test('TV ranks match the leaderboard, preserve cutoff ties and exclude drafts', () => {
  const draft = {...rows[0], id:'draft', student_id:'draft', student_name:'Draft', points: 999, status:'draft'};
  const model = buildTvModel({results:[...rows, draft], teams:[]});
  const slides = model.slides.filter(slide => slide.type === 'individuals');
  const displayed = slides.flatMap(slide => slide.rows);
  assert.equal(slides.length, 2);
  assert.equal(slides[1].continued, true);
  assert.deepEqual(displayed.map(row => row.id), rows.slice(0,6).map(row => row.student_id));
  assert.deepEqual(displayed.map(row => row.rank), expected.slice(0,6));
  assert.ok(!model.publicIds.includes('draft'));
});

test('homepage individual ranks agree with leaderboard beyond ties', () => {
  const names = new Map(rows.map(row => [row.student_id, row.student_name]));
  const home = rankHomeResults(rows, 'student_id', 'points', names, 20, [], [], {consecutive: true});
  assert.deepEqual(home.map(row => [row.id, row.points, row.rank]), makeIndividualStandings(rows).map(row => [row.id, row.points, row.rank]));
});
