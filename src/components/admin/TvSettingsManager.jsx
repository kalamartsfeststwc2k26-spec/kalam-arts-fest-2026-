import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { fetchTvProgrammeCount, MAX_TV_PROGRAMME_COUNT, validTvProgrammeCount } from '../../lib/tvSettings';
import LoadingInline from '../LoadingInline';

export default function TvSettingsManager() {
  const [saved, setSaved] = useState(null);
  const [value, setValue] = useState('');
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  async function load() {
    setStatus('loading'); setMessage('');
    try {
      const count = await fetchTvProgrammeCount(supabase);
      setSaved(count); setValue(String(count)); setStatus('ready');
    } catch { setStatus('error'); setMessage('Could not load Live TV settings. Check your connection and retry.'); }
  }
  useEffect(() => { load(); }, []);
  async function save(event) {
    event.preventDefault(); setMessage('');
    const count = Number(value);
    if (!validTvProgrammeCount(count)) { setMessage(`Choose a whole number from 1 to ${MAX_TV_PROGRAMME_COUNT}.`); return; }
    setStatus('saving');
    try {
      // Optimistic check avoids silently overwriting a concurrent admin change.
      const { data, error } = await supabase.from('tv_settings').update({ programme_count: count })
        .eq('singleton', true).eq('programme_count', saved).select('programme_count');
      if (error || !Array.isArray(data) || data.length !== 1 || data[0].programme_count !== count) {
        setStatus('error'); setMessage('Could not save. Your access may have changed or another admin may have updated this setting. Reload and try again.'); return;
      }
      setSaved(count); setStatus('ready'); setMessage('Saved. Connected TVs will pick up the change on a later refresh.');
    } catch { setStatus('error'); setMessage('Could not confirm the save. Reload to check the current setting.'); }
  }
  return <section className="max-w-xl rounded-panel border border-line bg-white p-6 shadow-soft">
    <h2 className="text-xl font-bold text-navy">Live TV settings</h2>
    <p className="mt-2 text-sm text-muted">Choose how many of the latest published programmes appear on all connected TVs. Tied winners remain included. Individual and team standings are unchanged.</p>
    {status === 'loading' ? <LoadingInline label="Loading Live TV settings…" /> : <>
      {message && <p role={status === 'error' ? 'alert' : 'status'} className="mt-4 text-sm font-semibold text-burgundy">{message}</p>}
      {status === 'error' ? <button type="button" onClick={load} className="mt-4 font-bold text-burgundy underline">Reload setting</button> : <form onSubmit={save} className="mt-5 space-y-4">
        <label className="block text-sm font-semibold text-navy">Number of programmes
          <input type="number" min="1" max={MAX_TV_PROGRAMME_COUNT} step="1" required value={value} onChange={event => setValue(event.target.value)} className="mt-2 block w-full rounded-xl border border-line px-4 py-3" />
        </label>
        <p className="text-xs text-muted">Choose 1–{MAX_TV_PROGRAMME_COUNT}; the default is 5. TVs need a working connection to receive updates.</p>
        <button type="submit" disabled={status === 'saving'} className="rounded-full bg-clay-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{status === 'saving' ? 'Saving…' : 'Save setting'}</button>
      </form>}
    </>}
  </section>;
}
