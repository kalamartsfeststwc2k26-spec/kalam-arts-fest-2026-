import { formatPoints } from '../../lib/rankings';
import { formatIndiaTimestamp } from '../../lib/indiaTime';

export default function DraftTeamScores({ score, refresh }) {
  const max = Math.max(0, ...(score.rows || []).map(row => row.total));
  return <section aria-labelledby="draft-team-scores-title" className="mt-5 rounded-panel border border-line bg-white p-5 shadow-soft sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="draft-team-scores-title" className="text-lg font-bold text-navy">Team scores including drafts</h2>
        <p className="mt-1 text-sm font-semibold text-burgundy">Private preview · not the public leaderboard</p>
      </div>
      <button type="button" onClick={refresh} disabled={score.status === 'loading'} className="rounded-full border border-line bg-white px-4 py-2 text-sm font-bold text-navy disabled:opacity-50">Refresh scores</button>
    </div>
    <p className="mt-3 text-sm text-muted">Published points + all saved draft points − team minus marks. Hiding drafts below does not change these totals.</p>
    <p className="mt-2 text-xs text-muted">Preview data is read in separate requests, not as one atomic snapshot. Refresh after saves or concurrent changes and verify before announcing. Unsaved form entries are not included.</p>
    {score.status === 'loading' && <p role="status" className="mt-4 text-sm">Loading team scores…</p>}
    {score.status === 'error' && <p role="alert" className="mt-4 text-sm font-semibold text-burgundy">Scores unavailable: {score.message}</p>}
    {score.status === 'ready' && <>
      <p className="mt-3 text-xs text-muted">Loaded {formatIndiaTimestamp(score.loadedAt, 'time unavailable')} · {score.unpublishedDrafts} {score.unpublishedDrafts === 1 ? 'draft is' : 'drafts are'} from unpublished programmes and included.</p>
      {!score.rows.length ? <p className="mt-4 text-sm text-muted">No teams available.</p> : <ul className="mt-4 space-y-4">
        {score.rows.map(row => <li key={row.id} className="rounded-xl border border-line bg-paper p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="break-words font-bold text-navy">{row.name}</span><strong className="tabular-nums text-navy">{formatPoints(row.total)} pts</strong></div>
          <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-burgundy" style={{ width: `${max > 0 ? Math.max(0, row.total) / max * 100 : 0}%` }} /></div>
          <p className="mt-2 text-xs text-muted">Published {formatPoints(row.publishedPoints)} + Draft {formatPoints(row.draftPoints)} − Minus {formatPoints(row.deductionPoints)} = {formatPoints(row.total)} pts</p>
        </li>)}
      </ul>}
    </>}
  </section>;
}
