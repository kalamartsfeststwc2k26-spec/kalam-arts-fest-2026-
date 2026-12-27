import DraftResultsPreview from './DraftResultsPreview';
import SearchableSelect from './SearchableSelect';
import { distinguishResultOptions } from '../../lib/resultSelectorOptions';
import IndiaDateTimeInput from './IndiaDateTimeInput';
import { indiaInputToIso } from '../../lib/indiaTime';
import AdminSearch from './AdminSearch';
import { matchesAdminSearch } from '../../lib/adminSearch';
import { mutationError } from '../../lib/adminMutation';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingInline from '../LoadingInline';
import { supabase } from '../../lib/supabaseClient';
import { readAllAdminRows } from '../../lib/adminRows';
import { fetchResultsData } from '../../lib/publicRecords';
import { eventScoringKey } from '../../lib/scoringKey';
import { evaluateDraftSelection } from '../../lib/resultsPublication';
import { formatAdminTimestamp, loadLastEdits } from '../../lib/adminMetadata';

const blank = {
  event_id: '',
  student_id: '',
  team_id: '',
  placement: '',
  grade: '',
  status: 'draft',
  published_at: '',
  points_source: 'calculated',
  points: '',
  points_explanation: '',
};

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy';


export default function ResultsManager({ lookups, onChange, accessReady = true }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blank);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [editing, setEditing] = useState(null);
  const [editingRevision, setEditingRevision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState('');
  const [readError, setReadError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastEdits, setLastEdits] = useState(new Map());
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewIds, setPreviewIds] = useState(null);
  const [preview, setPreview] = useState({
    status: 'idle',
    data: null,
    message: '',
  });

  async function load() {
    setLoading(true);

    const { data, error: queryError } = await readAllAdminRows(
      'results',
      '*',
      query => query.order('created_at', { ascending: false }).order('id')
    );

    if (queryError) {
      setReadError('Could not load result records. Please retry.');
    } else {
      setRows(data);
      setReadError('');
      setSelectedIds([]);
      setLastEdits(await loadLastEdits('results'));
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const event = useMemo(
    () => (lookups.events || []).find(item => item.id === form.event_id),
    [lookups.events, form.event_id]
  );

  const key = eventScoringKey(event);

  useEffect(() => {
    if (form.points_source !== 'calculated') {
      setPreview({ status: 'idle', data: null, message: '' });
      return;
    }

    if (!form.event_id) {
      setPreview({
        status: 'idle',
        data: null,
        message: 'Choose an event to preview the calculation.',
      });
      return;
    }

    if (!event) {
      setPreview({
        status: 'idle',
        data: null,
        message: 'Event details are loading. Try Refresh if this persists.',
      });
      return;
    }

    if (!key) {
      setPreview({
        status: 'unavailable',
        data: null,
        message:
          event.competition_type === 'ATTC'
            ? 'ATTC event needs an On-stage or Non-stage stage format. Use approved manual entry until it is set.'
            : "Set this event's category first. General programmes need point category A or B; use approved manual fallback until it is set.",
      });
      return;
    }

    if (!form.placement) {
      setPreview({
        status: 'idle',
        data: null,
        message: 'Choose a placement to preview the calculation.',
      });
      return;
    }

    if (form.grade && !form.student_id) {
      setPreview({
        status: 'unavailable',
        data: null,
        message:
          'Grade points apply to individual students only. Choose a student or use approved manual entry.',
      });
      return;
    }

    let active = true;

    setPreview({
      status: 'loading',
      data: null,
      message: 'Calculating on the server…',
    });

    supabase
      .rpc('calculate_result_points', {
        p_category: key,
        p_position: Number(form.placement),
        p_grade: form.grade || null,
      })
      .then(({ data, error: calcError }) => {
        if (!active) return;

        setPreview(
          calcError
            ? {
                status: 'unavailable',
                data: null,
                message:
                  calcError.message ||
                  'The scoring service is unavailable. Use approved manual entry.',
              }
            : {
                status: 'ready',
                data,
                message: '',
              }
        );
      });

    return () => {
      active = false;
    };
  }, [
    form.points_source,
    form.event_id,
    form.placement,
    form.grade,
    form.student_id,
    event,
    key,
  ]);

  function set(keyName, value) {
    setForm(current => ({ ...current, [keyName]: value }));
    setError('');
  }

  function reset() {
    setSelectionVersion(current => current + 1);
    setForm(blank);
    setEditing(null);
    setEditingRevision(null);
  }

  function edit(row) {
    setSelectionVersion(current => current + 1);
    setEditing(row.id);
    setEditingRevision(row.edit_revision);
    setError('');
    setNotice('');

    setForm({
      event_id: row.event_id,
      student_id: row.student_id || '',
      team_id: row.student_id ? '' : row.team_id || '',
      placement: row.placement == null ? '' : String(row.placement),
      grade: row.grade || '',
      status: row.status,
      published_at: row.published_at || '',
      points_source: row.points_source || 'manual',
      points: String(row.points ?? ''),
      points_explanation:
        row.points_source === 'manual' ? row.points_explanation || '' : '',
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!form.event_id || (!form.student_id && !form.team_id)) {
      setError('Choose an event and a student or team.');
      return;
    }

    if (!['1', '2', '3'].includes(form.placement)) {
      setError('Choose 1st, 2nd or 3rd place.');
      return;
    }

    if (form.student_id && !form.grade) {
      setError('Choose a grade for an individual student result.');
      return;
    }

    if (form.status === 'published' && !event?.is_published) {
      setError('Publish the event before publishing its result.');
      return;
    }

    const calculated = form.points_source === 'calculated';

    if (calculated && preview.status !== 'ready') {
      setError(
        'Calculation is not available. Resolve the event scoring category or choose manual entry with an approval reason.'
      );
      return;
    }

    if (
      !calculated &&
      (
        !Number.isFinite(Number(form.points)) ||
        Number(form.points) < 0 ||
        form.points === '' ||
        form.points_explanation.trim().length < 10
      )
    ) {
      setError(
        'Manual points must be non-negative and include an approval reason of at least 10 characters.'
      );
      return;
    }

    let publicationTime;
    try { publicationTime = indiaInputToIso(form.published_at); } catch { setError('Publication date: enter a complete valid date and time in IST, or clear it.'); return; }
    const payload = {
      event_id: form.event_id,
      student_id: form.student_id || null,
      team_id: form.student_id ? null : form.team_id || null,
      placement: Number(form.placement),
      grade: form.grade || null,
      status: form.status,
      published_at: publicationTime || (form.status === 'published' ? new Date().toISOString() : null),
      points_source: form.points_source,
      points: calculated
        ? Number(preview.data.total)
        : Number(form.points),
      points_explanation: calculated
        ? 'Pending trusted server calculation'
        : form.points_explanation.trim(),
    };

    if (editing && (!Number.isSafeInteger(editingRevision) || editingRevision < 1)) {
      setError('Cannot verify this result version. Refresh before editing.');
      return;
    }
    setBusy(true);

    const query = editing
      ? supabase.from('results').update(payload).eq('id', editing).eq('edit_revision', editingRevision)
      : supabase.from('results').insert(payload);

    const { data, error: saveError } = await query
      .select('id,points,points_source,points_explanation')
      .single();

    setBusy(false);

    if (saveError) {
      setError(editing ? 'The result could not be saved. It may have changed or your access may have expired. Refresh and review before trying again.' : (saveError.message || 'Could not save this result.'));
      return;
    }

    setNotice(
      `${editing ? 'Result updated' : 'Result created'} and audited. ${
        data.points_source === 'calculated'
          ? `Server-calculated ${data.points} points.`
          : `Manually approved ${data.points} points; reason recorded.`
      }`
    );

    reset();
    await load();
    onChange?.();
  }

  const visibleRows = rows.filter(row =>
    (statusFilter === 'all' || row.status === statusFilter) &&
    matchesAdminSearch(search,
      (lookups.events || []).find(item => item.id === row.event_id)?.name,
      (lookups.students || []).find(item => item.id === row.student_id)?.name,
      (lookups.teams || []).find(item => item.id === row.team_id)?.name)
  );
  function changeSearch(value) { setSelectedIds([]); setSearch(value); }

  function selectDraft(id, selected) {
    setSelectedIds(current =>
      selected
        ? [...new Set([...current, id])]
        : current.filter(value => value !== id)
    );
  }

  function changeStatusFilter(value) {
    setStatusFilter(value);

    // Avoid publishing a selection hidden by a different filter.
    setSelectedIds([]);
  }

  async function publishSelected() {
    setError('');
    setNotice('');

    if (
      !selectedIds.length ||
      selectedIds.length > 500 ||
      loading ||
      busy ||
      readError ||
      editing !== null
    ) {
      return;
    }

    const review = evaluateDraftSelection(
      rows,
      selectedIds,
      lookups.events || []
    );

    if (!review.valid) {
      setError(review.message);
      return;
    }

    const confirmed = window.confirm(
      `Publish ${review.count} selected draft result${
        review.count === 1 ? '' : 's'
      } now?\n\nEvents: ${review.eventNames.join(
        ', '
      )}\n\nThey will become public and can affect standings. Unselected drafts remain private.`
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      const { data, error: publishError } = await supabase.rpc(
        'publish_selected_draft_results',
        { p_result_ids: selectedIds }
      );

      if (publishError) throw publishError;

      setNotice(
        `${data} result${
          data === 1 ? '' : 's'
        } published. Unselected drafts remain private.`
      );

      await load();
      onChange?.();
    } catch (cause) {
      setError(
        `Publication could not be confirmed: ${
          cause?.message || 'connection error'
        }. Refresh and check the result statuses before retrying.`
      );

      await load();
    } finally {
      setBusy(false);
    }
  }

  async function downloadPublishedPdf() {
    if (busy || exportingPdf || exportingCsv) return;

    setError('');
    setNotice('');
    setExportingPdf(true);

    try {
      // Fetch again for every download; do not export the possibly stale admin list.
      const results = await fetchResultsData();

      if (!results.length) {
        setNotice('There are no public published results to download.');
        return;
      }

      const { downloadPublishedResultsPdf } = await import(
        '../../lib/publishedResultsPdf'
      );

      await downloadPublishedResultsPdf(results);

      setNotice(
        `PDF prepared with ${results.length} published result${
          results.length === 1 ? '' : 's'
        }.`
      );
    } catch (cause) {
      setError(
        `Could not download the PDF: ${
          cause?.message || 'please check your connection and try again.'
        }`
      );
    } finally {
      setExportingPdf(false);
    }
  }

  async function downloadPublishedCsv() {
    if (busy || exportingPdf || exportingCsv) return;
    setError('');
    setNotice('');
    setExportingCsv(true);
    try {
      // Use the same fresh public-published view as the PDF, never admin drafts.
      const results = await fetchResultsData();
      if (!results.length) {
        setNotice('There are no public published results to download.');
        return;
      }
      const { downloadPublishedResultsCsv, fetchCsvStudentPhotos } = await import('../../lib/publishedResultsCsv');
      const photos = await fetchCsvStudentPhotos(supabase, results);
      downloadPublishedResultsCsv(results, photos);
      setNotice(`CSV prepared with ${results.length} published result${results.length === 1 ? '' : 's'}.`);
    } catch (cause) {
      const knownError = ['Could not load student photo URLs. Please try again.', 'The results changed during download. Please try again.'].includes(cause?.message);
      setError(knownError ? cause.message : 'Could not download the CSV. Please check your connection and try again.');
    } finally {
      setExportingCsv(false);
    }
  }

  async function remove(row) {
    if (
      !window.confirm(
        `Permanently delete result ${row.id}? This change is audited.`
      )
    ) {
      return;
    }

    const deleted = await supabase
      .from('results')
      .delete()
      .eq('id', row.id)
      .select('id');

    const deleteError = mutationError(deleted, 'delete');

    if (deleteError) {
      setError(deleteError);
      return;
    }

    setNotice('Result deleted and audited.');

    if (editing === row.id) reset();

    await load();
  }

  return (
    <section className="space-y-6">
      {previewIds && <DraftResultsPreview accessReady={accessReady} selectedIds={previewIds} onClose={() => setPreviewIds(null)} onEdit={row => { setPreviewIds(null); edit(row); }} onPublished={count => { setPreviewIds(null); setNotice(`${count} selected draft result(s) published and public order updated.`); load(); onChange?.(); }} />}
      <div>
        <h2 className="text-xl font-bold text-navy">Results</h2>
        <p className="mt-1 text-sm text-muted">
          Placement points and individual grade points are added when both
          apply. The server verifies every calculated total before saving.
        </p>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-xl bg-page p-4 text-sm font-semibold text-emerald"
        >
          {notice}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-page p-4 text-sm font-semibold text-burgundy"
        >
          {error}
        </p>
      )}

      <form
        onSubmit={save}
        className="rounded-panel border border-line bg-white p-5 shadow-soft sm:p-7"
      >
        <h3 className="text-base font-bold text-navy">
          {editing ? 'Edit result' : 'Add result'}
        </h3>

        <div key={selectionVersion} className="mt-5 grid gap-4 sm:grid-cols-2">
          <SearchableSelect label="Event" required value={form.event_id} onChange={value => set('event_id', value)} placeholder="Choose or search events" options={distinguishResultOptions(lookups.events, item => `${item.name} · ${item.competition_type}`)} />
          <SearchableSelect label="Student (individual result)" value={form.student_id} placeholder="Choose or search students" emptyLabel="None — team result" onChange={value => { setError(''); setForm(current => ({ ...current, student_id: value, team_id: value ? '' : current.team_id })); }} options={distinguishResultOptions(lookups.students, item => item.name)} />
          {!form.student_id && <SearchableSelect label="Team (for team results)" required value={form.team_id} onChange={value => set('team_id', value)} placeholder="Choose or search teams" options={distinguishResultOptions(lookups.teams, item => item.name)} />}
          <SearchableSelect label="Placement" required value={form.placement} onChange={value => set('placement', value)} placeholder="Choose or search placement" options={[{value: '1', label: '1st'}, {value: '2', label: '2nd'}, {value: '3', label: '3rd'}]} />
          <SearchableSelect label="Result grade (individuals)" required={Boolean(form.student_id)} value={form.grade} onChange={value => set('grade', value)} placeholder="Choose or search grade" emptyLabel="No grade" options={['A+', 'A', 'B', 'C'].map(grade => ({value: grade, label: grade}))} />
          <SearchableSelect label="Publication status" required value={form.status} onChange={value => set('status', value)} placeholder="Choose or search status" options={['draft', 'published', 'retracted'].map(status => ({value: status, label: status}))} />

          <IndiaDateTimeInput label="Publication date (optional)" value={form.published_at} onChange={value => set('published_at', value)} />
        </div>

        <fieldset className="mt-6 rounded-xl border border-line p-4">
          <legend className="px-2 text-sm font-bold text-navy">
            Point entry method
          </legend>

          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="points-source"
                checked={form.points_source === 'calculated'}
                onChange={() => set('points_source', 'calculated')}
              />
              Server-calculated
            </label>

            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="points-source"
                checked={form.points_source === 'manual'}
                onChange={() => set('points_source', 'manual')}
              />
              Approved manual fallback
            </label>
          </div>
        </fieldset>

        {form.points_source === 'calculated' ? (
          <div
            className="mt-5 rounded-xl border border-line bg-page p-5 text-sm text-navy"
            aria-live="polite"
          >
            <h4 className="font-bold">Server calculation preview</h4>

            {preview.status === 'ready' ? (
              <div className="mt-3 space-y-1">
                <p>
                  Event point category:{' '}
                  {event?.competition_type === 'General'
                    ? event.scoring_category
                    : 'Not applicable'}{' '}
                  · Scoring key: {preview.data.category} · Place{' '}
                  {preview.data.position}
                </p>

                <p>Placement points: {preview.data.category_points}</p>

                <p>
                  Individual grade {preview.data.grade || 'none'}:{' '}
                  {preview.data.grade_points} points
                </p>

                <p className="pt-2 text-lg font-extrabold">
                  Computed total: {preview.data.total} points
                </p>

                <p className="text-xs text-muted">
                  Read-only preview. The database recalculates the total when
                  saved.
                </p>
              </div>
            ) : (
              <p className="mt-2 text-burgundy">
                {preview.message || 'Waiting for event details…'}
                {preview.status === 'unavailable' &&
                  ' Switch to approved manual fallback if the category cannot be configured.'}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-5 grid gap-4 rounded-xl border border-line bg-page p-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-ink">
              Approved manual points *
              <input
                type="number"
                min="0"
                step="0.01"
                required
                className={inputClass}
                value={form.points}
                onChange={e => set('points', e.target.value)}
              />
            </label>

            <label className="text-sm font-semibold text-ink sm:col-span-2">
              Reason or approval reference (10+ characters) *
              <textarea
                rows={3}
                required
                minLength={10}
                className={inputClass}
                value={form.points_explanation}
                onChange={e => set('points_explanation', e.target.value)}
              />
            </label>

            <p className="text-xs text-muted sm:col-span-2">
              Manual points are not presented as calculated. The reason and
              every change are saved in the server audit log.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            disabled={
              busy ||
              (form.points_source === 'calculated' &&
                preview.status !== 'ready')
            }
            className="rounded-full bg-burgundy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : editing ? 'Save result' : 'Create result'}
          </button>

          {editing && (
            <button
              type="button"
              onClick={reset}
              className="rounded-full border border-line px-5 py-2.5 text-sm font-bold text-navy"
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      <div className="rounded-panel border border-line bg-white p-5 shadow-soft sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-navy">Result records</h3>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={downloadPublishedPdf}
              disabled={busy || exportingPdf || exportingCsv}
              className="rounded-full border border-burgundy px-4 py-2 text-xs font-bold text-burgundy hover:bg-page disabled:opacity-50"
            >
              {exportingPdf
                ? 'Preparing PDF…'
                : 'Download published results as PDF'}
            </button>

            <button
              type="button"
              onClick={downloadPublishedCsv}
              disabled={busy || exportingPdf || exportingCsv}
              className="rounded-full border border-burgundy px-4 py-2 text-xs font-bold text-burgundy hover:bg-page disabled:opacity-50"
            >
              {exportingCsv ? 'Preparing CSV…' : 'Download published results as CSV'}
            </button>

            <button
              type="button"
              onClick={load}
              disabled={busy || exportingPdf || exportingCsv}
              className="text-xs font-bold text-burgundy hover:underline disabled:opacity-50"
            >
              Refresh
            </button>
          </div>
        </div>

        <AdminSearch label="Search results" value={search} onChange={changeSearch} placeholder="Programme, student or team" note="Search filters the list only; PDF and CSV downloads still include published results." />

        <div
          role="group"
          aria-label="Filter results by publication status"
          className="mb-4 flex flex-wrap gap-2"
        >
          {['all', 'draft', 'published'].map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={statusFilter === value}
              onClick={() => changeStatusFilter(value)}
              className={`rounded-full border border-line px-4 py-2 text-xs font-bold ${
                statusFilter === value
                  ? 'bg-burgundy text-white'
                  : 'bg-white text-navy'
              }`}
            >
              {value === 'all'
                ? 'All'
                : value === 'draft'
                  ? 'Draft'
                  : 'Published'}{' '}
              (
              {value === 'all'
                ? rows.length
                : rows.filter(row => row.status === value).length}
              )
            </button>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { const dirty = Object.keys(blank).some(key => form[key] !== blank[key]); if (!dirty || window.confirm('Leave the form? Unsaved changes will be discarded.')) navigate('/admin/results-preview'); }} disabled={busy || loading || Boolean(readError) || editing !== null} className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-bold text-navy disabled:opacity-50">Preview all results</button>
          <button type="button" onClick={() => setPreviewIds([...selectedIds])} disabled={!selectedIds.length || selectedIds.length > 500 || busy || loading || Boolean(readError) || editing !== null} className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-bold text-navy disabled:opacity-50">Preview selected ({selectedIds.length})</button>
          <button
            type="button"
            onClick={publishSelected}
            disabled={
              !selectedIds.length ||
              selectedIds.length > 500 ||
              busy ||
              loading ||
              Boolean(readError) ||
              editing !== null
            }
            className="rounded-full bg-burgundy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? 'Working…' : `Publish selected (${selectedIds.length})`}
          </button>

          <p className="text-xs text-muted">
            Only checked drafts are published. Finish or cancel an edit before
            publishing; select up to 500 at a time.
          </p>
        </div>

        {loading ? (
          <LoadingInline label="Loading results…" />
        ) : readError ? (
          <p role="alert" className="text-sm text-burgundy">
            Could not load results. Try Refresh.
          </p>
        ) : !visibleRows.length ? (
          <p className="text-sm text-muted">
            {rows.length
              ? 'No results match this search and status.'
              : 'No results entered yet. Add a result above; Edit and Delete appear beside saved results.'}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {visibleRows.map(row => {
              const eventName =
                (lookups.events || []).find(
                  item => item.id === row.event_id
                )?.name || 'Event';

              const recipient = row.student_id
                ? (lookups.students || []).find(
                    item => item.id === row.student_id
                  )?.name || 'Student'
                : (lookups.teams || []).find(
                    item => item.id === row.team_id
                  )?.name || 'Team';

              return (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {row.status === 'draft' && (
                      <label className="pt-1">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(row.id)}
                          onChange={e =>
                            selectDraft(row.id, e.target.checked)
                          }
                          disabled={
                            busy || loading || Boolean(readError)
                          }
                          aria-label={`Select draft result: ${eventName}, ${recipient}`}
                        />
                      </label>
                    )}

                    <div className="min-w-0">
                      <p className="break-words text-sm font-bold text-navy">
                        {eventName} · {recipient} · Place{' '}
                        {row.placement ?? '—'}
                        {row.grade ? ` · Grade ${row.grade}` : ''}
                      </p>

                      <p className="mt-1 text-xs text-muted">
                        {row.points} points ·{' '}
                        {row.points_source === 'calculated'
                          ? 'Calculated by server'
                          : 'Approved manually'}{' '}
                        · {row.status}
                      </p>

                      {row.status === 'published' && (
                        <p className="mt-1 text-xs text-muted">
                          Published: {formatAdminTimestamp(row.published_at)}
                        </p>
                      )}

                      <p className="mt-1 text-xs text-muted">
                        Created: {formatAdminTimestamp(row.created_at)}
                        {lastEdits.has(row.id)
                          ? ` · Last edited (audit): ${formatAdminTimestamp(
                              lastEdits.get(row.id)
                            )}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => edit(row)}
                      disabled={busy}
                      className="text-xs font-bold text-burgundy hover:underline disabled:opacity-50"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => remove(row)}
                      disabled={busy}
                      className="text-xs font-bold text-burgundy-dark hover:underline disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
