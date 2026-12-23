/* Autopilot video generator: renders ONE new video from the standard engine of a Konzept (Engine\<ID>), in the background.
   Hidden, low priority (below normal) so games keep running. Output: Results\#N\ Badbounce #N.mp4 + Thumbnail #N.png + Description #N.txt + Notes #N.md.
   Only Konzepte whose engine can make a NEW video from a plain number are listed (K6b: boss 1-100, K9: shape 1-100).
   The other Konzepte need a Gen round with Claude (new machine, song, seed search): the Control Room says so instead of guessing.
   More recipes can be added without a new launcher: Engine\Auto\recipes.json (same shape as RECIPES below, see README in that folder). */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

let running = null; // { num, cid, msg }

/* pick(usedNumbers) -> params; steps(params, out) -> [{ args, env }] run with `py -3` from Engine\<ID>; thumb(params, out) same;
   find(dir, params) -> path of a video the steps wrote somewhere else (K9 writes into its own folder) */
const RECIPES = {
  K6b: {
    label: 'Boss fight', konzept: 6, usedKey: 'Boss',
    pick: (used) => { const free = range(100).filter((n) => !used.has(n)); const boss = pickFrom(free.length ? free : range(100)); return { boss, seed: 1 + Math.floor(Math.random() * 9000) }; },
    video: (p, out) => ({ args: ['k9_video.py', out, '1.0'], env: { BOSS: String(p.boss), SEED: String(p.seed) } }),
    thumb: (p, out) => ({ args: ['thumb_k6b.py', out, String(p.boss)], env: {} }),
    notes: (p) => `Boss ${p.boss}\nSeed ${p.seed}`,
    title: (p) => `Boss fight, boss ${p.boss}`,
  },
  K9: {
    label: 'Sheet drop', konzept: 9, usedKey: 'Shape',
    pick: (used) => { const free = range(100).filter((n) => !used.has(n)); return { shape: pickFrom(free.length ? free : range(100)) }; },
    video: (p) => ({ args: ['sd_video_shapes.py'], env: { K9_SHAPE: String(p.shape) } }),
    thumb: (p, out) => ({ args: ['thumb_sd_shapes.py', out], env: { K9_SHAPE: String(p.shape) } }),
    found: (dir, p) => { const pre = `K9 shape ${String(p.shape).padStart(3, '0')} `; const f = safeLs(dir).find((n) => n.startsWith(pre) && n.endsWith('.mp4')); return f && path.join(dir, f); },
    notes: (p) => `Shape ${p.shape}`,
    title: (p) => `Sheet drop, shape ${p.shape}`,
  },
};
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const pickFrom = (a) => a[Math.floor(Math.random() * a.length)];
const safeLs = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

/** extra recipes the user (or Claude) adds in Engine\Auto\recipes.json: { "K8": { "label", "konzept", "video": {"args":[...],"env":{}}, "thumb": {...}, "usedKey" } }
 *  placeholders in args/env values: {out} {seed} {n} */
function loadExtra(vault) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(vault, 'Engine', 'Auto', 'recipes.json'), 'utf8')); const out = {};
    for (const [id, r] of Object.entries(j)) {
      if (RECIPES[id] || !r || !r.video) continue;
      const fill = (o, pr, outp) => ({ args: (o.args || []).map((a) => String(a).replace('{out}', outp).replace('{seed}', pr.seed).replace('{n}', pr.n)), env: Object.fromEntries(Object.entries(o.env || {}).map(([k, v]) => [k, String(v).replace('{seed}', pr.seed).replace('{n}', pr.n)])) });
      out[id] = { label: r.label || id, konzept: r.konzept, usedKey: 'Seed',
        pick: (used) => { let s; do { s = 1 + Math.floor(Math.random() * 9000); } while (used.has(s)); return { seed: s, n: s }; },
        video: (p, o) => fill(r.video, p, o), thumb: (p, o) => fill(r.thumb || { args: [] }, p, o), notes: (p) => `Seed ${p.seed}`, title: (p) => `${r.label || id}, seed ${p.seed}` };
    }
    return out;
  } catch { return {}; }
}
const recipes = (vault) => ({ ...loadExtra(vault), ...RECIPES });
const ready = (vault) => Object.keys(recipes(vault));

/** numbers of boss / shape / seed already used by earlier videos of this Konzept (read from the Notes files) */
function usedNumbers(vault, cid, key) {
  const used = new Set(); const dir = path.join(vault, 'Results');
  for (const d of safeLs(dir)) {
    const f = path.join(dir, d); let notes = '';
    for (const n of safeLs(f)) if (/^Notes.*\.md$/i.test(n)) { try { notes += fs.readFileSync(path.join(f, n), 'utf8') + '\n'; } catch { /* */ } }
    if (!new RegExp(`\\b${cid}\\b`).test(notes)) continue;
    const re = new RegExp(`^\\s*${key}\\s+(\\d+)`, 'gmi'); let m; while ((m = re.exec(notes))) used.add(+m[1]);
  }
  return used;
}
/** description = the Konzept's final description (reference file of the standard) */
function finalDescription(vault, cid) {
  const root = path.join(vault, 'Konzepte');
  for (const k of safeLs(root)) {
    const vn = { K1: 'V1', K4: 'V2', K5a: 'V3', K5c: 'V4', K6a: 'V5', K10: 'V6' }[cid];
    for (const nm of [`${cid} description.txt`, vn && `${vn} description.txt`]) {
      if (!nm) continue;
      try { const t = fs.readFileSync(path.join(root, k, 'Final', nm), 'utf8').trim(); if (t) return t; } catch { /* */ }
    }
  }
  return '';
}

/** A finished video appears in Results\#N only when every file is complete: files are written into a staging folder first,
 *  copied over thumbnail / description / notes first, and the video last (as .part, then renamed), so the launcher never sees half a video. */
function publish(stage, final, num) {
  const names = safeLs(stage), pick = (pre) => names.find((f) => f.startsWith(`${pre} #${num}`));
  fs.mkdirSync(final, { recursive: true });
  for (const pre of ['Thumbnail', 'Description', 'Notes']) { const f = pick(pre); fs.copyFileSync(path.join(stage, f), path.join(final, f)); }
  const v = pick('Badbounce'), dst = path.join(final, v);
  fs.copyFileSync(path.join(stage, v), dst + '.part'); fs.renameSync(dst + '.part', dst);
  try { fs.rmSync(stage, { recursive: true, force: true }); } catch { /* */ }
}
let child = null, cancelled = false;
function killTree(p) {
  try { if (process.platform === 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); else p.kill(); } catch { /* */ }
}
/** called when the launcher quits: a running render must not outlive it */
function stop() { if (child) killTree(child); }
/** the user pressed Stop: kills the running render, the job ends as "Stopped by you" (not counted as a failure) */
function cancel() { if (!child) return false; cancelled = true; killTree(child); return true; }

function run(py, args, env, cwd, onLine) {
  return new Promise((resolve) => {
    const p = spawn(py, ['-3', ...args], { cwd, env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env }, windowsHide: true });
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* */ }
    const cut = (b) => { const ln = String(b).split(/\r?\n/).map((s) => s.trim()).filter(Boolean).pop(); if (ln) onLine(ln); };
    let tail = '';
    p.stdout.on('data', (b) => { cut(b); tail = String(b).slice(-300); }); p.stderr.on('data', (b) => { cut(b); tail = String(b).slice(-300); });
    p.on('error', (e) => resolve({ ok: false, msg: `could not start Python (${e.code || e.message})` }));
    p.on('close', (code) => resolve({ ok: code === 0, msg: code === 0 ? '' : `exit ${code}: ${tail.replace(/\s+/g, ' ').trim()}` }));
  });
}

/* ---------- Claude as the producer (Mo 2026-11-24: every video is rendered with Claude) ----------
   The launcher starts Claude Code headless (`claude -p`) in the vault, with the ranked job as the prompt. Claude follows the Konzept sheet + engine README
   and writes Results\#N like a normal Gen. Needs the `claude` command on the PC, signed in (Control Room > Autopilot checks it). */
const CONCEPT_NUM = (cid) => parseInt(String(cid).slice(1), 10);
function claudePrompt(cid, num, reason, deadline, variant) {
  const k = CONCEPT_NUM(cid);
  const vl = variant === 'job' ? 'job-application form + example sound' : variant === 'cat' ? 'snow-leopard picture, NO sound' : '';
  return [
    `You are the Badbounce video producer. Make ONE new video now: concept ${cid} (Konzept ${k}), video number #${num}. Reason: ${reason}.${deadline ? ` It must be finished before ${deadline}.` : ''}`,
    `Do the normal Gen process without asking questions (nobody is watching; decide yourself):`,
    `- Read Konzepte\\${KON_DIR[cid] || 'Konzept ' + k}\\*.md (the section "Standard rules" / "Final rules") and Engine\\${engDir(cid)}\\README.md + report.md. Use only that concept's own engine in Engine\\${engDir(cid)} (run commands from inside that folder) and its original sounds.`,
    `- Make a NEW variant: new seed, and the Konzept's variable (boss, shape, machine, flags, heads, song only if the sheet says a song is allowed without asking) that has not been used in an earlier Results folder. Never repeat an earlier video.`,
    `- Render at scale 1.0 (upload quality), 60-70 s, counts rounded to the nearest thousand, standard watermark, ALL CAPS titles, no slow motion. Check the file with ffprobe (duration) before you finish.`,
    ...(variant ? [`- OVERLAY VARIANT "${variant}" (${vl}), Mo's standard recipe in Engine\\Variants\\README.md: render the normal video first, as Results\\_building\\#${num}\\normal.mp4 (it must pass every rule above on its own). Then run from any folder: python Engine\\Variants\\apply_variant.py "Results\\_building\\#${num}\\normal.mp4" ${variant} "Results\\_building\\#${num}\\Badbounce #${num}.mp4" and delete normal.mp4 afterwards. Thumbnail and description stay the normal ones of this Konzept (the description must not mention the overlay). If Engine\\Variants is missing or the script fails, write nothing and answer FAILED.`] : []),
    `- Write exactly these files into Results\\_building\\#${num}\\ (NOT into Results\\#${num}; the launcher moves them when all four are complete) : "Badbounce #${num}.mp4", "Thumbnail #${num}.png" (the standard thumbnail of this Konzept), "Description #${num}.txt" (caption formula Opt #16 from Konzepte\\Konzepte Overview.md: searchable question, max 5 hashtags, no #badbounce, TikTok-flag safe, see the sheets), and "Notes #${num}.md" whose first line is "# <short title>" followed by the line "Konzept ${k} (${cid})" and the seed / variant numbers you used.${variant ? ` Add its own line "Variant: ${variant}" (the launcher reads it).` : ''}`,
    `- Do NOT upload or post anything and do not change other Results folders, Final folders or engines. If something is impossible, write nothing into Results and say why in one sentence.`,
    `Finish with one line: DONE #${num} or FAILED #${num}: <reason>.`,
  ].join('\n');
}
function startClaude({ vault, cid, num, reason, deadline, model, variant, onStatus, onDone }) {
  const final = path.join(vault, 'Results', `#${num}`), dir = path.join(vault, 'Results', '_building', `#${num}`);
  if (fs.existsSync(final) && safeLs(final).length) return { ok: false, error: `Results\\#${num} already exists` };
  try { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); } catch (e) { return { ok: false, error: `cannot prepare ${dir}: ${e.message}` }; }
  running = { num, cid, msg: 'Claude is starting…' };
  const emit = (state, msg) => { if (running) running.msg = msg; onStatus && onStatus({ state, num, cid, msg }); };
  emit('running', `${cid}: Claude is working`);
  // the prompt goes in through stdin (multi-line text with quotes cannot be passed safely as an argument, esp. through cmd.exe)
  const args = ['-p', '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep', '--permission-mode', 'acceptEdits', '--add-dir', vault.includes(' ') ? `"${vault}"` : vault, '--output-format', 'text', '--model', /^(sonnet|haiku|opus)$/.test(model) ? model : 'sonnet'];
  // the launcher may start without the npm folder in PATH (autostart): look in the usual install folders
  const cands = [process.env.USERPROFILE && path.join(process.env.USERPROFILE, '.local', 'bin', 'claude.exe'), process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'claude.cmd')].filter(Boolean);
  const exe = cands.find((c) => fs.existsSync(c)) || 'claude';
  const viaShell = process.platform === 'win32' && !/\.exe$/i.test(exe);
  const p = spawn(viaShell && exe.includes(' ') ? `"${exe}"` : exe, args, { cwd: vault, shell: viaShell, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  child = p; cancelled = false; p.stdin.on('error', () => {}); p.stdin.end(claudePrompt(cid, num, reason || 'planned', deadline, variant));
  try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* */ }
  let out = '', killed = false;
  const timer = setTimeout(() => { killed = true; killTree(p); }, 100 * 60e3);
  const cut = (b) => { out += String(b); const ln = out.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).pop(); if (ln) emit('running', `${cid}: ${ln}`.slice(0, 160)); };
  p.stdout.on('data', cut); p.stderr.on('data', cut);
  const finish = (ok, msg) => { clearTimeout(timer); child = null; const st = { state: ok ? 'done' : 'error', num, cid, msg }; running = null; onStatus && onStatus(st); onDone && onDone({ ...st, ok }); };
  p.on('error', (e) => finish(false, `could not start Claude (${e.code || e.message}). Is the claude command installed?`));
  p.on('close', (code) => {
    const have = ['Badbounce', 'Thumbnail', 'Description', 'Notes'].every((n) => safeLs(dir).some((f) => f.startsWith(n + ' #' + num)));
    if (cancelled) { cancelled = false; try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ } return finish(false, 'Stopped by you'); }
    let big = false; try { const v = safeLs(dir).find((f) => f.startsWith('Badbounce #')); big = !!v && fs.statSync(path.join(dir, v)).size > 200 * 1024; } catch { /* */ }
    if (!killed && have && big) {
      try { publish(dir, final, num); finish(true, `${cid} #${num} is ready for review`); } catch (e) { finish(false, `could not move the finished files into Results\\#${num}: ${e.message}`.slice(0, 300)); }
    }
    else if (!killed && have) finish(false, 'The video file is empty or too small');
    else if (/not logged in/i.test(out)) finish(false, 'Not logged in: run claude once and /login');
    else finish(false, killed ? 'Claude took longer than 100 min' : `Claude stopped (exit ${code}) without all four files: ${out.trim().split(/\r?\n/).pop() || 'no answer'}`.slice(0, 300));
  });
  return { ok: true };
}

function start({ vault, cid, num, via, reason, deadline, model, variant, onStatus, onDone }) {
  if (running) return { ok: false, error: `already rendering #${running.num}` };
  const R = recipes(vault)[cid];
  if (variant || via === 'claude' || !R) return startClaude({ vault, cid, num, reason, deadline, model, variant, onStatus, onDone });
  const engine = path.join(vault, 'Engine', engDir(cid));
  if (!fs.existsSync(engine)) return { ok: false, error: `Engine\\${cid} not found` };
  const dir = path.join(vault, 'Results', `#${num}`);
  if (fs.existsSync(dir) && safeLs(dir).length) return { ok: false, error: `Results\\#${num} already exists` };
  const params = R.pick(usedNumbers(vault, cid, R.usedKey || 'Seed'));
  running = { num, cid, msg: 'starting…' };
  const emit = (state, msg) => { if (running) running.msg = msg; onStatus && onStatus({ state, num, cid, msg }); };
  emit('running', `${cid}: starting (${R.title(params)})`);
  (async () => {
    const tmp = path.join(os.tmpdir(), `bb-gen-${num}`); fs.mkdirSync(tmp, { recursive: true });
    const outVideo = path.join(tmp, 'video.mp4'), outThumb = path.join(tmp, 'thumb.png');
    let res = null;
    try {
      const v = R.video(params, outVideo);
      emit('running', `${cid}: rendering the video (this takes a while)`);
      res = await run('py', v.args, v.env, engine, (ln) => emit('running', `${cid}: ${ln}`.slice(0, 160)));
      let made = fs.existsSync(outVideo) ? outVideo : R.found ? R.found(engine, params) : null;
      if (!res.ok || !made) throw new Error(res.msg || 'no video file came out');
      const t = R.thumb(params, outThumb);
      emit('running', `${cid}: thumbnail`);
      res = await run('py', t.args, t.env, engine, () => {});
      if (!res.ok || !fs.existsSync(outThumb)) throw new Error('thumbnail failed: ' + (res.msg || 'no file'));
      const desc = finalDescription(vault, cid);
      if (!desc) throw new Error(`no ${cid} description.txt in Konzepte\\...\\Final`);
      const stage = path.join(tmp, 'stage'); fs.mkdirSync(stage, { recursive: true });
      fs.copyFileSync(made, path.join(stage, `Badbounce #${num}.mp4`));
      fs.copyFileSync(outThumb, path.join(stage, `Thumbnail #${num}.png`));
      fs.writeFileSync(path.join(stage, `Description #${num}.txt`), desc + '\n');
      fs.writeFileSync(path.join(stage, `Notes #${num}.md`), `# ${R.title(params)}\n\nKonzept ${R.konzept} (${cid})\n${R.notes(params)}\n\nMade automatically by the launcher autopilot on ${new Date().toISOString().slice(0, 10)}. Waiting for review in the Control Room.\n`);
      publish(stage, dir, num);
      try { if (made !== outVideo) fs.unlinkSync(made); } catch { /* */ }
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* */ }
      const st = { state: 'done', num, cid, msg: `${cid} #${num} is ready for review` };
      running = null; onStatus && onStatus(st); onDone && onDone({ ...st, ok: true });
    } catch (e) {
      const st = { state: 'error', num, cid, msg: String(e.message || e) };
      running = null; onStatus && onStatus(st); onDone && onDone({ ...st, ok: false });
    }
  })();
  return { ok: true };
}

const status = () => (running ? { state: 'running', num: running.num, cid: running.cid, msg: running.msg } : { state: 'idle' });

/** Cloud delivery: the renderer hands over the four downloaded files of video N; they go through the same staging + publish as a local render. */
function saveCloud(vault, num, files) {
  const stage = path.join(vault, 'Results', '_building', `#${num}`), final = path.join(vault, 'Results', `#${num}`);
  if (fs.existsSync(final) && safeLs(final).length) throw new Error(`Results\\#${num} already exists`);
  fs.rmSync(stage, { recursive: true, force: true }); fs.mkdirSync(stage, { recursive: true });
  for (const f of files) { const n = path.basename(String(f.name)); if (!/^(Badbounce|Thumbnail|Description|Notes) #\d+\.(mp4|png|txt|md)$/.test(n)) throw new Error('unexpected file ' + n); fs.writeFileSync(path.join(stage, n), Buffer.from(f.data)); }
  publish(stage, final, num);
}
/** leftovers of crashed renders: _building folders older than 3 h that no running job uses */
function cleanBuilding(vault, keepNums = []) {
  const root = path.join(vault, 'Results', '_building'); let n = 0;
  for (const d of safeLs(root)) { const f = path.join(root, d); try { if (!keepNums.includes(+d.replace('#', '')) && Date.now() - fs.statSync(f).mtimeMs > 3 * 3600e3) { fs.rmSync(f, { recursive: true, force: true }); n++; } } catch { /* */ } }
  return n;
}
/** Engine folders for the cloud: one zip per Konzept (K1..K11) and one "common" zip (assets, fonts, Variants, Libraries), without __pycache__ and logs.
 *  Returns the signature (changes when any file changes) and, only when it differs from `known`, the zip bytes. */
/* Launcher V2: the vault folders were renamed 2026-12-22 (V1 Crusher ...), the internal concept ids stay K1..K10. */
const ENG_DIR = { K1: 'V1 Crusher', K4: 'V2 Escape', K5a: 'V3 Flag Wars', K5c: 'V4 Column Break', K6a: 'V5 Math Duel', K10: 'V6 Jackpot' };
const KON_DIR = ENG_DIR;
const engDir = (cid) => ENG_DIR[cid] || cid;
const ENGINE_COMMON = ['assets', 'fonts', 'Variants', 'Libraries', 'Engine.md'];
function engineParts(vault) { const d = path.join(vault, 'Engine'); return ['common', 'konzepte', ...Object.keys(ENG_DIR).filter((cid) => fs.existsSync(path.join(d, ENG_DIR[cid])))]; }
function engineSig(root, names) {
  let h = 0, n = 0; const walk = (f) => { let st; try { st = fs.statSync(f); } catch { return; } if (st.isDirectory()) { if (/__pycache__$/.test(f)) return; for (const c of safeLs(f)) walk(path.join(f, c)); } else if (!/\.wav$/i.test(f)) { n++; h = (h * 31 + st.size + Math.floor(st.mtimeMs / 1000)) % 2147483647; } };
  for (const x of names) walk(path.join(root, x)); return `${n}-${h}`;
}
function engineZip(vault, part, known) {
  return new Promise((resolve) => {
    const root = part === 'konzepte' ? vault : path.join(vault, 'Engine'), names = !(part === 'common' || part === 'konzepte') ? [engDir(part)] : part === 'common' ? ENGINE_COMMON.filter((x) => fs.existsSync(path.join(root, x))) : part === 'konzepte' ? ['Konzepte', path.join('Branding')].filter((x) => fs.existsSync(path.join(root, x))) : [part];
    const sig = engineSig(root, names); if (sig === known) return resolve({ ok: true, sig, data: null });
    const out = path.join(os.tmpdir(), `bb-engine-${part}.zip`); try { fs.rmSync(out, { force: true }); } catch { /* */ }
    const p = spawn('tar', ['-a', '-c', '-f', out, '--exclude=__pycache__', '--exclude=*.wav', ...(ENG_DIR[part] ? ['-s', `|^${ENG_DIR[part]}|${part}|`] : []), ...(part === 'konzepte' ? ['--exclude=*.mp4', '--exclude=References', '--exclude=Drafts'] : []), '-C', root, ...names], { windowsHide: true });
    p.on('error', (e) => resolve({ ok: false, error: 'tar missing: ' + e.message }));
    p.on('close', (c) => { if (c !== 0) return resolve({ ok: false, error: 'tar exit ' + c }); try { const b = fs.readFileSync(out); fs.rmSync(out, { force: true }); resolve({ ok: true, sig, data: b }); } catch (e) { resolve({ ok: false, error: e.message }); } });
  });
}
module.exports = { engineParts, engineZip, saveCloud, cleanBuilding, publish, start, stop, cancel, status, ready, finalDescription, usedNumbers, RECIPES };
