import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ResultsView from '../components/ResultsView';
import LoadingInline from '../components/LoadingInline';
import DraftTeamScores from '../components/admin/DraftTeamScores';
import { makeDraftTeamScores } from '../lib/draftTeamScores';
import { readAllAdminRows } from '../lib/adminRows';
import { fetchResultsData } from '../lib/publicRecords';
import { assembleAllDraftPreview, visiblePreviewRows } from '../lib/allDraftPreview';
import { useAdminAccess } from '../lib/useAdminAccess';

async function readIds(table, fields, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 100) {
    const batch = unique.slice(i, i + 100);
    const result = await readAllAdminRows(table, fields, q => q.in('id', batch).order('id'));
    if (result.error) throw new Error('Preview details could not be loaded.');
    rows.push(...result.data);
  }
  return rows;
}

function PreviewContents() {
  const [state, setState] = useState({ status: 'loading', results: [], drafts: [] });
  const [hiddenIds, setHiddenIds] = useState([]);
  const [score, setScore] = useState({ status: 'loading', rows: [] });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setState({ status: 'loading', results: [], drafts: [] });
      setScore({ status: 'loading', rows: [] });
      try {
        const [published, draftResponse, scoreTeams, scorePenalties] = await Promise.all([
          fetchResultsData(),
          readAllAdminRows('results', 'id,event_id,student_id,team_id,placement,grade,points,status,published_at', q => q.eq('status','draft').order('id')),
          readAllAdminRows('teams', 'id,name', q => q.order('id')).catch(error => ({ error })),
          readAllAdminRows('public_team_penalty_totals', 'team_id,deduction_points', q => q.order('team_id')).catch(error => ({ error })),
        ]);
        if (draftResponse.error) throw new Error('Draft results could not be loaded.');
        const drafts = draftResponse.data;
        const [events, students, teams] = await Promise.all([
          readIds('events','id,name,division,competition_type,scoring_category,item_category,is_published',drafts.map(r => r.event_id)),
          readIds('students','id,name',drafts.map(r => r.student_id)),
          readIds('teams','id,name',drafts.map(r => r.team_id)),
        ]);
        const combined = assembleAllDraftPreview(drafts, events, students, teams, published);
        if (active) {
          setState({ status:'ready', ...combined });
          try {
            if (scoreTeams.error || scorePenalties.error) throw new Error('Team or minus-mark data could not be loaded. Refresh and try again.');
            const rows = makeDraftTeamScores(scoreTeams.data, published, combined.drafts, scorePenalties.data);
            setScore({ status: 'ready', rows, loadedAt: new Date().toISOString(), unpublishedDrafts: combined.drafts.filter(row => !row.event_is_published).length });
          } catch (scoreError) { setScore({ status: 'error', rows: [], message: scoreError.message }); }
        }
      } catch (error) {
        if (active) {
          setState({ status:'error', error, results:[], drafts:[] });
          setScore({ status:'error', rows:[], message:'Result data could not be loaded. Refresh and try again.' });
        }
      }
    }
    load();
    return () => { active = false; };
  }, [version]);
  const visible = useMemo(() => visiblePreviewRows(state.results, hiddenIds), [state.results, hiddenIds]);
  function toggleHidden(id, checked) {
    setHiddenIds(current => checked ? [...new Set([...current, id])] : current.filter(item => item !== id));
  }
  return <>
    <div className="mx-auto max-w-[1120px] px-5 pt-8 sm:px-8 lg:px-10">
      <div className="rounded-panel border border-line bg-white p-5 shadow-soft">
        <p className="font-bold text-navy">Private preview — drafts are not public</p>
        <p className="mt-2 text-sm text-muted">All published results and saved drafts are shown. Tick a draft to hide it from this view only. Hiding does not select, publish or change any result.</p>
        <p className="mt-2 text-sm text-muted">To edit or publish, return to Results and use the existing controls. Hiding a draft here does not change what is selected for publication.</p>
        <Link to="/admin/dashboard" state={{ openResults: true }} className="mt-3 inline-block font-bold text-burgundy underline">Back to Results</Link>
        {state.status === 'ready' && <details className="mt-4"><summary className="cursor-pointer text-sm font-bold">Choose drafts to hide ({hiddenIds.filter(id => state.drafts.some(row => row.id === id)).length} hidden)</summary>
          {state.drafts.length === 0 ? <p className="mt-3 text-sm text-muted">There are no saved drafts.</p> : <ul className="mt-3 max-h-64 space-y-2 overflow-auto">{state.drafts.map(row => <li key={row.id}><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={hiddenIds.includes(row.id)} onChange={e => toggleHidden(row.id,e.target.checked)} /><span>Hide {row.student_name || row.team_name || 'recipient'} · {row.event_name} · Place {row.placement ?? '—'} · ID {row.id}{!row.event_is_published ? ' · programme unpublished' : ''}</span></label></li>)}</ul>}
        </details>}
      </div>
      <DraftTeamScores score={score} refresh={() => setVersion(v => v + 1)} />
    </div>
    <ResultsView privatePreview status={state.status} results={visible} error={state.error} refresh={() => setVersion(v => v + 1)} />
  </>;
}

export default function AllResultsPreviewPage() {
  const access = useAdminAccess();
  const authorized = access.user && access.profile?.role === 'super_admin' && ['ready','rechecking','suspended'].includes(access.status);
  const locked = access.status !== 'ready';
  return <div>
    {access.status === 'loading' && <div className="p-8"><LoadingInline label="Verifying Super Admin access…" /></div>}
    {(access.status === 'denied' || access.status === 'error' || (access.status === 'ready' && access.profile?.role !== 'super_admin')) && <div role="alert" className="mx-auto max-w-[1120px] p-8"><p>Super Admin access is required for this private preview.</p><Link to="/admin/login" className="font-bold text-burgundy underline">Admin sign in</Link></div>}
    {authorized && <>
      {locked && <div role="alert" className="mx-auto max-w-[1120px] p-8">Access is being rechecked. The private preview is hidden and actions are disabled. {access.status === 'suspended' && <button onClick={access.retry} className="font-bold underline">Retry</button>}</div>}
      <fieldset disabled={locked} hidden={locked} ref={node => { if (node) node.inert = locked; }} aria-busy={locked}><PreviewContents key={access.user.id} /></fieldset>
    </>}
  </div>;
}
