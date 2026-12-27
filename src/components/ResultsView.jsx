import { groupPublicResults } from '../lib/groupPublicResults';
import { formatIndiaTimestamp } from '../lib/indiaTime';
import { friendlyQueryError } from '../lib/friendlyError';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, RefreshCw, Search, Users } from 'lucide-react';
import DataState from './DataState';
import IdentityImage from './IdentityImage';
import { supabase } from '../lib/supabaseClient';
import { fetchResultStudentPhotos } from '../lib/resultStudentPhotos';
import SectionHeading from './SectionHeading';
import SelectField from './SelectField';
import { COMPETITION_TYPES } from '../constants/branding';
import { categoryStyle } from '../constants/festivalTheme';
import { formatPoints } from '../lib/rankings';

function publishedDate(value) {
  return formatIndiaTimestamp(value, 'Publication time unavailable');
}
export default function ResultsView({ status, results, error, refresh, privatePreview = false, customOrder = null, orderControls = null }) {
  const [photos, setPhotos] = useState({});
  useEffect(() => {
    let active = true;
    setPhotos({});
    if (results?.length) fetchResultStudentPhotos(supabase, results).then(data => { if (active) setPhotos(data); });
    return () => { active = false; };
  }, [results]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [grade, setGrade] = useState('');
  const grades = useMemo(() => [...new Set((results || []).map(row => row.grade).filter(Boolean))].sort(), [results]);
  const groups = useMemo(() => groupPublicResults(results, { query, type, grade, customOrder }), [results, query, type, grade, customOrder]);
  const visibleCount = groups.reduce((total, group) => total + group.rows.length, 0);
  return <div className="mx-auto max-w-[1120px] px-5 pb-24 pt-10 sm:px-8 sm:pt-14 lg:px-10">
    <div className="flex flex-wrap items-end justify-between gap-4"><SectionHeading eyebrow={privatePreview ? "Private preview / KALAM 2K26" : "Published / KALAM 2K26"} title="Results" description={privatePreview ? "Preview drafts together with published results." : "Search officially published results by event, student or team."} /><button onClick={refresh} className="mb-8 inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2.5 text-xs font-bold text-navy hover:bg-page"><RefreshCw size={14} aria-hidden="true" />Refresh</button></div>
    <div role="group" aria-label="Filter results by competition category" className="mb-5 flex gap-2 overflow-x-auto pb-2">{['',...COMPETITION_TYPES].map(item=><button key={item||'all'} type="button" aria-pressed={type===item} onClick={()=>setType(item)} className={`shrink-0 rounded-full border px-4 py-2.5 text-[13px] font-semibold ${type===item?'border-clay-700 bg-clay-700 text-white':'border-line bg-white text-muted hover:text-clay-800'}`}>{item||'All'}</button>)}</div>
    <div className="mb-7 grid gap-4 rounded-panel border border-line bg-white p-5 shadow-panel sm:grid-cols-2 sm:p-6"><label htmlFor="result-query" className="block text-sm font-semibold text-ink">Search results<div className="relative mt-2"><Search size={17} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input id="result-query" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Event, student or team" className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-3 text-sm text-ink placeholder:text-muted focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy" /></div></label><SelectField id="results-grade" label="Grade" options={grades} value={grade} onChange={e => setGrade(e.target.value)} /></div>
    {status === 'loading' ? <DataState status="loading" /> : status === 'offline' ? <DataState status="offline" onRetry={refresh} /> : status === 'error' ? <DataState status="error" description={friendlyQueryError(error)} onRetry={refresh} /> : !visibleCount ? <DataState status="empty" title={results?.length ? 'No matching results' : privatePreview ? 'No results visible' : 'No results published yet'} description={results?.length ? 'Try changing your search or filters.' : privatePreview ? 'Show a hidden draft or refresh the preview.' : 'Published results will appear here when available.'} /> : <>
      <p className="mb-4 text-xs font-semibold tabular-nums text-muted" aria-live="polite">{visibleCount} {visibleCount === 1 ? 'result' : 'results'} across {groups.length} {groups.length === 1 ? 'programme' : 'programmes'} · {customOrder || results?.some(row => row.event_order != null) ? 'custom display order' : 'newest matching programme first'}</p>
      <div className="grid gap-4">{groups.map(group => {
        const first = group.rows[0];
        const filtered = group.rows.length < group.total;
        return <article key={group.key} className="rounded-panel border border-line bg-white/80 p-4 shadow-soft backdrop-blur-sm sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${categoryStyle(first.competition_type).chip}`}>{first.competition_type}</p>
              <p className="mt-2 text-xs text-muted">{first.item_category} · {first.division}</p>
              {group.eventId && first.event_is_published !== false ? <Link to={`/events/${encodeURIComponent(group.eventId)}`} className="mt-1 inline-block break-words text-lg font-bold text-navy hover:text-burgundy hover:underline">{first.event_name}</Link> : <h2 className="mt-1 break-words text-lg font-bold text-navy">{first.event_name || 'Programme unavailable'}</h2>}
            </div>
            {orderControls && <div className="flex gap-2"><button type="button" onClick={() => orderControls.moveEvent(group.eventId, -1)} aria-label={`Move ${first.event_name} up`} className="rounded border border-line bg-white px-2 py-1 text-xs">Programme ↑</button><button type="button" onClick={() => orderControls.moveEvent(group.eventId, 1)} aria-label={`Move ${first.event_name} down`} className="rounded border border-line bg-white px-2 py-1 text-xs">Programme ↓</button></div>}
            <p className="text-xs font-semibold text-muted">{filtered ? `Filtered: ${group.rows.length} of ${group.total} ${privatePreview ? '' : 'published '}results` : `${group.rows.length} ${privatePreview ? '' : 'published '}${group.rows.length === 1 ? 'result' : 'results'}`}</p>
          </div>
          {group.sharedPublishedAt && <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted"><CalendarDays size={13} aria-hidden="true" />{filtered ? 'Shown results published: ' : 'Published: '}{publishedDate(group.sharedPublishedAt)}</p>}
          <ul className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:gap-4 md:grid-cols-3">{group.rows.map(row => <li key={row.id} className="min-w-0 rounded-tile border border-white/80 bg-white/60 p-4 shadow-panel backdrop-blur-sm sm:p-5">
            {orderControls && <div className="mb-2 flex flex-wrap gap-2"><button type="button" onClick={() => orderControls.moveItem(group.eventId,row.id,-1)} aria-label={`Move ${row.student_name || row.team_name} up`} className="rounded border border-line px-2 py-1 text-xs">↑</button><button type="button" onClick={() => orderControls.moveItem(group.eventId,row.id,1)} aria-label={`Move ${row.student_name || row.team_name} down`} className="rounded border border-line px-2 py-1 text-xs">↓</button>{row.status === 'draft' && <button type="button" onClick={() => orderControls.edit(row.id)} className="rounded border border-line px-2 py-1 text-xs">Edit draft</button>}</div>}
            <div className="flex items-start justify-between gap-2">
              {privatePreview && row.status === 'draft' && <span className="rounded-full bg-page px-2 py-1 text-xs font-bold text-burgundy">Draft{row.event_is_published === false ? ' · programme unpublished' : ''}</span>}
              <span className="rounded-full border border-line bg-paper/90 px-3 py-1 text-xs font-bold text-clay-800">{row.placement == null ? 'Place —' : `Place ${row.placement}`}</span>
              {row.grade && <span className="rounded-full border border-line bg-white/80 px-3 py-1 text-xs font-semibold text-muted">Grade {row.grade}</span>}
            </div>
            <div className="mt-4 flex min-w-0 items-center gap-4 md:flex-col md:text-center">
              {row.student_id && <IdentityImage src={photos[row.student_id]} name={row.student_name || 'Student'} kind="student" className="h-24 w-24" />}
              {!row.student_id && <span aria-hidden="true" className="grid h-24 w-24 shrink-0 place-items-center rounded-xl border border-line bg-page text-burgundy"><Users size={32} strokeWidth={1.5} /></span>}
              <div className="min-w-0">
                <p className="break-words text-base font-bold leading-snug text-navy">{row.student_name || row.team_name || 'Recipient not listed'}</p>
                {row.student_name && row.team_name && <p className="mt-1 break-words text-sm text-muted">Team: {row.team_name}</p>}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-t border-line pt-3 md:justify-center">
              <span className="whitespace-nowrap text-lg font-extrabold tabular-nums text-navy">{row.points == null ? '—' : formatPoints(Number(row.points))} <span className="text-xs font-medium text-muted">pts</span></span>
              {!group.sharedPublishedAt && <p className="inline-flex items-center gap-1.5 text-xs text-muted"><CalendarDays size={13} aria-hidden="true" />{publishedDate(row.published_at)}</p>}
            </div>
          </li>)}</ul>
        </article>;
      })}</div>
    </>}
  </div>;
}
