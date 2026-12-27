import { makeTeamStandings, sumTeamPoints } from './rankings.js';

// This function is presentation-only. Call it only after the existing
// Super Admin access check and database RLS have authorised the draft reads.
export function makeDraftTeamScores(teams, published, drafts, penalties) {
  if (![teams, published, drafts, penalties].every(Array.isArray)) throw new Error('Score data is incomplete. Refresh and review.');
  const teamIds = new Set();
  for (const team of teams) {
    if (!team?.id || !team.name || teamIds.has(String(team.id))) throw new Error('Team details are incomplete. Refresh and review.');
    teamIds.add(String(team.id));
  }
  const resultIds = new Set();
  for (const [rows, status] of [[published, 'published'], [drafts, 'draft']]) {
    for (const row of rows) {
      const points = row?.points == null || row.points === '' ? NaN : Number(row.points);
      if (!row?.id || resultIds.has(String(row.id))) throw new Error('A result changed during loading. Refresh and review.');
      if (row.status !== status || !row.team_id || !teamIds.has(String(row.team_id)) || !Number.isFinite(points) || points < 0 || !Number.isSafeInteger(Math.round(points * 100))) {
        throw new Error('A result has missing or invalid team or points information. Review results before announcing.');
      }
      resultIds.add(String(row.id));
    }
  }
  const penaltyIds = new Set();
  for (const penalty of penalties) {
    const amount = penalty?.deduction_points == null || penalty.deduction_points === '' ? NaN : Number(penalty.deduction_points);
    const id = String(penalty?.team_id || '');
    if (!id || !teamIds.has(id) || penaltyIds.has(id) || !Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
      throw new Error('Team minus-mark data is incomplete. Refresh and review.');
    }
    penaltyIds.add(id);
  }
  const publishedTotals = sumTeamPoints(published);
  const draftTotals = sumTeamPoints(drafts);
  const standings = makeTeamStandings(teams, [...published, ...drafts], [], penalties);
  if (standings.some(row => !Number.isSafeInteger(row.pointsCents) || !Number.isSafeInteger(publishedTotals.get(row.id) || 0) || !Number.isSafeInteger(draftTotals.get(row.id) || 0))) {
    throw new Error('Team total exceeds the supported range. Review results.');
  }
  return standings.map(row => ({
    id: row.id, name: row.name,
    publishedPoints: (publishedTotals.get(row.id) || 0) / 100,
    draftPoints: (draftTotals.get(row.id) || 0) / 100,
    deductionPoints: row.deductionPoints,
    total: row.points,
  }));
}
