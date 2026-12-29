import { DEFAULT_TV_PROGRAMME_COUNT, validTvProgrammeCount } from './tvSettings.js';
import { groupPublicResults } from './groupPublicResults.js';
import { makeIndividualStandings, makeTeamStandings } from './rankings.js';

const chunks = (rows, size) => {
  const result = [];
  for (let i = 0; i < rows.length; i += size) result.push(rows.slice(i, i + size));
  return result;
};

// Never infer identity from a name. This is a second defensive check in addition
// to the database view's published-result and published-event restriction.
export function publicTvResults(rows = []) {
  return rows.filter(row => row && row.status === 'published' && row.published_at &&
    Number.isFinite(Date.parse(row.published_at)) && typeof row.event_id === 'string' && row.event_id.trim());
}

export function hasWithdrawn(previousIds = [], nextIds = []) {
  const published = new Set(nextIds);
  return previousIds.some(id => !published.has(id));
}

export function buildTvModel(raw, programmeCount = DEFAULT_TV_PROGRAMME_COUNT) {
  const limit = validTvProgrammeCount(programmeCount) ? programmeCount : DEFAULT_TV_PROGRAMME_COUNT;
  const results = publicTvResults(raw?.results || []);
  const rules = raw?.tieBreakers || [];
  const scopeRules = scope => rules.filter(rule => rule.scope === scope && (!rule.division || rule.division === 'Mahdhiyya'));
  const groups = groupPublicResults(results).slice(0, limit);
  const programmeSlides = [];
  for (const group of groups) {
    const placements = [1, 2, 3].map(place => group.rows.filter(row => Number(row.placement) === place));
    // One slot for each podium position on the first screen. Extra tied
    // participants are shown on continuation screens, never silently dropped.
    const first = placements.map((rows, i) => rows[0] || { placeholder: true, placement: i + 1 });
    const remainder = placements.flatMap(rows => rows.slice(1));
    const title = group.rows[0]?.event_name || 'Programme unavailable';
    programmeSlides.push({ type: 'programme', key: group.key, title, rows: first, continued: false });
    chunks(remainder, 3).forEach((rows, index) => programmeSlides.push({ type: 'programme', key: `${group.key}:more:${index}`, title, rows, continued: true }));
  }
  for (let i = groups.length; i < limit; i += 1) {
    programmeSlides.push({ type: 'programme-empty', key: `waiting:${i}` });
  }
  const teamScored = results.some(row => Number(row.points) > 0 && row.team_id != null) || (raw?.penalties || []).length > 0;
  const individualScored = results.some(row => Number(row.points) > 0 && row.student_id != null);
  const teams = teamScored ? makeTeamStandings(raw?.teams || [], results, scopeRules('teams'), raw?.penalties || []) : [];
  const individuals = individualScored ? makeIndividualStandings(results, scopeRules('individuals')) : [];
  // Retain every individual tied with fifth place, even if this requires pages.
  const cutoff = individuals[Math.min(4, individuals.length - 1)]?.rank;
  const top = cutoff == null ? [] : individuals.filter(row => row.rank <= cutoff);
  const individualSlides = top.length ? chunks(top, 5).map((rows, index) => ({ type: 'individuals', key: `individuals:${index}`, rows, continued: index > 0 })) : [{ type: 'individuals', key: 'individuals:empty', rows: [] }];
  const teamSlides = teams.length ? chunks(teams, 3).map((rows, index) => ({ type: 'teams', key: `teams:${index}`, rows, continued: index > 0 })) : [{ type: 'teams', key: 'teams:empty', rows: [] }];
  const slides = [{ type: 'opening', key: 'opening' }, ...programmeSlides, ...individualSlides, ...teamSlides];
  const wanted = new Set();
  programmeSlides.forEach(slide => slide.rows?.forEach(row => row.student_id && wanted.add(String(row.student_id))));
  top.forEach(row => wanted.add(String(row.id)));
  return { slides, publicIds: results.map(row => String(row.id)), photoRows: results.filter(row => row.student_id && wanted.has(String(row.student_id))) };
}
