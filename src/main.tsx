import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles.css';
import './redesign.css';
import { useSnapshot } from './store';
import { AppCtx } from './ctx';
import { Background, Icon, Toast, useNow, ThemeButton } from './ui';
import './theme';
import { bb, isDesktop } from './bridge';
import { Gate, ShareSheet } from './cloud/Gate';
import { cloudConfigured } from './cloud/client';
import { listenPhone, syncTick } from './cloud/pcSync';
import { useRef } from 'react';
import { csvDue, bufferInfo, allTasks, ymd, applyFetch } from './logic';
import type { AppState, Snapshot } from './types';
import type { CsvStatus } from './bridge';
import { importCsvTexts } from './csvImport';
import { Search } from './search';
import avatarUrl from './assets/avatar.webp';
import { AutoDriver } from './AutoDriver';
import { autoOf, stockOf } from './autopilot';
import { installClickSfx } from './sfx';

const Today = lazy(() => import('./pages/Today'));
const Schedule = lazy(() => import('./pages/Schedule'));
const Board = lazy(() => import('./pages/Board'));
const Upload = lazy(() => import('./pages/Upload'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Library = lazy(() => import('./pages/Library'));
const Overview = lazy(() => import('./pages/Overview'));
const Libraries = lazy(() => import('./pages/Libraries'));
const Control = lazy(() => import('./pages/Control'));
const Ideas = lazy(() => import('./pages/Ideas'));
const Tools = lazy(() => import('./pages/Tools'));
const Settings = lazy(() => import('./pages/Settings'));
const Mail = lazy(() => import('./pages/Mail'));

/* Launcher V2: 6 hubs instead of 13 pages. A hub groups pages that belong to one job; the tabs inside it are the old page ids (so go('control') etc. still work). */
const LEAF: Record<string, { label: string; short: string }> = {
  today: { label: 'Today', short: 'Today' }, control: { label: 'Autopilot and day plan', short: 'Autopilot' }, schedule: { label: 'Upload schedule', short: 'Schedule' }, upload: { label: 'Next upload', short: 'Upload' },
  analytics: { label: 'Analytics', short: 'Analytics' }, library: { label: 'Videos', short: 'Videos' }, overview: { label: 'Final concepts', short: 'Concepts' }, libraries: { label: 'Assets, sounds, songs', short: 'Assets' },
  board: { label: 'To do', short: 'To do' }, ideas: { label: 'Ideas', short: 'Ideas' }, mail: { label: 'Inbox', short: 'Inbox' }, settings: { label: 'Settings', short: 'Settings' }, tools: { label: 'Tools', short: 'Tools' },
};
const PAGES = [
  { id: 'today', label: 'Today', short: 'Today', icon: 'home', members: ['today'] },
  { id: 'control', label: 'Plan: autopilot, schedule, upload', short: 'Plan', icon: 'radar', members: ['control', 'schedule', 'upload'] },
  { id: 'analytics', label: 'Analytics and hits', short: 'Analytics', icon: 'chart', members: ['analytics'] },
  { id: 'library', label: 'Library: videos, concepts, assets', short: 'Library', icon: 'grid', members: ['library', 'overview', 'libraries'] },
  { id: 'board', label: 'To do and ideas', short: 'To do', icon: 'check', members: ['board', 'ideas'] },
  { id: 'mail', label: 'Inbox', short: 'Inbox', icon: 'mail', members: ['mail'] },
];
const hubOf = (leaf: string) => PAGES.find((h) => h.members.includes(leaf)) ?? (leaf === 'settings' || leaf === 'tools' ? { id: 'settings', label: 'Settings', short: 'Settings', icon: 'gear', members: ['settings', 'tools'] } : PAGES[0]);
const PHONE_NAV = ['today', 'control', 'board', 'mail'];
const Logo = ({ id }: { id: string }) => <svg className="brand" viewBox="0 0 40 40" aria-hidden="true">
  <defs><radialGradient id={`bb-ball-${id}`} cx=".42" cy=".38" r=".6"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#F4F6FF" /><stop offset="1" stopColor="#AAC3F0" /></radialGradient>
    <radialGradient id={`bb-halo-${id}`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#F4F6FF" stopOpacity=".55" /><stop offset="1" stopColor="#F4F6FF" stopOpacity="0" /></radialGradient></defs>
  <rect x="1" y="1" width="38" height="38" rx="12" fill="#0E162A" stroke="#AAC3F0" strokeOpacity=".45" />
  <circle cx="20" cy="17" r="11" fill={`url(#bb-halo-${id})`} />
  <circle cx="20" cy="17" r="6" fill={`url(#bb-ball-${id})`} />
  <rect x="9" y="29" width="22" height="3" rx="1.5" fill="#FFC63A" />
</svg>;

function App() {
  const { snap, update } = useSnapshot();
  const [page, setPage] = useState(() => (location.hash.slice(1) || 'today'));
  const [msg, setMsg] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [csv, setCsv] = useState<CsvStatus>({ state: 'idle', msg: '' });
  const go = useCallback((p: string) => { setPage(p); location.hash = p; window.scrollTo(0, 0); }, []);
  useEffect(() => bb.onNavigate((p) => go(p)), [go]);
  useEffect(() => { const h = () => { const p = location.hash.slice(1); if (p) setPage(p); }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  const toast = useCallback((m: string) => setMsg(m), []);
  // background CSV fetch: status + the files it brings back
  const updRef = useRef(update); updRef.current = update;
  useEffect(() => bb.onCsvStatus?.((st) => { setCsv(st); if (st.state === 'error' || st.state === 'login' || st.state === 'needs-you') setMsg(st.msg); }), []);
  useEffect(() => bb.onCsvFiles?.(async (files) => { await importCsvTexts(files, updRef.current, setMsg); }), []);
  // live stats fetch (no CSV): per-video numbers + follower count, merged like a CSV
  useEffect(() => bb.onStatsPosts?.(async (r) => { await updRef.current((st) => ({ ...st, stats: applyFetch(st.stats, r) })); }), []);
  useEffect(() => bb.onStatsStatus?.((st) => { if (st.state === 'error') setMsg(st.msg); }), []);
  // PC: keep the phone in sync
  const snapRef = useRef(snap); snapRef.current = snap;
  const apply = useCallback((st: AppState) => update(() => st), [update]);
  useEffect(() => { if (!isDesktop || !cloudConfigured) return; return listenPhone(() => snapRef.current, apply); }, [apply]);
  useEffect(() => { if (!isDesktop || !cloudConfigured || !snap) return; const t = setTimeout(() => syncTick(snap, apply), 2500); return () => clearTimeout(t); }, [snap, apply]);
  if (!snap) return <><Background /><div style={{ padding: 40, position: 'relative' }} className="muted">Loading…</div></>;
  const ctx = { snap, update, toast, go };
  const due = csvDue(snap);
  const buf = bufferInfo(snap);
  const today = ymd(new Date(snap.now));
  const dueTasks = allTasks(snap).filter((t) => t.col !== 'done' && (!t.due || t.due <= today)).length;
  const counts: Record<string, number> = { board: dueTasks, mail: snap.mail?.unread ?? 0, control: stockOf(snap).pending.length + autoOf(snap.state).alerts.filter((a) => !a.resolved && !a.read && a.kind !== 'hot').length };
  const hub = hubOf(page);
  const cur = LEAF[page] ?? LEAF.today;
  const backup = async () => { const p = await bb.backupNow(); update((s) => ({ ...s, lastBackup: new Date().toISOString() })); toast(`Saved backup: ${p.split(/[\\/]/).pop()}`); };
  const checkUpdate = async () => {
    if (snap.update?.ready) { toast(`Installing update ${snap.update.ready}…`); if (!(await bb.applyUpdate?.())) toast('Update failed, try again later'); return; }
    if (!bb.checkUpdate) return;
    toast('Checking for updates…');
    const r = await bb.checkUpdate();
    toast(r.error ? `Update check failed: ${r.error}` : r.ready ? `Update ${r.ready} is ready · click the button again to install` : `You are up to date (v${r.current})`);
  };
  const fetchCsv = () => { if (!bb.csvFetch) { go('analytics'); return; } setCsv({ state: 'running', msg: 'Starting…' }); bb.csvFetch(); };
  const Page = { today: Today, schedule: Schedule, board: Board, upload: Upload, analytics: Analytics, library: Library, overview: Overview, control: Control, libraries: Libraries, ideas: Ideas, mail: Mail, tools: Tools, settings: Settings }[page] || Today;
  const notes = notifications(snap, { due, buf, dueTasks, csv });
  const bellProps = { notes, go, fetchCsv, csv };
  const navIdx = PAGES.findIndex((p) => p.id === hub.id);
  return (
    <AppCtx.Provider value={ctx}>
      <Background />
      <aside className="glass vrail hide-phone" aria-label="Main">
        <button className="brand-btn" onClick={() => go('today')} aria-label="Today"><Logo id="pc" /></button>
        <nav className="vnav">
          <i className="vind" style={{ transform: `translateY(${Math.max(0, navIdx) * 50}px)`, opacity: navIdx < 0 ? 0 : 1 }} />
          {PAGES.map((p) => <button key={p.id} className={`vbtn ${hub.id === p.id ? 'on' : ''}`} onClick={() => go(hub.id === p.id ? page : p.members[0])} aria-label={p.label}>
            <Icon name={p.icon} size={19} />
            {(counts[p.id] ?? 0) > 0 && <span className="vcount">{Math.min(99, counts[p.id])}</span>}
            {p.id === 'analytics' && due && <span className="vdot" />}
            <span className="tip">{p.label}</span>
          </button>)}
        </nav>
        <div className="vfoot">
          {isDesktop && <button className={`vbtn upd ${snap.update?.ready ? 'ready' : ''}`} onClick={checkUpdate} aria-label="Updates"><Icon name="update" size={18} />{snap.update?.ready && <span className="vdot" />}<span className="tip">{snap.update?.ready ? `Install update ${snap.update.ready}` : 'Check for updates'}</span></button>}
          <button className="vbtn" onClick={backup} aria-label="Save backup now"><Icon name="save" size={18} /><span className="tip">Save backup now</span></button>
          <button className={`vbtn ${page === 'settings' ? 'on' : ''}`} style={page === 'settings' ? { background: 'var(--hl)', boxShadow: '0 0 24px var(--hl-glow)' } : undefined} onClick={() => go('settings')} aria-label="Settings"><Icon name="gear" size={18} /><span className="tip">Settings</span></button>
        </div>
      </aside>
      <div className="shell">
        <header className="topline hide-phone">
          <div className="tl-left">
            <div className="glass tpill ws">
              <span className="ws-av"><img src={avatarUrl} alt="" /><i className={snap.vaultOk ? '' : 'bad'} /></span>
              <span className="ws-name"><b>Badbounce</b><small>@badb0unce</small></span>
              <span className="crumb"><span>Launcher</span><span>›</span><b>{cur.short}</b></span>
            </div>
            <Search snap={snap} go={go} pages={Object.entries(LEAF).map(([id, l]) => ({ id, ...l, icon: 'grid' }))} actions={{ backup, fetchCsv }} />
          </div>
          <div className="tl-island" aria-hidden="true" />
          <div className="tl-right">
            {csv.state !== 'idle' && csv.state !== 'done' && <CsvPill csv={csv} />}
            <button className="btn accent pillbtn" onClick={() => go('ideas')}><Icon name="plus" size={15} sw={2.4} /> Idea</button>
            <ThemeButton className="glass theme-pill" label />
            <Clock ok={snap.vaultOk} />
            <Bell {...bellProps} />
            {isDesktop && bb.win && <div className="glass tpill winbtns">
              <button onClick={() => bb.win!('min')} title="Minimize" aria-label="Minimize"><Icon name="wmin" size={14} /></button>
              <button onClick={() => bb.win!('full')} title={snap.winFull ? 'Window (F11)' : 'Fullscreen (F11)'} aria-label="Toggle fullscreen"><Icon name={snap.winFull ? 'wrestore' : 'wmax'} size={14} /></button>
              <button className="x" onClick={() => bb.win!('close')} title="Close to tray" aria-label="Close"><Icon name="wclose" size={14} /></button>
            </div>}
          </div>
        </header>
        <header className="ptop phone-only">
          <button className="tb-brand" onClick={() => go('today')} aria-label="Today"><Logo id="ph" /></button>
          <div className="ptitle"><span>Badbounce V2</span><b>{cur.short}</b></div>
          <ThemeButton className="iconbtn sm" />
          <Bell {...bellProps} small />
          <button className="btn sm accent" onClick={() => go('ideas')} aria-label="New idea"><Icon name="plus" size={14} sw={2.6} /> Idea</button>
        </header>
        <nav className="glass pnav phone-only" aria-label="Main">
          {PHONE_NAV.map((id) => { const p = PAGES.find((x) => x.id === id)!; return (
            <button key={id} className={`pnav-btn ${hub.id === id ? 'on' : ''}`} onClick={() => { setMore(false); go(p.members[0]); }} aria-label={p.label}>
              <span className="pi"><Icon name={p.icon} size={21} />{counts[id] > 0 && <span className="count">{Math.min(99, counts[id])}</span>}</span>
              <span className="pl">{p.short}</span>
            </button>); })}
          <button className={`pnav-btn ${more || !PHONE_NAV.includes(hub.id) ? 'on' : ''}`} onClick={() => setMore((m) => !m)} aria-label="More pages">
            <span className="pi"><Icon name="more" size={21} />{due && <span className="badge-dot" />}</span><span className="pl">More</span>
          </button>
        </nav>
        {more && <div className="pmore-back phone-only" onClick={() => setMore(false)}>
          <div className="glass pmore" onClick={(e) => e.stopPropagation()}>
            {[...PAGES.filter((p) => !PHONE_NAV.includes(p.id)), { id: 'settings', label: 'Settings', short: 'Settings', icon: 'gear', members: ['settings', 'tools'] }].map((p) =>
              <button key={p.id} className={`pmore-btn ${hub.id === p.id ? 'on' : ''}`} onClick={() => { setMore(false); go(p.members[0]); }}>
                <span className="pi"><Icon name={p.icon} size={20} />{p.id === 'analytics' && due && <span className="badge-dot" />}</span>{p.short}
              </button>)}
          </div>
        </div>}
        <main className="content" key={page}>
          {!snap.vaultOk && <div className="glass card" style={{ borderColor: 'rgba(255,143,122,.5)' }}><b>Vault not found</b> <span className="muted">· {snap.vaultPath} · change it in Settings</span></div>}
          {(due || buf.days < 1) && (
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {due && <button className="btn sm pill-alert" onClick={fetchCsv} disabled={csv.state === 'running'}><Icon name="download" size={15} /> CSV due{isDesktop ? ' · fetch' : ''}</button>}
              {due && isDesktop && <button className="btn sm" onClick={() => go('analytics')}><Icon name="csv" size={15} /> Import</button>}
              {buf.days < 1 && buf.missing2 > 0 && <button className="btn sm pill-alert" onClick={() => bb.runGen(buf.missing2)}><Icon name="film" size={15} /> Buffer low · Gen x{buf.missing2}</button>}
            </div>
          )}
          {hub.members.length > 1 && <div className="v2-tabs" role="tablist">{hub.members.map((m) => <button key={m} role="tab" aria-selected={page === m} className={page === m ? 'on' : ''} onClick={() => go(m)}>{LEAF[m].short}</button>)}</div>}
          <Suspense fallback={<div className="muted" style={{ padding: 24 }}>Loading…</div>}><Page /></Suspense>
        </main>
      </div>
      <Toast msg={msg} onDone={() => setMsg(null)} />
      {isDesktop && <AutoDriver snap={snap} update={update} />}
      {!isDesktop && <ShareSheet />}
    </AppCtx.Provider>
  );
}

/* ---------- top bar pieces ---------- */
interface Note { key: string; icon: string; title: string; sub: string; y?: boolean; act?: () => void; extra?: React.ReactNode }
function notifications(snap: Snapshot, o: { due: boolean; buf: ReturnType<typeof bufferInfo>; dueTasks: number; csv: CsvStatus }): (Note & { kind: string })[] {
  const out: (Note & { kind: string })[] = [];
  if (o.due) out.push({ kind: 'csv', key: 'csv', icon: 'csv', y: true, title: 'Weekly TikTok CSV is due', sub: o.csv.state === 'running' ? o.csv.msg : 'Fetch it in the background, or import it by hand' });
  if (o.buf.days < 1 && o.buf.missing2 > 0) out.push({ kind: 'gen', key: 'buf', icon: 'film', y: true, title: `Buffer under 1 day`, sub: `Make ${o.buf.missing2} video${o.buf.missing2 > 1 ? 's' : ''} with Gen` });
  if (o.dueTasks) out.push({ kind: 'board', key: 'tasks', icon: 'check', title: `${o.dueTasks} task${o.dueTasks > 1 ? 's' : ''} due`, sub: 'Today and late' });
  if (snap.mail?.unread) out.push({ kind: 'mail', key: 'mail', icon: 'mail', title: `${snap.mail.unread} unread email${snap.mail.unread > 1 ? 's' : ''}`, sub: snap.mail.items.find((m) => m.unread)?.subject ?? '' });
  const au = autoOf(snap.state), pend = stockOf(snap).pending.length;
  for (const a of au.alerts.filter((x) => !x.resolved && !x.read).slice(0, 5)) out.push({ kind: a.id.startsWith('inbox-') ? 'templib' : 'control', key: `auto:${a.id}`, icon: a.kind === 'hot' ? 'sparkle' : 'bell', y: a.kind !== 'hot', title: a.title, sub: a.sub });
  if (au.enabled && pend) out.push({ kind: 'control', key: 'review', icon: 'radar', title: `${pend} video${pend > 1 ? 's' : ''} wait for your review`, sub: 'Approve the ones you want to post in the Control Room' });
  if (snap.update?.ready) out.push({ kind: 'update', key: 'upd', icon: 'sparkle', y: true, title: `Update ${snap.update.ready} is ready`, sub: 'Restarts the launcher' });
  return out;
}
function Bell({ notes, go, fetchCsv, csv, small }: { notes: ReturnType<typeof notifications>; go: (p: string) => void; fetchCsv: () => void; csv: CsvStatus; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; addEventListener('mousedown', h); return () => removeEventListener('mousedown', h); }, [open]);
  const n = notes.length, hot = notes.some((x) => x.y);
  const act = (k: string) => { setOpen(false); if (k === 'board') go('board'); else if (k === 'control') go('control'); else if (k === 'templib') { try { sessionStorage.setItem('bb.libTab', 'temp'); } catch { /* */ } go('libraries'); } else if (k === 'mail') go('mail'); else if (k === 'gen') go('today'); else if (k === 'update') bb.applyUpdate?.(); };
  return <div ref={ref} style={{ position: 'relative' }}>
    <button className={small ? 'iconbtn sm' : `glass round ${hot ? 'ring-on' : ''}`} onClick={() => setOpen((o) => !o)} aria-label={`${n} notifications`} title="Notifications" style={small ? { position: 'relative' } : undefined}>
      <Icon name="bell" size={small ? 16 : 18} />{n > 0 && <span className="vcount" style={small ? { position: 'absolute', top: -6, right: -6, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 8, background: 'var(--yellow)', color: 'var(--accent-ink)', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' } : undefined}>{n}</span>}
    </button>
    {open && <div className="glass dropdown right" style={small ? { position: 'fixed', top: 64, left: 12, right: 12, width: 'auto' } : undefined}>
      <div className="dd-head">Notifications</div>
      {!n && <div className="dd-item" style={{ cursor: 'default' }}><span className="dd-ico"><Icon name="check" size={16} /></span><span className="dd-txt"><span>All clear</span><small>Nothing needs you right now</small></span></div>}
      {notes.map((x) => <React.Fragment key={x.key}>
        <button className="dd-item" onClick={() => (x.kind === 'csv' ? undefined : act(x.kind))} style={x.kind === 'csv' ? { cursor: 'default' } : undefined}>
          <span className={`dd-ico ${x.y ? 'y' : ''}`}><Icon name={x.icon} size={16} /></span>
          <span className="dd-txt"><span>{x.title}</span><small>{x.sub}</small></span>
        </button>
        {x.kind === 'csv' && <div className="dd-acts">
          {isDesktop ? <>
            <button className="btn sm accent" disabled={csv.state === 'running' || csv.state === 'login'} onClick={() => { fetchCsv(); setOpen(false); }}><Icon name="download" size={14} sw={2.4} /> {csv.state === 'running' ? 'Fetching…' : 'Fetch automatically'}</button>
            <button className="btn sm" onClick={() => { setOpen(false); go('analytics'); }}>Import by hand</button>
          </> : <span className="small dim">The automatic fetch runs on the PC launcher.</span>}
        </div>}
        {x.kind === 'gen' && <div className="dd-acts"><button className="btn sm accent" onClick={() => { setOpen(false); bb.runGen(1); }}><Icon name="film" size={14} /> Run Gen</button></div>}
      </React.Fragment>)}
    </div>}
  </div>;
}
function CsvPill({ csv }: { csv: CsvStatus }) {
  const need = csv.state === 'login' || csv.state === 'needs-you' || csv.state === 'error';
  return <button className={`glass fetch-pill ${need ? 'need' : ''}`} onClick={() => (need ? bb.csvShow?.() : undefined)} title={csv.msg}>
    {need ? <Icon name="csv" size={15} /> : <Icon name="download" size={15} />}
    {csv.state === 'running' ? <><span>CSV · {csv.msg}</span><span className="spin" style={{ width: 12, height: 12, border: '2px solid rgba(255,255,255,.25)', borderTopColor: 'var(--yellow)', borderRadius: '50%' }} /></> : <span>{csv.state === 'login' ? 'Log in to TikTok' : csv.state === 'needs-you' ? 'CSV needs one click' : 'CSV fetch failed'}</span>}
    {need && <span className="small dim" onClick={(e) => { e.stopPropagation(); bb.csvCancel?.(); }} style={{ marginLeft: 4 }}>✕</span>}
  </button>;
}
function Clock({ ok }: { ok: boolean }) {
  const now = useNow(15000);
  return <div className="glass tpill clock" title={isDesktop ? (ok ? 'Vault connected' : 'Vault missing') : 'Synced with PC'}>
    <b>{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</b>
    <small>{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</small>
  </div>;
}
// phone: GitHub Pages caches the page ~10 min; check for a newer build when the app comes to the front
if (!isDesktop) {
  const mine = [...document.scripts].map((x) => x.src).find((x) => /assets\/main-/.test(x)) ?? '';
  const check = async () => {
    try {
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const m = html.match(/assets\/main-[\w-]+\.js/);
      if (m && mine && !mine.endsWith(m[0])) {
        let last = 0; try { last = +(sessionStorage.getItem('bb-reload') || 0); sessionStorage.setItem('bb-reload', String(Date.now())); } catch { /* ignore */ }
        if (Date.now() - last > 60e3) location.replace('./index.html?v=' + m[0].slice(12, 20) + location.hash);
      }
    } catch { /* offline */ }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 5 * 60e3);
  check();
}
// iOS ignores user-scalable=no in Safari: block pinch and double-tap zoom by hand (phone only)
if (!isDesktop) {
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastTouch < 300 && !(e.target as HTMLElement).closest('input,textarea,select')) e.preventDefault(); lastTouch = n; }, { passive: false });
}
installClickSfx();
createRoot(document.getElementById('root')!).render(<Gate><App /></Gate>);
