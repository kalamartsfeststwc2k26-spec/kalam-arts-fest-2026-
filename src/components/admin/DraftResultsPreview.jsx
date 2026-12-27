import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ResultsView from '../ResultsView';
import { readAllAdminRows } from '../../lib/adminRows';
import { fetchResultsData } from '../../lib/publicRecords';
import { makeDraftPreview, samePublicResult } from '../../lib/draftPreviewData';
import { initialPreviewOrder, movePreviewEvent, movePreviewItem } from '../../lib/previewOrder';
import { supabase } from '../../lib/supabaseClient';

async function readIds(table, fields, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 100) {
    const batch = unique.slice(i, i + 100);
    const result = await readAllAdminRows(table, fields, q => q.in('id', batch).order('id'));
    if (result.error) throw new Error('Unable to load current preview data.');
    rows.push(...result.data);
  }
  return rows;
}

// Preview is read-only. Drafts are held in memory and never added to public queries.
export default function DraftResultsPreview({ selectedIds, onClose, onEdit, onPublished, accessReady = true }) {
  const dialog = useRef(null);
  const [state, setState] = useState({ status: 'loading', results: null, drafts: [] });
  const [version, setVersion] = useState(0);
  const [order, setOrder] = useState([]);
  const [working, setWorking] = useState(false);
  const [publishError, setPublishError] = useState('');
  // Close the top-layer dialog before paint while access is rechecked. Keep
  // component state so the private order is preserved if verification succeeds.
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (accessReady && !node.open) node.showModal();
    if (!accessReady && node.open) node.close();
  }, [accessReady]);
  useEffect(() => {
    let active = true;
    async function load() {
      setState({ status: 'loading', results: null, drafts: [] });
      try {
        const [published, resultRows] = await Promise.all([
          fetchResultsData(),
          readIds('results', 'id,event_id,student_id,team_id,placement,grade,status,published_at,points,points_explanation,points_source,edit_revision', selectedIds),
        ]);
        const [eventRows, studentRows, teamRows] = await Promise.all([
          readIds('events', 'id,name,division,competition_type,scoring_category,item_category,is_published', resultRows.map(row => row.event_id)),
          readIds('students', 'id,name', resultRows.map(row => row.student_id)),
          readIds('teams', 'id,name', resultRows.map(row => row.team_id)),
        ]);
        const { drafts, results } = makeDraftPreview(selectedIds, resultRows, eventRows, studentRows, teamRows, published);
        const publicVersions = await readIds('results', 'id,event_id,student_id,team_id,placement,grade,points,status,published_at,edit_revision', published.map(row => row.id));
        const publicById = new Map(publicVersions.map(row => [row.id, row]));
        if (publicVersions.length !== published.length || published.some(row => !samePublicResult(row, publicById.get(row.id)))) throw new Error('Published results changed. Refresh and review.');
        const versions = [...publicVersions, ...drafts].map(row => ({ id: row.id, revision: row.edit_revision }));
        if (versions.some(row => !Number.isSafeInteger(row.revision) || row.revision < 1)) throw new Error('Result versions are unavailable. Contact the administrator.');
        const newOrder = initialPreviewOrder(results);
        if (newOrder.some(group => !group.event_id)) throw new Error('A programme is unavailable. Refresh and review.');
        if (active) { setOrder(newOrder); setPublishError(''); setState({ status: 'ready', results, drafts, versions }); }
      } catch (error) { if (active) setState({ status: 'error', error, results: null, drafts: [] }); }
    }
    load();
    return () => { active = false; };
  }, [selectedIds, version]);
  async function publishOrdered() {
    if (working || state.status !== 'ready') return;
    if (!window.confirm(`Publish ${selectedIds.length} selected draft result(s) and apply this public display order? Unselected drafts stay private.`)) return;
    setWorking(true); setPublishError('');
    try {
      const { data, error } = await supabase.rpc('publish_preview_with_order', { p_ids: selectedIds, p_groups: order, p_versions: state.versions });
      if (error) throw error;
      onPublished(data);
    } catch {
      setPublishError('Publication could not be confirmed. Close and refresh the results list before retrying.');
      setState(current => ({ ...current, status: 'error', error: new Error('The preview may be out of date. Close and refresh the results list.') }));
    } finally { setWorking(false); }
  }
  return <dialog ref={dialog} hidden={!accessReady} onCancel={e => { e.preventDefault(); if (!working) onClose(); }} aria-label="Private draft results preview" className="max-h-[94vh] w-[96vw] max-w-[1240px] overflow-y-auto rounded-panel border border-line bg-page p-0 shadow-xl backdrop:bg-black/60">
    <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white p-4">
      <div><strong>Private draft preview — not published</strong><p className="text-xs text-muted">Publication time will be assigned when published. Order applies only when you publish from this preview.</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={publishOrdered} disabled={working || state.status !== 'ready'} className="rounded-xl bg-burgundy px-4 py-2 font-bold text-white disabled:opacity-50">{working ? 'Publishing…' : 'Publish and apply order'}</button><button type="button" onClick={onClose} disabled={working} className="rounded-xl border border-line px-4 py-2 font-bold">Close preview</button></div>
    </div>
    {publishError && <p role="alert" className="mx-5 mt-4 text-sm text-burgundy">{publishError}</p>}
    {state.status === 'ready' && <p className="mx-5 mt-4 text-xs text-muted">Use arrows to arrange programmes and results. Display order does not change places or points. Filters may hide items in the order.</p>}
    <ResultsView privatePreview status={state.status} results={state.results} error={state.error} refresh={() => setVersion(v => v + 1)} customOrder={order} orderControls={working ? null : { moveEvent: (id, direction) => setOrder(o => movePreviewEvent(o,id,direction)), moveItem: (event,id,direction) => setOrder(o => movePreviewItem(o,event,id,direction)), edit: id => { const draft = state.drafts.find(r => r.id === id); if (draft && window.confirm('Editing opens the result form and discards the current preview order. Continue?')) onEdit(draft); } }} />
  </dialog>;
}
