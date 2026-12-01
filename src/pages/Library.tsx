import React, { useMemo, useState } from 'react';
import { useApp } from '../ctx';
import { isReady, kColor, KONZEPTE, uid, ymd, vn, isAutomationVideo, matchPosts, fmtNum } from '../logic';
import { doUploadPack } from '../actions';
import { Header } from './parts';
import { Icon, KChip, Stages } from '../ui';
import { bb, isDesktop } from '../bridge';
import { autoRatings, type AutoKey } from '../ratings';
import type { Task, Video, PostStat } from '../types';

const RATE: { key: AutoKey; label: string; icon: string; tint: string }[] = [
  { key: 'views', label: 'Views', icon: 'play', tint: '#FFC63A' },
  { key: 'followers', label: 'New followers', icon: 'users', tint: '#AAC3F0' },
  { key: 'comments', label: 'Comments', icon: 'sparkle', tint: '#FF8F7A' },
  { key: 'engagement', label: 'Engagement', icon: 'sparkle', tint: '#7FD9A8' },
];

/** 10 steps, read only: filled from the collected TikTok numbers. */
function Scale({ value, tint, label }: { value?: number; tint: string; label: string }) {
  return <div className="v2-scale" role="img" aria-label={`${label}: ${value ?? 'not rated yet'}`} style={{ ['--c' as string]: tint }}>
    {Array.from({ length: 10 }, (_, i) => <span key={i} className={value != null && i < value ? 'on' : ''} />)}
  </div>;
}

const n0 = (x?: number) => (x == null ? '–' : fmtNum(x));
/** The collected TikTok number behind each score. */
function rawOf(p: PostStat | undefined, k: AutoKey) {
  if (!p) return '';
  if (k === 'views') return n0(p.views);
  if (k === 'followers') return p.newFollowers == null ? '–' : `+${p.newFollowers}`;
  if (k === 'comments') return n0(p.comments);
  const e = p.views ? (((p.likes || 0) + (p.comments || 0) + (p.shares || 0) + (p.saves || 0)) / p.views) * 100 : null;
  return e == null ? '–' : `${e.toFixed(1)}%`;
}

/** Your own prediction: click a step to set it, click the same step again to clear it. */
function PickScale({ value, tint, onChange, label }: { value?: number; tint: string; onChange: (v: number | undefined) => void; label: string }) {
  return <div className="v2-scale pick" role="group" aria-label={label} style={{ ['--c' as string]: tint }}>
    {Array.from({ length: 10 }, (_, i) => <button key={i} type="button" className={value != null && i < value ? 'on' : ''} title={`${label}: ${i + 1}`} aria-label={`${label} ${i + 1}`} onClick={() => onChange(value === i + 1 ? undefined : i + 1)} />)}
  </div>;
}

export default function Library() {
  const { snap, update, toast } = useApp();
  const [k, setK] = useState<number | null>(null);
  const [src, setSrc] = useState<'all' | 'auto' | 'manual'>('all');
  const [open, setOpen] = useState<number | null>(null);
  const views = useMemo(() => { const m = new Map<number, number>(); for (const x of matchPosts(snap)) if (x.num != null && x.post.views != null) m.set(x.num, x.post.views); return m; }, [snap]);
  const all = [...snap.videos].filter((v) => k == null || v.konzept === k).sort((a, b) => b.num - a.num);
  const nAuto = snap.videos.filter((v) => isAutomationVideo(v.num)).length;
  const vids = all.filter((v) => src === 'all' || (src === 'auto') === isAutomationVideo(v.num));
  const partTwo = async (num: number, konzept: number | null) => {
    const t: Task = { id: uid(), title: `Part 2 of #${vn(num)}: rematch / follow-up`, tag: konzept ? `Konzept ${konzept}` : 'Part 2', konzept, prio: 'High', col: 'todo', due: ymd(new Date()), createdAt: new Date().toISOString() };
    await update((st) => ({ ...st, tasks: [t, ...st.tasks] }));
    toast(`Part 2 task for #${vn(num)} added`);
  };
  const setPotential = (num: number, v: number | undefined) => update((st) => {
    const cur = { ...(st.ratings?.[String(num)] ?? {}) };
    if (v == null) delete cur.potential; else cur.potential = v;
    return { ...st, ratings: { ...(st.ratings ?? {}), [String(num)]: cur } };
  });
  const rated = useMemo(() => autoRatings(snap), [snap]);
  const card = (v: Video) => {
    const up = snap.state.uploads[String(v.num)], auto = isAutomationVideo(v.num), r = rated[String(v.num)] ?? { young: false };
    const stage = up ? 5 : isReady(v) ? 4 : v.hasVideo ? 3 : v.hasThumb ? 2 : 1;
    const url = v.thumbFile ? bb.fileUrl(v.thumbFile) : '';
    const short = v.durationSec != null && v.durationSec < 60, vw = views.get(v.num);
    const avg = r.overall ?? null;
    return <div key={v.num} className={`glass v2-lcard ${auto ? 'auto' : ''}`}>
      <div className="poster" style={{ backgroundImage: url ? `url("${url}")` : undefined }}>
        {!url && <div className="ball" />}
        <span className="tag"><KChip k={v.konzept} label={`K${v.konzept ?? '?'}`} /></span>
        {auto && <span className="v2-autobadge" title="Made by the automation"><Icon name="bolt" size={11} sw={2.6} />auto</span>}
        {v.durationSec != null && <span className="chip" style={{ position: 'absolute', right: 8, bottom: 8, background: 'rgba(0,0,0,.55)' }} title={short ? 'Under 1 minute: counts for reach, not for Creator Rewards payouts' : 'Over 1 minute'}>{Math.round(v.durationSec)} s</span>}
      </div>
      <div className="v2-lbody">
        <div className="between" style={{ alignItems: 'center' }}><b style={{ fontSize: 17 }}>#{vn(v.num)}</b>{avg != null ? <span className="v2-pill warn" title={r.young ? 'So far: under 24 h old, the score still moves' : 'Overall score from the numbers (views 40%, followers 30%, engagement 15%, comments 15%)'}><Icon name="star" size={11} />{avg.toFixed(1)}{r.young ? ' so far' : ''}</span> : vw != null ? <span className="v2-pill"><Icon name="play" size={10} />{fmtNum(vw)}</span> : <span className="small dim">{KONZEPTE[v.konzept ?? 0]?.name ?? ''}</span>}</div>
        <Stages n={stage} />
        <div className="v2-rate">
          {RATE.map((x) => <div key={x.key} className="v2-rate-row"><span title={x.label}><Icon name={x.icon} size={12} color={x.tint} /></span><Scale value={r[x.key]} tint={x.tint} label={`${x.label} #${vn(v.num)}`} /><b className="num">{r[x.key] ?? '–'}</b><span className="v2-raw num">{rawOf(r.post, x.key)}</span></div>)}
          <div className="v2-rate-row"><span title="Your potential prediction"><Icon name="star" size={12} color="#C792FF" /></span><PickScale value={snap.state.ratings?.[String(v.num)]?.potential} tint="#C792FF" label={`Potential #${vn(v.num)}`} onChange={(n) => setPotential(v.num, n)} /><b className="num">{snap.state.ratings?.[String(v.num)]?.potential ?? '–'}</b></div>
          {r.post && <div className="v2-raw-line small dim num" title="Likes · shares · saves · average watch time · watched to the end">♥ {n0(r.post.likes)} · ↗ {n0(r.post.shares)} · ⚑ {n0(r.post.saves)} · {r.post.avgWatch != null ? `${r.post.avgWatch.toFixed(0)} s` : '– s'} · {r.post.fullWatch != null ? `${r.post.fullWatch.toFixed(0)}% to end` : '–'}</div>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {isReady(v) && !up && <button className="btn sm primary" onClick={() => doUploadPack(v.num, toast)}><Icon name="upload" size={13} /> Upload</button>}
          {up && <span className="small dim">{new Date(up.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>}
          <span style={{ flex: 1 }} />
          {isDesktop && <button className="btn sm icon" onClick={() => bb.openPath(v.folder)} title="Open folder" aria-label="Open folder"><Icon name="folder" size={14} /></button>}
          <button className={`btn sm icon ${open === v.num ? 'white' : ''}`} onClick={() => setOpen(open === v.num ? null : v.num)} title="Notes" aria-label="Notes"><Icon name="pen" size={14} /></button>
          {up && <button className="btn sm icon" onClick={() => partTwo(v.num, v.konzept)} title="Did well: add a Part 2 task" aria-label="Did well: add a Part 2 task"><Icon name="plus" size={14} /></button>}
        </div>
        {open === v.num && <textarea className="in" rows={3} placeholder="What worked, what to try next…" defaultValue={snap.state.notes[String(v.num)] ?? ''} onBlur={(e) => update((st) => ({ ...st, notes: { ...st.notes, [String(v.num)]: e.target.value } }))} />}
        {open !== v.num && snap.state.notes[String(v.num)] && <span className="small muted v2-note-clip">{snap.state.notes[String(v.num)]}</span>}
      </div>
    </div>;
  };
  const autoV = vids.filter((v) => isAutomationVideo(v.num)), manV = vids.filter((v) => !isAutomationVideo(v.num));
  const section = (title: string, icon: string, list: Video[], tone: string) => list.length > 0 && <>
    {src === 'all' && <div className="v2-h" style={{ marginTop: 6 }}><span className={`v2-ico ${tone}`}><Icon name={icon} size={15} /></span><h2>{title}</h2><span className="v2-pill">{list.length}</span></div>}
    <div className="v2-lgrid">{list.map(card)}</div>
  </>;
  return <>
    <Header title="Library" sub={`${snap.videos.length} videos · scores from numbers updated ${snap.state.stats.importedAt ? new Date(snap.state.stats.importedAt).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'never'} (refreshed every 20-45 min)`} right={<>
      <div className="v2-seg">
        <button className={src === 'all' ? 'on' : ''} onClick={() => setSrc('all')}>All</button>
        <button className={src === 'auto' ? 'on' : ''} onClick={() => setSrc('auto')}><Icon name="bolt" size={12} />Automation <span className="small dim">{nAuto}</span></button>
        <button className={src === 'manual' ? 'on' : ''} onClick={() => setSrc('manual')}>Manual <span className="small dim">{snap.videos.length - nAuto}</span></button>
      </div>
      {isDesktop && <button className="btn sm" onClick={() => bb.openVault('Results')}><Icon name="folder" size={14} /> Results</button>}
    </>} />
    <div className="v2-btn-row">
      <button className={`btn sm ${k == null ? 'white' : ''}`} onClick={() => setK(null)}>All Konzepte</button>
      {[...new Set(snap.videos.map((v) => v.konzept).filter((n): n is number => n != null))].sort((a, b) => a - b).map((n) => <button key={n} className={`btn sm ${k === n ? 'white' : ''}`} onClick={() => setK(n)}><span className="dot" style={{ background: kColor(n) }} />K{n}</button>)}
    </div>
    {!vids.length && <div className="glass card v2-card"><div className="v2-empty" style={{ minHeight: 220 }}><Icon name="film" size={28} />No videos here yet</div></div>}
    {src === 'all' ? <>{section('Automation', 'bolt', autoV, 'violet')}{section('Manual', 'film', manV, 'info')}</> : <div className="v2-lgrid">{vids.map(card)}</div>}
  </>;
}
