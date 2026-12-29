import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Expand, Minimize2 } from 'lucide-react';
import { LOGO_URL } from '../constants/branding';
import { teamColour } from '../constants/festivalTheme';
import { formatIndiaTimestamp } from '../lib/indiaTime';
import { formatPoints } from '../lib/rankings';
import { useTvData } from '../lib/useTvData';
import './TVPage.css';

const HOLD_MS = 10_000;
const ENTRANCE_MS = 2_000;
const CROSSFADE_MS = 1_350;
const WAITING = [{ type: 'opening', key: 'opening' }, { type: 'unavailable', key: 'unavailable' }];
const fittedSize = (value, compact = false) => {
  const length = String(value || '').length;
  return `${Math.max(0.48, Math.min(compact ? 1.17 : 1.62, (compact ? 35 : 58) / Math.max(length, 1)))}cqw`;
};
const placeLabel = place => ({ 1: '1ST', 2: '2ND', 3: '3RD' }[Number(place)] || `PLACE ${place}`);

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    media?.addEventListener?.('change', change);
    return () => media?.removeEventListener?.('change', change);
  }, []);
  return reduced;
}

function safeImageSrc(value) {
  if (!value || typeof value !== 'string') return '';
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.origin === window.location.origin ? url.href : '';
  } catch { return ''; }
}
function Photo({ src, name, team = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const safe = safeImageSrc(src);
  return safe && !failed
    ? <img src={safe} alt={`${team ? 'Logo of' : 'Photo of'} ${name}`} onError={() => setFailed(true)} />
    : <span className="photo-fallback" aria-label={`${team ? 'No logo for' : 'No photo for'} ${name}`}>{String(name || '?').trim().slice(0, 2).toUpperCase()}</span>;
}
function Header({ label }) {
  return <div className="topbar"><img className="brand-logo" src={LOGO_URL} alt="KALAM logo"/><div className="brand-copy"><strong>KALAM</strong><small>College Arts Fest 2K26</small></div><div className="topbar-label">{label}<small>COLLEGE ARTS FEST 2K26</small></div></div>;
}
function Heading({ eyebrow, title, subtitle }) {
  return <div className="heading"><div className="eyebrow">{eyebrow}</div><h2 style={{ fontSize: `${Math.max(1.15, Math.min(2.95, 95 / Math.max(String(title).length, 1)))}cqw` }}>{title}</h2><p>{subtitle}</p></div>;
}
function Footer({ index, total }) {
  return <><div className="scene-foot">KALAM 2K26 &nbsp;/&nbsp; TV DASHBOARD</div><div className="scene-number">{String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</div></>;
}
function Opening() {
  return <><div className="orb left"/><div className="orb right"/>
    <div className="ktv-spark" style={{ '--x': '19%', '--y': '22%', '--c': '#db0955' }}/><div className="ktv-spark" style={{ '--x': '80%', '--y': '20%', '--c': '#a8f610' }}/><div className="ktv-spark" style={{ '--x': '14%', '--y': '61%', '--c': '#28aae9' }}/><div className="ktv-spark" style={{ '--x': '82%', '--y': '62%', '--c': '#db0955' }}/>
    <img className="opening-logo" src={LOGO_URL} alt="KALAM College Arts Fest 2K26 logo"/><div className="opening-title"><h1>KALAM 2K26</h1><p>COLLEGE ARTS FEST</p><span>TV DASHBOARD</span></div><img className="wave" src="/tv-wave.png" alt=""/></>;
}
function PlaceholderCard({ place, index }) {
  return <article className="card placeholder" style={{ '--i': index }}><div className="photo-frame"><div className="placeholder-graphic"><svg className="silhouette" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="33" r="19" fill="#d5c1b4"/><rect x="16" y="57" width="68" height="32" rx="16" fill="#d5c1b4"/></svg></div><span className={`rank r${place}`}>{place}</span></div><div className="card-info"><div className="card-name">{placeLabel(place)} PLACE</div><div className="points">Awaiting publication</div></div></article>;
}
function PersonCard({ row, index, photos, compact = false }) {
  const isRanking = compact;
  const place = Number(isRanking ? row.rank : row.placement);
  const name = isRanking ? row.name : row.student_name || row.team_name || 'Recipient not listed';
  const team = isRanking ? row.teamName : row.team_name;
  const photo = isRanking ? photos[row.id] : photos[row.student_id];
  const value = row.points == null ? '—' : formatPoints(Number(row.points));
  return <article className="card" style={{ '--i': index, '--team': teamColour(team).fill }}><div className="photo-frame"><Photo src={photo} name={name}/><span className={`rank r${Math.min(Math.max(place || 3, 1), 3)}`}>{place || '—'}</span></div><div className="card-info"><div className="card-name" title={name} style={{ fontSize: fittedSize(name, compact) }}>{name}</div>{team && <span className="pill">{team}</span>}<div className="points">{value} pts {isRanking && row.tied && <span className="shared">· SHARED RANK {row.rank}</span>}</div></div></article>;
}
function Programme({ slide, photos }) {
  const empty = slide.type === 'programme-empty';
  const first = slide.rows?.find(row => !row.placeholder);
  const details = [first?.competition_type, first?.division, first?.grade && `Grade ${first.grade}`].filter(Boolean).join('  •  ');
  const rows = empty ? [1, 2, 3].map(placement => ({ placeholder: true, placement })) : slide.rows;
  return <><Header label="Latest results"/><Heading eyebrow="Latest results" title={empty ? 'More results coming soon' : slide.title} subtitle={empty ? 'Only published results will appear here.' : [details, slide.continued && 'Continued'].filter(Boolean).join('  •  ')}/><div className="cards three">{rows.map((row, index) => row.placeholder ? <PlaceholderCard key={`empty:${row.placement}`} place={row.placement} index={index}/> : <PersonCard key={row.id || `${row.placement}:${index}`} row={row} index={index} photos={photos}/>)}</div></>;
}
function Performers({ slide, photos }) {
  return <><Header label="Individual standings"/><Heading eyebrow="Individual standings" title="Top 5 performers" subtitle={slide.continued ? 'Shared ranks continued' : 'Published individual points  •  Shared ranks shown'}/>{slide.rows.length ? <div className="cards five">{slide.rows.map((row, index) => <PersonCard key={row.id} row={row} index={index} photos={photos} compact/>)}</div> : <div className="empty-state">No individual standings published yet.</div>}</>;
}
function Teams({ slide }) {
  const largest = Math.max(0, ...slide.rows.map(row => Number(row.points) || 0));
  return <><Header label="Team standings"/><Heading eyebrow="Team standings" title="The race so far" subtitle={slide.continued ? 'Published team standings continued' : 'Net points  •  Published team standings'}/>{slide.rows.length ? <div className="team-list">{slide.rows.map((row, index) => {
    const pct = largest > 0 ? Math.max(0, Math.min(100, Number(row.points) / largest * 100)) : 0;
    return <article className="team-row" key={row.id} style={{ '--i': index, '--team': teamColour(row.name).fill, '--pct': `${pct}%` }}><div className="team-rank" aria-label={`${row.tied ? 'Shared rank' : 'Rank'} ${row.rank}`}>{row.rank}</div><div className="team-logo"><Photo src={row.logo_url} name={row.name} team/></div><div className="team-detail"><strong>{row.name}</strong>{row.tied && <small>Shared rank {row.rank}</small>}<div className="bar"><span/></div></div><div className="team-score">{formatPoints(row.points)} pts</div></article>;
  })}</div> : <div className="empty-state">No team standings published yet.</div>}</>;
}
function Scene({ view, exiting = false }) {
  const { slide, photos, index, total } = view;
  return <section className={`scene active ${slide.type === 'opening' ? 'opening' : ''} ${exiting ? 'exiting' : ''}`} aria-hidden={exiting || undefined}>
    {slide.type === 'opening' ? <Opening/> : slide.type === 'programme' || slide.type === 'programme-empty' ? <Programme slide={slide} photos={photos}/> : slide.type === 'individuals' ? <Performers slide={slide} photos={photos}/> : slide.type === 'teams' ? <Teams slide={slide}/> : <><Header label="Results unavailable"/><Heading eyebrow="Festival updates" title="Results unavailable" subtitle="The dashboard will retry automatically."/><div className="empty-state">Please check the connection.</div></>}
    {slide.type !== 'opening' && <Footer index={index} total={total}/>}
  </section>;
}
export default function TVPage() {
  const { current, status, now, commitPending, getCurrent } = useTvData();
  const reduced = useReducedMotion();
  const displayRef = useRef(null);
  const exitButtonRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [exitVisible, setExitVisible] = useState(true);
  const [fullscreenError, setFullscreenError] = useState('');
  // AppShell focuses the main content on route entry. Restore the top of this
  // page so that its normal website navigation remains visible to visitors.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === displayRef.current);
    const onKeyDown = event => {
      if (event.key === 'Escape' && document.fullscreenElement === displayRef.current) {
        document.exitFullscreen().catch(() => setFullscreenError('Could not exit full screen. Use your browser’s full-screen control.'));
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  // Keep the exit control discoverable without covering the TV display.
  // It remains visible while focused or hovered and reappears on interaction.
  useEffect(() => {
    const button = exitButtonRef.current;
    if (!fullscreen || !button) return undefined;
    let timer;
    let mouseOverButton = false;
    const showTemporarily = () => {
      setExitVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!mouseOverButton && document.activeElement !== button) setExitVisible(false);
      }, 3000);
    };
    const enter = event => { if (event.pointerType === 'mouse') mouseOverButton = true; showTemporarily(); };
    const leave = event => { if (event.pointerType === 'mouse') mouseOverButton = false; showTemporarily(); };
    document.addEventListener('pointermove', showTemporarily, { passive: true });
    document.addEventListener('pointerdown', showTemporarily, { passive: true });
    document.addEventListener('keydown', showTemporarily);
    button.addEventListener('pointerenter', enter);
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', showTemporarily);
    button.addEventListener('blur', showTemporarily);
    showTemporarily();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointermove', showTemporarily);
      document.removeEventListener('pointerdown', showTemporarily);
      document.removeEventListener('keydown', showTemporarily);
      button.removeEventListener('pointerenter', enter);
      button.removeEventListener('pointerleave', leave);
      button.removeEventListener('focus', showTemporarily);
      button.removeEventListener('blur', showTemporarily);
    };
  }, [fullscreen]);
  const enterFullscreen = useCallback(async () => {
    setFullscreenError('');
    if (!document.fullscreenEnabled || !displayRef.current?.requestFullscreen) {
      setFullscreenError('Full screen is unavailable in this browser. Try your browser’s full-screen option.');
      return;
    }
    try { await displayRef.current.requestFullscreen(); }
    catch { setFullscreenError('Full screen could not be opened. Try your browser’s full-screen option.'); }
  }, []);
  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement === displayRef.current) await document.exitFullscreen();
    } catch { setFullscreenError('Could not exit full screen. Try the Escape key.'); }
  }, []);
  const [index, setIndex] = useState(0);
  const [previous, setPrevious] = useState(null);
  const slides = current?.slides || WAITING;
  const safeIndex = Math.min(index, slides.length - 1);
  const slide = slides[safeIndex];
  const view = useMemo(() => ({ slide, photos: current?.photos || {}, index: safeIndex, total: slides.length, snapshot: current }), [slide, current, safeIndex, slides.length]);
  const advance = useCallback(() => {
    setPrevious(view);
    const updated = commitPending() || getCurrent();
    const upcoming = updated?.slides || WAITING;
    const same = upcoming.findIndex(item => item.key === view.slide.key);
    setIndex(same < 0 ? 0 : (same + 1) % upcoming.length);
  }, [view, commitPending, getCurrent]);
  useEffect(() => {
    const timer = setTimeout(advance, HOLD_MS + (reduced ? 0 : ENTRANCE_MS));
    return () => clearTimeout(timer);
  }, [advance, reduced]);
  useEffect(() => {
    if (!previous) return undefined;
    const timer = setTimeout(() => setPrevious(null), reduced ? 0 : CROSSFADE_MS);
    return () => clearTimeout(timer);
  }, [previous, reduced]);
  const tooOld = current && now - current.refreshedAt > 120_000;
  const warning = status === 'offline' ? 'Offline' : status === 'stale' || tooOld ? 'Updates delayed' : '';
  const updated = current ? `Updated ${formatIndiaTimestamp(current.refreshedAt)}` : status === 'loading' ? 'Loading published results' : 'Published results unavailable';
  return <section className="tv-page" aria-labelledby="tv-page-title">
    <div className="tv-page-inner">
      <div className="tv-page-heading">
        <div><p className="tv-page-eyebrow">KALAM 2K26</p><h1 id="tv-page-title">Live TV</h1><p>Watch published results and standings, updated automatically.</p></div>
        <button type="button" className="tv-fullscreen-button" aria-controls="tv-display" onClick={enterFullscreen}><Expand size={18} aria-hidden="true"/> Full screen</button>
      </div>
      {fullscreenError && <p className="tv-fullscreen-error" role="alert">{fullscreenError}</p>}
      <div ref={displayRef} className="kalam-tv" id="tv-display" role="region" aria-label="KALAM TV dashboard">
        <div className="stage">
          {previous && previous.snapshot === current && !reduced && <Scene key={`old:${previous.slide.key}`} view={previous} exiting/>}
          <Scene key={`${view.slide.key}:${current?.refreshedAt || 0}`} view={view}/>
          <div className={`tv-status ${warning ? 'tv-status-warning' : ''}`} role="status">{warning ? `${warning} · ${updated}` : updated}</div>
        </div>
        {fullscreen && <button ref={exitButtonRef} type="button" className={`tv-exit-fullscreen ${exitVisible ? '' : 'is-idle'}`} onClick={exitFullscreen}><Minimize2 size={16} aria-hidden="true"/> Exit full screen</button>}
        {fullscreen && fullscreenError && <p className="tv-exit-message" role="alert">{fullscreenError}</p>}
      </div>
      <p className="tv-page-help">For the best TV view, use full screen. On a phone, turn your screen sideways.</p>
    </div>
  </section>;
}
