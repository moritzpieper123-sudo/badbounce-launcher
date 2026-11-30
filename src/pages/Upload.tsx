import React, { useState } from 'react';
import { useApp } from '../ctx';
import { buildPlan, fmtIn, fmtLate, kColor, KONZEPTE, minsUntil, ymd, vn } from '../logic';
import { doUploadPack, markUploaded, unmarkUploaded } from '../actions';
import { Header, Thumb } from './parts';
import { Icon, Tick } from '../ui';
import { Player, type Marker } from '../player';
import { bb, isDesktop } from '../bridge';
import { TikTokLogo } from '../logos';

export default function Upload() {
  const { snap, update, toast } = useApp();
  const now = new Date(snap.now);
  const plan = buildPlan(snap, now, 14).filter((s) => !s.uploaded && s.state !== 'missed' && s.video);
  const next = plan[0] ?? null, rest = plan.slice(1, 7);
  const all = Object.entries(snap.state.uploads).sort((a, b) => b[1].at.localeCompare(a[1].at));
  const recent = all.slice(0, 8);
  const [marks, setMarks] = useState<Marker[]>([]);
  const v = next?.video ?? null;
  const mins = next ? minsUntil(next.when, now) : 0, late = mins < 0;
  const desc = (v?.description ?? '').trim();
  const copy = async () => { await bb.copyText(desc); toast('Description copied'); };
  const done = async (n: number) => { await update(markUploaded(snap, n)); toast(`#${vn(n)} marked uploaded`); };
  return <>
    <Header title="Upload" right={<button className="btn" onClick={() => bb.openUrl('https://www.tiktok.com/tiktokstudio/upload')}><TikTokLogo size={15} /> TikTok Studio</button>} />

    {!next || !v ? <section className="glass card v2-card"><div className="v2-empty" style={{ minHeight: 260 }}><Icon name="film" size={30} />No ready video for the next slots</div></section> :
    <section className="glass v2-card v2-hero">
      <div className="v2-hero-vid">
        {isDesktop && v.videoFile ? <Player key={v.num} src={bb.fileUrl(v.videoFile)} active autoPlay={false} startVolume={0.5} markers={marks} onMarkers={setMarks} />
          : <Thumb v={v} w={220} h={391} />}
      </div>
      <div className="v2-hero-body">
        <div className="v2-btn-row">
          <span className={`v2-pill ${late ? 'bad' : 'warn'}`}><Icon name="clock" size={12} />{late ? fmtLate(mins) : fmtIn(mins)} · {next.date === ymd(now) ? '' : `${next.when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })} `}{next.time}</span>
          <span className="v2-pill"><i className="dot" style={{ background: kColor(v.konzept) }} />K{v.konzept ?? '?'} {KONZEPTE[v.konzept ?? 0]?.name ?? ''}</span>
          {v.durationSec != null && <span className="v2-pill">{Math.round(v.durationSec)} s</span>}
        </div>
        <h2 className="v2-hero-t">#{vn(v.num)}</h2>
        <div className="v2-desc">
          <div className="v2-h"><span className="v2-label">Description</span><span className="sp" /><button className="btn sm tint" onClick={copy} disabled={!desc}><Icon name="copy" size={13} /> Copy</button></div>
          <p>{desc || <span className="dim">No description file</span>}</p>
        </div>
        <div className="v2-btn-row" style={{ marginTop: 'auto' }}>
          <button className="btn primary" onClick={() => doUploadPack(v.num, toast)}><Icon name="upload" size={16} /> Upload pack</button>
          <button className="btn" onClick={() => done(v.num)}><Tick size={13} color="currentColor" /> Mark done</button>
          {isDesktop && <button className="btn v2-iconbtn" title="Open folder" aria-label="Open folder" onClick={() => bb.openPath(v.folder)}><Icon name="folder" size={16} /></button>}
        </div>
      </div>
    </section>}

    <div className="v2-grid">
      <section className="glass card v2-card s7">
        <div className="v2-h"><span className="v2-ico info"><Icon name="calendar" size={15} /></span><h2>Queue</h2><span className="sp" /><span className="v2-pill">{rest.length}</span></div>
        {rest.length ? <div className="v2-q">{rest.map((s) => <div key={s.when.toISOString()} className="v2-q-row">
          <Thumb v={s.video} w={32} h={57} />
          <div className="when"><b className="num">{s.time}</b><small>{s.date === ymd(now) ? 'Today' : s.when.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</small></div>
          <div className="what"><b className="num">#{vn(s.video!.num)}</b><span><i className="dot" style={{ background: kColor(s.video!.konzept) }} />K{s.video!.konzept ?? '?'} {KONZEPTE[s.video!.konzept ?? 0]?.name}</span></div>
          <button className="btn sm v2-iconbtn" style={{ width: 32, height: 32 }} title="Upload pack" aria-label="Upload pack" onClick={() => doUploadPack(s.video!.num, toast)}><Icon name="upload" size={14} /></button>
          <button className="btn sm v2-iconbtn" style={{ width: 32, height: 32 }} title="Mark uploaded" aria-label="Mark uploaded" onClick={() => done(s.video!.num)}><Tick size={12} color="currentColor" /></button>
        </div>)}</div> : <div className="v2-empty"><Icon name="film" size={22} />Queue is empty</div>}
      </section>
      <section className="glass card v2-card s5">
        <div className="v2-h"><span className="v2-ico ok"><Icon name="check" size={15} /></span><h2>Posted</h2><span className="sp" /><span className="v2-pill">{all.length}</span></div>
        {recent.length ? <div className="v2-q">{recent.map(([n, u]) => {
          const vv = snap.videos.find((x) => x.num === +n);
          return <div key={n} className="v2-q-row">
            <Thumb v={vv} w={32} h={57} />
            <div className="what"><b className="num">#{n}</b><span>{vv ? `K${vv.konzept ?? '?'} ${KONZEPTE[vv.konzept ?? 0]?.name ?? ''}` : ''}</span></div>
            <small className="dim">{new Date(u.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</small>
            <button className="btn sm" onClick={() => update(unmarkUploaded(+n))}>Undo</button>
          </div>;
        })}</div> : <div className="v2-empty"><Icon name="upload" size={22} />Nothing posted yet</div>}
      </section>
    </div>
  </>;
}
