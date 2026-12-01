/* Control Room: review the auto-made videos, see which videos can go viral, which Konzepte win or fail,
   what the autopilot plans for the next slots, and what needs you. Logic lives in autopilot.ts / autoDecide.ts / AutoDriver.tsx. */
import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../ctx';
import { bb, isDesktop } from '../bridge';
import type { GenStatus } from '../bridge';
import { Header, Thumb } from './parts';
import { Icon, Spark } from '../ui';
import { Player, type Marker } from '../player';
import { buildPlan, fmtNum, hm, kColor, vn, ymd } from '../logic';
import type { Snapshot, AppState, Video } from '../types';
import { AUTO_GEN, CID_NAME, autoOf, cidOf, stockOf, type AutoState, type ConceptStat, type PostScore } from '../autopilot';
import { decide } from '../autoDecide';
import { VARIANTS, VARIANT_LABEL, variantOn } from '../variants';
import { armLabel, armStats } from '../dayPlan';
import TestOverview from './TestOverview';

const ST_COL: Record<string, string> = { hot: '#FF7A59', rising: 'var(--accent)', new: 'var(--muted)', ok: '#7FD9A8', weak: '#B8A2FF', flop: '#FF8F7A', winner: 'var(--accent)', failing: '#FF8F7A' };
const ST_TXT: Record<string, string> = { hot: 'HOT', rising: 'RISING', new: 'NEW', ok: 'OK', weak: 'WEAK', flop: 'FLOP', winner: 'WINNER', failing: 'FAILING' };
const cidColor = (cid: string | null) => kColor(cid ? parseInt(cid.slice(1), 10) : null);
const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

const Badge = ({ s }: { s: string }) => <span className="cr-badge" style={{ ['--bc' as string]: ST_COL[s] ?? 'var(--muted)' }}>{ST_TXT[s] ?? s}</span>;
const Ring = ({ v, color }: { v: number; color: string }) => <div className="cr-ring" style={{ background: `conic-gradient(${color} ${v * 3.6}deg, rgba(var(--wrgb),.1) 0)` }}><span>{v}</span></div>;

export default function Control() {
  const { snap, update, toast, go } = useApp();
  const au = autoOf(snap.state);
  const [gen, setGen] = useState<GenStatus>({ state: 'idle' });
  const [ready, setReady] = useState<Set<string>>(new Set(AUTO_GEN));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30e3); return () => clearInterval(t); }, []);
  useEffect(() => { bb.genStatus?.().then(setGen); bb.genReady?.().then((r) => setReady(new Set(r))); return bb.onGenStatus?.(setGen); }, []);
  const set = (f: (a: AutoState) => AutoState) => update((st: AppState) => ({ ...st, auto: f(autoOf(st)) }));
  const d = useMemo(() => decide(snap, now, { canGen: isDesktop, genReady: ready }), [snap, now, ready]);
  const viaClaude = au.producer !== 'launcher';
  const stock = stockOf(snap);
  const byNum = new Map(snap.videos.map((v) => [v.num, v] as const));
  const radar = [...d.scores].filter((s) => s.ageH <= 72).sort((a, b) => b.score - a.score).slice(0, 8);
  const maxMed = Math.max(1, ...d.stats.map((s) => s.medianViews));
  const alerts = au.alerts.filter((a) => !a.resolved && a.kind !== 'hot').slice(0, 8);
  const lastPull = snap.state.stats.snaps?.[snap.state.stats.snaps.length - 1]?.t;
  const decide1 = (num: number, v: 'ok' | 'no' | null) => set((a) => { const n = { ...a.approvals }; if (v) n[String(num)] = v; else delete n[String(num)]; return { ...a, approvals: n }; });
  const planList = Object.values(au.plans ?? {}).filter((pl) => pl.date >= ymd(now)).sort((x, y) => x.date.localeCompare(y.date));   // planned days, two days ahead
  const planNums = new Set(planList.flatMap((pl) => pl.items.map((i) => i.num)));
  const approveTomorrow = () => set((a) => ({ ...a, approvals: { ...a.approvals, ...Object.fromEntries(stock.pending.filter((v) => planNums.has(v.num)).map((v) => [String(v.num), 'ok' as const])) } }));
  const arms = useMemo(() => armStats(snap, now), [snap, now]);
  const VCOL: Record<string, string> = { testing: 'var(--st-info)', keep: 'var(--st-ok)', winner: 'var(--st-warn)', drop: 'var(--st-bad)', retest: 'var(--st-violet)' };
  const queueNow = (cid: string) => { if (!bb.genStart) return; set((a) => ({ ...a, genJobs: [...a.genJobs, { id: `${Date.now()}`, cid, num: Math.max(0, ...snap.videos.map((v) => Math.floor(v.num)), ...a.genJobs.map((j) => j.num)) + 1, state: 'queued' as const, at: new Date().toISOString(), reason: 'you asked' }] })); toast(`${cid} is queued for rendering`); };
  const copyGen = async (cid: string, n: number) => { await bb.copyText(`Gen x${n} ${cid}`); toast(`Copied "Gen x${n} ${cid}", paste it in the project chat`); };
  const nextRow = d.rows[0];
  const nextSlot = d.slots.find((s) => s.when.getTime() > now.getTime() && !s.taken);

  const Tog = ({ on, onClick, icon, label, title }: { on: boolean; onClick: () => void; icon: string; label: string; title: string }) =>
    <button className={`v2-tog ${on ? 'on' : ''}`} onClick={onClick} title={title} aria-pressed={on}><Icon name={icon} size={14} /><span>{label}</span><i /></button>;
  const queuedN = au.genJobs.filter((j) => j.state === 'queued').length;
  return <>
    <Header title="Control Room" right={<>
      {isDesktop && <button className="btn v2-top-btn" onClick={() => bb.statsFetch?.()} title="Pull the channel data now"><Icon name="update" size={15} /> Pull data</button>}
    </>} />
    <section className="v2-togs" aria-label="Switches">
      <Tog on={au.enabled} onClick={() => set((a) => ({ ...a, enabled: !a.enabled }))} icon="sparkle" label="Autopilot" title="When on: renders videos 3 h before the day's first slot and reacts to viral videos. You upload by hand." />
      <Tog on={au.cloud !== false} onClick={() => set((a) => ({ ...a, cloud: a.cloud === false }))} icon="update" label="Evening plan" title="ON: every evening from 22:00 the launcher plans tomorrow's 5 videos and writes the plan for the Automation mother thread. Its sub threads render them with Gen and save them into Results. OFF: the old local queue renders on this PC." />
      <Tog on={!!au.autoApprove} onClick={() => set((a) => ({ ...a, autoApprove: !a.autoApprove }))} icon="check" label="Auto-approve" title="ON: every new video passes the checks first (length 60-70 s, all four files, valid thumbnail, description rules, no long silence or black screen when ffmpeg is installed). Pass = approved and free to upload, fail = waits for your review with the reason. OFF: you check and approve yourself." />
      {VARIANTS.map((x) => <Tog key={x.id} on={variantOn(au, x.id)} onClick={() => set((a) => ({ ...a, variants: { ...a.variants, [x.id]: !variantOn(a, x.id) } }))} icon="film" label={x.label} title={`Variant "${x.label}" (${x.sub}). ON: the autopilot tests it once on every eligible concept (K1, K5, K6a, K7a, K7b, K8, K9, K10) and rides it when its post gets hot. OFF: never used.`} />)}
      <span className="v2-togs-sp" />
      <button className="v2-tog plain" onClick={() => set((a) => ({ ...a, producer: viaClaude ? 'launcher' : 'claude' }))} title="Who renders the videos"><Icon name="film" size={14} /><span>{viaClaude ? 'Claude renders' : 'Launcher renders (K6b, K9)'}</span></button>
      {viaClaude && <button className="v2-tog plain" onClick={() => set((a) => ({ ...a, model: ({ sonnet: 'haiku', haiku: 'opus', opus: 'sonnet' } as const)[a.model ?? 'sonnet'] }))} title="Which Claude model renders the videos (click to change). Sonnet is the safe default, Haiku is cheapest, Opus is the strongest."><Icon name="bolt" size={14} /><span>{au.model ?? 'sonnet'}</span></button>}
    </section>

    <section className="v2-stats">
      <div className="glass v2-stat"><span className={`v2-ico ${au.enabled ? 'ok' : ''}`}><Icon name="radar" size={16} /></span><div><b style={{ color: au.enabled ? 'var(--green)' : 'var(--dim)' }}>{au.enabled ? 'Running' : 'Off'}</b><small>autopilot</small></div></div>
      <div className="glass v2-stat"><span className="v2-ico info"><Icon name="clock" size={16} /></span><div><b className="num">{nextSlot ? hm(nextSlot.when) : '–'}</b><small>{nextRow && nextSlot ? <span style={{ color: cidColor(nextRow.cid) }}>{nextRow.cid} {CID_NAME[nextRow.cid]}</span> : 'next slot'}</small></div></div>
      <div className="glass v2-stat"><span className="v2-ico warn"><Icon name="film" size={16} /></span><div><b className="num" style={{ color: stock.pending.length ? 'var(--yellow)' : undefined }}>{stock.pending.length}</b><small>to review</small></div></div>
      <div className="glass v2-stat"><span className="v2-ico ok"><Icon name="check" size={16} /></span><div><b className="num">{stock.approved.length}</b><small>approved</small></div></div>
      <div className="glass v2-stat"><span className={`v2-ico ${gen.state === 'running' ? 'warn' : ''}`}><Icon name="bolt" size={16} /></span><div><b className="num">{gen.state === 'running' ? `${gen.cid} #${gen.num}` : queuedN ? `${queuedN} queued` : 'idle'}</b><small>{gen.state === 'running' ? (gen.msg ?? 'rendering') : 'rendering'}</small></div></div>
      <div className="glass v2-stat"><span className="v2-ico"><Icon name="download" size={16} /></span><div><b className="num">{lastPull ? ago(lastPull) : '–'}</b><small>data pull</small></div></div>
    </section>

    <div className="v2-cols">
      <div className="v2-col">
    {alerts.length > 0 && <section className="glass card v2-card cr-alerts">
      <div className="v2-h"><span className="v2-ico bad"><Icon name="bell" size={15} /></span><h2>Needs you</h2><span className="sp" /><span className="v2-pill bad">{alerts.length}</span></div>
      {alerts.map((a) => <div key={a.id} className="cr-alert">
        <div><b>{a.title}</b><div className="small muted">{a.sub}</div><div className="small dim">{ago(a.at)}{a.count > 1 ? ` · ${a.count}x` : ''}</div></div>
        <div className="row" style={{ gap: 6 }}>
          {a.id.startsWith('claude-') && <button className="btn sm" onClick={() => copyGen(a.id.slice(7), 3)}><Icon name="copy" size={13} /> Copy Gen x3</button>}
          <button className="btn sm" onClick={() => set((x) => ({ ...x, alerts: x.alerts.map((y) => (y.id === a.id ? { ...y, resolved: true } : y)) }))}>Dismiss</button>
        </div>
      </div>)}
    </section>}

    <section className="glass card v2-card">
      <div className="between"><div className="v2-h"><span className="v2-ico warn"><Icon name="film" size={15} /></span><h2>Review</h2><span className="v2-pill warn">{stock.pending.length} new</span></div>
        {!au.autoApprove && stock.pending.some((v) => planNums.has(v.num)) && <button className="btn sm primary" onClick={approveTomorrow}><Icon name="check" size={14} /> Approve tomorrow's {stock.pending.filter((v) => planNums.has(v.num)).length}</button>}</div>
      {!stock.pending.length && <div className="v2-empty"><Icon name="check" size={22} />Nothing to review</div>}
      {stock.approved.length > 0 && <p className="small dim">{stock.approved.length} approved video{stock.approved.length > 1 ? 's' : ''} ({stock.approved.map((v) => '#' + v.num).join(', ')}) wait on the Upload page. <button className="chip chip-btn" onClick={() => stock.approved.forEach((v) => decide1(v.num, null))}>Undo all</button></p>}
      <div className="cr-queue">
        {[...stock.pending].map((v) => <ReviewCard key={v.num} v={v} approved={au.approvals[String(v.num)] === 'ok'} onDecide={decide1} planned={d.rows.find((r) => r.cid === cidOf(v))} />)}
      </div>
      {stock.rejected.length > 0 && <p className="small dim">{stock.rejected.length} rejected video{stock.rejected.length > 1 ? 's' : ''} stay in Results and are never offered for upload. <button className="chip chip-btn" onClick={() => stock.rejected.forEach((v) => decide1(v.num, null))}>Undo all</button></p>}
    </section>

    {planList.map((tomorrow) => <section key={tomorrow.date} className="glass card v2-card">
      <div className="v2-h"><span className="v2-ico info"><Icon name="calendar" size={15} /></span><h2>{tomorrow.date === ymd(now) ? 'Today' : tomorrow.date === ymd(new Date(now.getTime() + 864e5)) ? 'Tomorrow' : tomorrow.date}</h2><span className="sp" /><span className="v2-pill">{tomorrow.items.filter((i) => snap.videos.some((v) => v.num === i.num && v.hasVideo)).length}/{tomorrow.items.length} delivered</span></div>
      {tomorrow.items.map((i) => { const got = snap.videos.some((v) => v.num === i.num && v.hasVideo); return <div key={i.num} className="cr-alert"><div><b>{hm(new Date(i.slotIso))}</b> · #{i.num} <span style={{ color: cidColor(i.cid) }}>{armLabel(`${i.cid}|${i.variant ?? 'plain'}`)}</span> <span className="chip">{i.kind === 'test' ? 'test' : 'best guess'}</span><div className="small dim">{i.reason}</div></div><span className="small" style={{ color: got ? 'var(--green)' : 'var(--dim)' }}>{got ? 'delivered' : 'rendering'}</span></div>; })}
    </section>)}

    <section className="glass card v2-card">
      <div className="v2-h"><span className="v2-ico violet"><Icon name="target" size={15} /></span><h2>Test board</h2></div>
      <TestOverview snap={snap} now={now} />
    </section>

    <section className="glass card v2-card">
      <div className="v2-h"><span className="v2-ico bad"><Icon name="radar" size={15} /></span><h2>Viral radar</h2><span className="sp" /><span className="v2-pill">last 3 days</span></div>
      {!radar.length ? <div className="v2-empty"><Icon name="radar" size={22} />No data yet</div> :
        <div className="grid g-auto">{radar.map((s) => <RadarCard key={s.link} s={s} snapPost={snap.state.stats.posts.find((p) => p.link && p.link.includes(s.link))} />)}</div>}
    </section>

      </div>
      <div className="v2-col">
        <Overview snap={snap} d={d} au={au} now={now} gen={gen} stock={stock} uploads={snap.state.uploads} />
      {au.genJobs.length > 0 && <section className="glass card v2-card">
        <div className="v2-h"><span className="v2-ico warn"><Icon name="film" size={15} /></span><h2>Render queue</h2></div>
        {[...au.genJobs].reverse().slice(0, 8).map((j) => <div key={j.id} className="row between small" style={{ gap: 8, flexWrap: 'wrap' }}><span><b>{j.cid}</b> #{j.num}{j.variant && <span className="hm-tag" style={{ marginLeft: 6 }}>{VARIANT_LABEL[j.variant]}</span>} <span className="dim">· {j.reason}{j.first ? ' · runs next' : ''}</span></span>
          <span className="row" style={{ gap: 6 }}>
            <span style={{ color: j.state === 'error' ? 'var(--red)' : j.state === 'done' ? 'var(--green)' : 'var(--muted)' }}>{j.state}{j.msg && j.state === 'error' ? `: ${j.msg.slice(0, 60)}` : ''}</span>
            {j.state === 'queued' && <><button className="btn sm" title="Render this one before all others" onClick={() => set((a) => ({ ...a, genJobs: a.genJobs.map((x) => (x.id === j.id ? { ...x, first: true } : { ...x, first: false })) }))}>Run next</button>
              <button className="btn sm danger" title="Remove from the queue" onClick={() => set((a) => ({ ...a, genJobs: a.genJobs.filter((x) => x.id !== j.id) }))}>Cancel</button></>}
            {j.state === 'running' && <button className="btn sm danger" title="Stops this render now. The job ends as 'Stopped by you'." onClick={async () => { await bb.genStop?.(); toast(`Render of ${j.cid} #${j.num} stopped`); }}>Stop</button>}
          </span></div>)}
        <button className="btn sm" onClick={() => set((a) => ({ ...a, genJobs: a.genJobs.filter((j) => j.state === 'queued' || j.state === 'running') }))}>Clear finished</button>
      </section>}
    <section className="glass card v2-card">
      <div className="v2-h"><span className="v2-ico ok"><Icon name="star" size={15} /></span><h2>Concepts</h2></div>
      {[...d.stats].sort((a, b) => b.hotScore - a.hotScore || b.medianViews - a.medianViews).map((s) => <ConceptRow key={s.cid} s={s} max={maxMed} canGen={viaClaude || ready.has(s.cid)} onQueue={() => queueNow(s.cid)} onCopy={() => copyGen(s.cid, 3)} />)}
    </section>
      </div>
    </div>
  </>;
}

const PLAN_AT = 22;
function ReviewCard({ v, approved, onDecide, planned }: { v: Video; approved: boolean; onDecide: (n: number, d: 'ok' | 'no' | null) => void; planned?: { cid: string } }) {
  const [play, setPlay] = useState(false);
  const [marks, setMarks] = useState<Marker[]>([]);
  const [sure, setSure] = useState(false);   // Reject needs a second click: cards move up when a neighbour is approved, so a fast second click must never reject by accident (Mo 2026-11-25)
  const cid = cidOf(v);
  return <div className={`cr-card ${approved ? 'ok' : ''}`}>
    <div className={`cr-vid ${play && v.videoFile ? 'on' : ''}`} onClick={() => { if (!play) setPlay(true); }}>
      {play && v.videoFile ? <>
        <Player src={bb.fileUrl(v.videoFile)} active markers={marks} onMarkers={setMarks} startVolume={0.5} />
        <button className="btn sm icon cr-close" onClick={(e) => { e.stopPropagation(); setPlay(false); }} aria-label="Close player" title="Close player"><Icon name="x" size={12} /></button>
      </> : <><Thumb v={v} w={108} h={192} /><span className="cr-play"><Icon name="play" size={20} /></span></>}
    </div>
    <div className="cr-info">
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><b>#{vn(v.num)}</b>{cid && <span className="chip" style={{ color: cidColor(cid) }}><span className="dot" style={{ background: cidColor(cid) }} />{cid} {CID_NAME[cid]}</span>}{v.variant && <span className="chip">{VARIANT_LABEL[v.variant]}</span>}{approved && <span className="chip" style={{ color: 'var(--green)' }}>approved</span>}{planned && planned.cid === cid && <span className="chip">planned today</span>}</div>
      <div className="small muted cr-desc">{(v.description || '').split('\n').filter(Boolean).slice(0, 2).join(' ')}</div>
      <div className="small dim">{v.durationSec ? `${Math.round(v.durationSec)} s` : ''}{v.durationSec && (v.durationSec < 60 || v.durationSec > 70) ? ' · outside 60-70 s' : ''}</div>
      <div className="row cr-actions" style={{ gap: 6, flexWrap: 'wrap' }}>
        {approved ? <button className="btn sm" onClick={() => onDecide(v.num, null)}>Undo</button> : <button className="btn sm primary" onClick={() => onDecide(v.num, 'ok')}><Icon name="check" size={13} /> Approve</button>}
        <button className="btn sm danger" onClick={() => { if (!sure) { setSure(true); setTimeout(() => setSure(false), 4000); } else onDecide(v.num, 'no'); }}>{sure ? 'Really reject?' : 'Reject'}</button>
        <button className="btn sm icon" title="Open folder" onClick={() => bb.openPath(v.folder)}><Icon name="folder" size={13} /></button>
      </div>
    </div>
  </div>;
}

function RadarCard({ s, snapPost }: { s: PostScore; snapPost?: { hist?: [number, number][]; histStep?: number; postTime?: string; title: string } }) {
  const col = ST_COL[s.status];
  const pts = useMemo(() => { const h = snapPost?.hist; if (!h || h.length < 3) return []; let c = 0; return [...h].sort((a, b) => a[0] - b[0]).map(([, v]) => (c += v)); }, [snapPost]);
  return <div className="cr-radar" style={{ ['--bc' as string]: col }}>
    <Ring v={s.score} color={col} />
    <div className="cr-rbody">
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><Badge s={s.status} />{s.cid && <span className="chip" style={{ color: cidColor(s.cid) }}>{s.cid}</span>}<b>{s.num != null ? `#${vn(s.num)}` : ''}</b><span className="small dim">{s.ageH < 48 ? `${Math.round(s.ageH)} h` : `${Math.round(s.ageH / 24)} d`} old</span></div>
      <div className="small"><b>{fmtNum(s.views)}</b> views{s.ratio != null && <span className="muted"> · {s.ratio.toFixed(1)}x usual</span>}{s.lastHour != null && <span className="muted"> · +{fmtNum(s.lastHour)} last hour</span>}</div>
      {pts.length > 2 && <Spark values={pts} color={col} height={34} />}
      <div className="small dim">{s.reasons.slice(0, 2).join(' · ') || 'not enough data yet'}</div>
    </div>
  </div>;
}

function ConceptRow({ s, max, canGen, onQueue, onCopy }: { s: ConceptStat; max: number; canGen: boolean; onQueue: () => void; onCopy: () => void }) {
  const st = s.status;
  return <div className="cr-concept">
    <div className="row between"><span><span className="dot" style={{ background: cidColor(s.cid), display: 'inline-block', marginRight: 6 }} /><b>{s.cid}</b> <span className="muted">{s.name}</span></span><Badge s={st} /></div>
    <div className="cr-bar"><i style={{ width: `${Math.max(2, (s.medianViews / max) * 100)}%`, background: cidColor(s.cid) }} /></div>
    <div className="row between small dim"><span>{s.judged ? `median ${fmtNum(s.medianViews)} views · ${s.posts} posts${s.trend ? ` · ${s.trend === 'up' ? '▲' : s.trend === 'down' ? '▼' : '–'}` : ''}` : `${s.posts} posts, no verdict yet`}</span>
      <span>{s.stock ? `${s.stock} in stock ` : 'no stock '}{canGen ? <button className="chip chip-btn" onClick={onQueue}>render 1</button> : <button className="chip chip-btn" title="This Konzept needs Claude (new machine, song or seed search)" onClick={onCopy}>Gen x3</button>}</span></div>
  </div>;
}

/* "What is the autopilot doing, why, and when": right now, next 30 hours, and a log of what it already did. */
function Overview({ snap, d, au, now, gen, stock, uploads }: { snap: Snapshot; d: ReturnType<typeof decide>; au: AutoState; now: Date; gen: GenStatus; stock: ReturnType<typeof stockOf>; uploads: AppState['uploads'] }) {
  const queued = au.genJobs.filter((j) => j.state === 'queued'), running = au.genJobs.find((j) => j.state === 'running');
  const upcoming = d.slots.filter((s) => s.when.getTime() > now.getTime() && s.when.getTime() - now.getTime() < 30 * 3600e3);
  // headline: what is happening right now
  let headline: string, hTone = 'info', hIcon = 'radar';
  if (!au.enabled) { headline = 'Autopilot is off'; hTone = ''; }
  else if (gen.state === 'running' || running) { headline = `Rendering ${gen.cid ?? running?.cid} #${gen.num ?? running?.num}`; hTone = 'warn'; hIcon = 'film'; }
  else if (queued.length) { headline = `${queued.length} queued`; hTone = 'warn'; hIcon = 'film'; }
  else { headline = 'Idle'; hTone = 'ok'; }
  const dayStart = (iso: string) => { const day = ymd(new Date(iso)); const first = d.slots.find((x) => ymd(x.when) === day); return first ? hm(new Date(first.when.getTime() - 3 * 3600e3)) : '–'; };
  const log = [...(au.log ?? [])].reverse().slice(0, 14);
  const dot = { plan: 'var(--yellow)', render: 'var(--blue, #6aa9ff)', upload: 'var(--green)', warn: 'var(--red)', info: 'var(--dim)' } as const;
  return <>
    <section className="glass card v2-card">
    <div className="v2-h"><span className={`v2-ico ${hTone}`}><Icon name={hIcon} size={15} /></span><h2>{headline}</h2><span className="sp" /><span className="v2-pill">next 30 h</span></div>
    <div>
      <div className="v2-ovlist">
        {upcoming.length ? upcoming.map((s) => {
          const up = Object.entries(uploads).find(([, u]) => new Date(u.slot ?? u.at).toISOString() === s.iso);
          const row = d.rows.find((r) => r.slotIso === s.iso);
          const day = ymd(s.when) === ymd(now) ? 'Today' : s.when.toLocaleDateString('en-GB', { weekday: 'short' });
          let what: React.ReactNode, why = '', color = 'var(--muted)';
          if (up) { what = <>#{vn(+up[0])} is posted</>; why = 'marked as uploaded by hand'; color = 'var(--green)'; }
          else if (au.cloud !== false) {
            const bp = buildPlan(snap, now, 3).find((x) => x.when.toISOString() === s.iso && x.video);
            const pi = Object.values(au.plans ?? {}).flatMap((pl) => pl.items).find((i) => i.slotIso === s.iso);
            const pc = bp ? cidOf(bp.video!) : pi?.cid;
            if (bp) { what = <><span className="dot" style={{ background: cidColor(pc ?? '') }} /> #{vn(bp.video!.num)} {pc ? `${pc} ${CID_NAME[pc] ?? ''}` : ''}</>; why = 'approved and ready to post'; }
            else if (pi) { what = <><span className="dot" style={{ background: cidColor(pi.cid) }} /> #{pi.num} {pi.cid} {CID_NAME[pi.cid]}</>; why = `${pi.reason}. ${snap.videos.some((v) => v.num === pi.num && v.hasVideo) ? 'Video is in Results, waiting for your review.' : 'A sub thread renders it.'}`; }
            else { what = <span className="dim">Not planned yet</span>; why = `The plan for this day is made at ${PLAN_AT}:00, two days before.`; }
          }
          else if (row) {
            const ready = stock.approved.find((v) => cidOf(v) === row.cid);
            const job = au.genJobs.find((j) => j.cid === row.cid && (j.state === 'queued' || j.state === 'running'));
            what = <><span className="dot" style={{ background: cidColor(row.cid) }} /> {row.cid} {CID_NAME[row.cid]}</>;
            why = `${row.reason}. ${ready ? `Video #${ready.num} is ready to post.` : job ? `Its video is ${job.state === 'running' ? 'rendering now' : 'queued for rendering'}.` : 'No video yet, a render will be queued.'}`;
          } else { what = <span className="dim">Not planned yet</span>; why = `Planning for this day starts at ${dayStart(s.iso)} (3 h before its first slot).`; }
          return <div key={s.iso} className="v2-ov"><b className="num" style={{ minWidth: 70 }}>{day} {hm(s.when)}</b><div style={{ minWidth: 0 }}><div style={{ color }}>{what}</div><div className="small dim">{why}</div></div></div>;
        }) : <div className="empty">No slots in the next 30 hours.</div>}
      </div>
        {log.length ? log.slice(0, 8).map((e, i) => <div key={i} className="v2-ov log" title={e.text}><span className="dot" style={{ background: dot[e.kind] }} /><div style={{ minWidth: 0 }}><div className="small v2-1l">{e.text}</div></div><small className="dim">{ago(e.t)}</small></div>) : <div className="v2-empty"><Icon name="bolt" size={22} />No actions yet</div>}
      </div>
    </section>
  </>;
}
