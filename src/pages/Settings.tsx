import React from 'react';
import { useApp } from '../ctx';
import { Header } from './parts';
import { bb, isDesktop, type ProgressInfo } from '../bridge';
import { SyncCard } from '../cloud/SyncCard';
import type { Settings as S } from '../types';
import { sfxOn, setSfx, sfxTheme, setSfxTheme, SFX_THEMES, type SfxTheme } from '../sfx';
import { MODES, setMode, sunTimes, useTheme, type Mode } from '../theme';
import { EDGES, EDGE_LABEL, QUALITY, QUALITY_LABEL, edgeStyle, lensOn, lensQuality, setEdge, setLens, setQuality, type Edge, type Quality } from '../lens';

function Appearance() {
  const { mode, theme } = useTheme();
  const [snd, setSnd] = React.useState(sfxOn());
  const [lens, setLensS] = React.useState(lensOn());
  const [edge, setEdgeS] = React.useState<Edge>(edgeStyle());
  const [qual, setQualS] = React.useState<Quality>(lensQuality());
  const [sth, setSth] = React.useState<SfxTheme>(sfxTheme());
  const t = sunTimes(new Date()), f = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const shift = (d: Date, m: number) => new Date(d.getTime() + m * 60e3);
  const label: Record<Mode, string> = { auto: 'Auto', dark: 'Dark', medium: 'Medium', light: 'Light' };
  return <div className="glass card">
    <div className="between"><h2>Appearance</h2><span className="small dim">Now: {theme === 'dark' ? 'night' : theme === 'medium' ? 'dusk' : 'day'}</span></div>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{MODES.map((m) => <button key={m} className={`btn sm ${mode === m ? 'white' : ''}`} onClick={() => setMode(m)}>{label[m]}</button>)}</div>
    <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}><span><b>Glass refraction</b><div className="small dim">Panels bend the picture behind them and split the light at the edge. Turn off if the launcher feels slow.</div></span><input type="checkbox" checked={lens} onChange={(e) => { setLensS(e.target.checked); setLens(e.target.checked); }} /></label>
    {lens && <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
      <label className="f" style={{ flex: 1, minWidth: 160 }}>Glass edge<select className="in" value={edge} onChange={(e) => { const v = e.target.value as Edge; setEdgeS(v); setEdge(v); }}>{EDGES.map((v) => <option key={v} value={v}>{EDGE_LABEL[v]}</option>)}</select></label>
      <label className="f" style={{ flex: 1, minWidth: 160 }}>Glass quality<select className="in" value={qual} onChange={(e) => { const v = e.target.value as Quality; setQualS(v); setQuality(v); }}>{QUALITY.map((v) => <option key={v} value={v}>{QUALITY_LABEL[v]}</option>)}</select><span className="small dim">Balanced is smoother. Light is smoothest.</span></label>
    </div>}
    <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}><span><b>UI sounds</b><div className="small dim">Soft ticks on buttons and moving tasks, a bell for finished uploads</div></span><input type="checkbox" checked={snd} onChange={(e) => { setSnd(e.target.checked); setSfx(e.target.checked); }} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} /></label>
    <label className="f">Sound theme<select className="in" value={sth} onChange={(e) => { const t = e.target.value as SfxTheme; setSth(t); setSfxTheme(t); }}>{SFX_THEMES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select><span className="small dim">Plays a click, a drop and a done sound when you pick one. Library: UI SFX, CC0.</span></label>
    <div className="small muted" style={{ lineHeight: 1.6 }}>Auto follows the sun in Hamm (NRW). Today: sunrise {f(t.rise)}, sunset {f(t.set)}.<br />Dark until {f(shift(t.rise, -45))} · medium until {f(shift(t.rise, 45))} · light until {f(shift(t.set, -45))} · medium until {f(shift(t.set, 45))} · then dark.</div>
  </div>;
}

function ProgressScreen() {
  const [p, setP] = React.useState<ProgressInfo | null>(null);
  React.useEffect(() => {
    if (!bb.progressInfo) return;
    const load = () => bb.progressInfo!().then(setP).catch(() => {});
    load(); const off = bb.onProgressChanged?.(load); const t = setInterval(load, 5000);
    return () => { off?.(); clearInterval(t); };
  }, []);
  if (!bb.progressInfo) return null;
  if (!p) return <div className="glass card"><h2>Progress screen</h2><div className="small dim">Loading…</div></div>;
  const set = async (patch: Parameters<NonNullable<typeof bb.progressSet>>[0]) => setP(await bb.progressSet!(patch));
  const cmd = async (c: Parameters<NonNullable<typeof bb.progressCmd>>[0]) => setP(await bb.progressCmd!(c));
  const chosen = p.displays.find((d) => d.chosen)?.id ?? p.displays[0]?.id;
  return <div className="glass card">
    <div className="between"><h2>Progress screen</h2><span className="small dim">{p.visible ? (p.full ? 'Showing · full screen' : 'Showing · window') : 'Hidden'}</span></div>
    <div className="row" style={{ justifyContent: 'space-between' }}><span><b>Claude account</b><div className="small dim">{p.signedIn ? 'Signed in · the board updates live' : 'Not signed in · sign in with your email (Google may be blocked)'}</div></span>
      {p.signedIn ? <button className="btn sm" onClick={() => cmd('signout')}>Sign out</button> : <button className="btn primary sm" onClick={() => cmd('signin')}>Sign in</button>}</div>
    <label className="f">Show on monitor<select className="in" value={chosen} onChange={(e) => set({ display: +e.target.value })}>{p.displays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
    <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}><span><b>Open when the launcher starts</b><div className="small dim">Always starts in full screen</div></span><input type="checkbox" checked={p.autostart} onChange={(e) => set({ autostart: e.target.checked })} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} /></label>
    <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}><span><b>Hide the claude.ai bar</b><div className="small dim">Only the progress page fills the screen</div></span><input type="checkbox" checked={p.hideBar} onChange={(e) => set({ hideBar: e.target.checked })} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} /></label>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <button className="btn primary sm" onClick={() => cmd('toggle')}>{p.visible ? 'Hide' : 'Show'}</button>
      <button className="btn sm" onClick={() => cmd('full')}>{p.visible && p.full ? 'Exit full screen' : 'Full screen'}</button>
      <button className="btn sm" onClick={() => cmd('reload')}>Reload</button>
      <button className="btn sm" onClick={() => cmd('browser')}>Open in browser</button>
    </div>
    <div className="small muted">Ctrl+Alt+P shows or hides it · F11 in the window switches full screen · mouse to the top edge shows an exit button</div>
  </div>;
}

export default function Settings() {
  const { snap, update, toast } = useApp();
  const s = snap.state.settings;
  const set = (p: Partial<S>) => update((st) => ({ ...st, settings: { ...st.settings, ...p } }));
  const Toggle = ({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) =>
    <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}><span><b>{label}</b>{hint && <div className="small dim">{hint}</div>}</span><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} /></label>;
  return <>
    <Header title="Settings" sub={isDesktop ? `Vault: ${snap.vaultPath}` : 'Shared with the PC launcher'} />
    <section className="grid g-auto">
      <div className="glass card">
        <h2>Schedule</h2>
        <label className="f">Day 1 of the warm-up<input className="in" type="date" value={s.day1} onChange={(e) => set({ day1: e.target.value })} /></label>
        <label className="f">CSV reminder day<select className="in" value={s.csvWeekday} onChange={(e) => set({ csvWeekday: +e.target.value })}>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
      </div>
      <Appearance />
      {isDesktop && <div className="glass card">
        <h2>Dynamic Island</h2>
        <Toggle on={s.islandEnabled} onChange={(v) => set({ islandEnabled: v })} label="Show the island" hint="Ctrl+Alt+B opens it any time" />
        <Toggle on={s.dnd} onChange={(v) => set({ dnd: v })} label="Do not disturb" hint="No pop-downs until you switch it off" />
        <Toggle on={s.dndFullscreen} onChange={(v) => set({ dndFullscreen: v })} label="Quiet during full-screen apps" hint="Games, videos, presentations" />
        <Toggle on={s.quietEnabled !== false} onChange={(v) => set({ quietEnabled: v })} label="Quiet hours" hint={s.quietEnabled !== false ? `No pop-downs from ${s.quietFrom}:00 to ${s.quietTo}:00` : 'Off: alerts can pop down at any hour'} />
        {s.quietEnabled !== false && <div className="row"><label className="f" style={{ flex: 1 }}>Quiet from<input className="in" type="number" min={0} max={23} value={s.quietFrom} onChange={(e) => set({ quietFrom: +e.target.value })} /></label><label className="f" style={{ flex: 1 }}>Quiet until<input className="in" type="number" min={0} max={23} value={s.quietTo} onChange={(e) => set({ quietTo: +e.target.value })} /></label></div>}
        <button className="btn" onClick={() => bb.islandToast('Test alert', 'This is how a pop-down looks')}>Test the island</button>
      </div>}
      {isDesktop && <div className="glass card">
        <div className="between"><h2>App</h2>{snap.update && <span className="small dim">Version {snap.update.current}{snap.update.error ? ` · update failed: ${snap.update.error}` : ''}</span>}</div>
        <Toggle on={s.autostart} onChange={(v) => { set({ autostart: v }); bb.setAutostart(v); }} label="Start with Windows" />
        <label className="f">Badbounce vault folder<input className="in" defaultValue={snap.vaultPath} onBlur={async (e) => { if (e.target.value !== snap.vaultPath && bb.setVault) { await bb.setVault(e.target.value); toast('Vault folder changed'); } }} /></label>
        <label className="f">Claude project link<input className="in" value={s.projectUrl} onChange={(e) => set({ projectUrl: e.target.value })} /></label>
        <div className="row" style={{ justifyContent: 'space-between' }}><span><b>Backup</b><div className="small dim">Weekly automatic · last: {snap.state.lastBackup ? new Date(snap.state.lastBackup).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never'}</div></span>
          <button className="btn primary sm" onClick={async () => { const p = await bb.backupNow(); await update((st) => ({ ...st, lastBackup: new Date().toISOString() })); toast(`Saved ${p.split(/[\\/]/).pop()}`); }}>Save now</button></div>
        <button className="btn" onClick={() => bb.openVault('.claude-workspace/launcher-data/backups')}>Open backups folder</button>
      </div>}
      {isDesktop && <ProgressScreen />}
      <SyncCard />
    </section>
  </>;
}
