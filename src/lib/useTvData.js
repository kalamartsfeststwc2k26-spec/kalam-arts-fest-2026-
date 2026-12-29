import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchStandingsData } from './publicRecords';
import { fetchResultStudentPhotos } from './resultStudentPhotos';
import { supabase } from './supabaseClient';
import { buildTvModel, hasWithdrawn } from './tvModel';
import { fetchTvProgrammeCount } from './tvSettings';

export const TV_REFRESH_MS = 60_000;
export const TV_TIMEOUT_MS = 15_000;
export const TV_MAX_AGE_MS = 90_000;

// Results/photos come exclusively from the existing public views. No state is
// persisted; a successful refresh is swapped in only at a slide boundary.
export function useTvData() {
  const currentRef = useRef(null);
  const pendingRef = useRef(null);
  const [state, setState] = useState({ current: null, status: 'loading' });
  const [now, setNow] = useState(() => Date.now());
  const commitPending = useCallback(() => {
    if (pendingRef.current && Date.now() - pendingRef.current.refreshedAt > TV_MAX_AGE_MS) pendingRef.current = null;
    if (pendingRef.current) {
      currentRef.current = pendingRef.current;
      pendingRef.current = null;
      setState(prev => ({ ...prev, current: currentRef.current }));
    }
    return currentRef.current;
  }, []);
  const getCurrent = useCallback(() => currentRef.current, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let retryAfterFlight = false;
    let pollTimer;
    let timeoutTimer;
    let controller;
    const clearSnapshot = reason => {
      currentRef.current = null;
      pendingRef.current = null;
      if (active) setState({ current: null, status: reason });
    };
    const checkFreshness = () => {
      if (currentRef.current && Date.now() - currentRef.current.refreshedAt > TV_MAX_AGE_MS) {
        clearSnapshot('stale');
        if (navigator.onLine) load();
      }
      setNow(Date.now());
    };
    const schedule = () => {
      clearTimeout(pollTimer);
      if (active && navigator.onLine) pollTimer = setTimeout(load, TV_REFRESH_MS);
    };
    const load = async () => {
      if (!active || !navigator.onLine) return;
      if (inFlight) { retryAfterFlight = true; return; }
      inFlight = true;
      controller = new AbortController();
      const signal = controller.signal;
      timeoutTimer = setTimeout(() => controller.abort(), TV_TIMEOUT_MS);
      try {
        const [raw, programmeCount] = await Promise.all([fetchStandingsData({ signal }), fetchTvProgrammeCount(supabase, { signal })]);
        if (signal.aborted) throw new Error('Request timed out');
        const model = buildTvModel(raw, programmeCount);
        const photos = await fetchResultStudentPhotos(supabase, model.photoRows, { signal });
        if (signal.aborted) throw new Error('Request timed out');
        if (!active) return;
        const next = { slides: model.slides, photos, publicIds: model.publicIds, refreshedAt: Date.now() };
        const visibleIds = currentRef.current?.publicIds || [];
        const wasWithdrawn = hasWithdrawn(visibleIds, next.publicIds);
        // A withdrawal is safety-sensitive: replace immediately rather than
        // waiting for the next slide boundary or retaining the old slide.
        if (currentRef.current && !wasWithdrawn) pendingRef.current = next;
        else { pendingRef.current = null; currentRef.current = next; setState(prev => ({ ...prev, current: next })); }
        setState(prev => ({ ...prev, status: 'ready' }));
        setNow(Date.now());
      } catch {
        // Stop sibling requests if one member of the parallel fetch failed.
        controller?.abort();
        if (active) clearSnapshot(navigator.onLine ? 'stale' : 'offline');
      } finally {
        clearTimeout(timeoutTimer);
        inFlight = false;
        controller = null;
        if (active && retryAfterFlight && navigator.onLine) { retryAfterFlight = false; load(); }
        else schedule();
      }
    };
    const offline = () => {
      clearTimeout(pollTimer);
      controller?.abort();
      if (active) clearSnapshot('offline');
    };
    const online = () => { if (active) load(); };
    if (navigator.onLine) load(); else setState(prev => ({ ...prev, status: 'offline' }));
    const clock = setInterval(checkFreshness, 5000);
    window.addEventListener('focus', checkFreshness);
    document.addEventListener('visibilitychange', checkFreshness);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      active = false;
      clearTimeout(pollTimer); clearTimeout(timeoutTimer); clearInterval(clock);
      controller?.abort();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', checkFreshness);
      document.removeEventListener('visibilitychange', checkFreshness);
    };
  }, []);
  return { ...state, now, commitPending, getCurrent };
}
