/* Liquid glass lens. Every .glass panel gets its own refraction filter: a displacement map built from the panel's rounded-rectangle
   shape (squircle bezel, gentle in the middle, steep at the rim, the edge pulls its picture from outside the panel) and a three-pass
   red / green / blue displacement for the colour fringe. Chromium only (the launcher is Electron). Same recipe as the saved
   web-liquid-glass skill. No glass on glass: a panel inside another panel stays plain. */
const NS = 'http://www.w3.org/2000/svg';
const KEY = 'bb-lens';
let defs: SVGDefsElement | null = null;
const cache = new Map<string, string>();
const MAX_FILTERS = 120;
const Q = 24;   // filter sizes are rounded up to 24 px so panels of nearly the same size share one filter

/* Edge styles (profile = how hard the glass bends the picture, from the rim inwards) */
export const EDGES = ['dome', 'lip', 'bevel', 'pillow', 'ripple'] as const;
export type Edge = (typeof EDGES)[number];
export const EDGE_LABEL: Record<Edge, string> = { dome: 'Dome', lip: 'Thin lip', bevel: 'Bevel', pillow: 'Pillow', ripple: 'Ripple' };
/* Quality: full = colour split on every panel, balanced = colour split only on small panels, light = one pass, no colour split */
export const QUALITY = ['full', 'balanced', 'light'] as const;
export type Quality = (typeof QUALITY)[number];
export const QUALITY_LABEL: Record<Quality, string> = { full: 'Full', balanced: 'Balanced', light: 'Light' };

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } };
export const lensOn = () => get(KEY) !== 'off';
export const edgeStyle = (): Edge => { const v = get(KEY + '-edge') as Edge; return EDGES.includes(v) ? v : 'lip'; };
export const lensQuality = (): Quality => { const v = get(KEY + '-q') as Quality; return QUALITY.includes(v) ? v : 'balanced'; };
function rebuild() { cache.clear(); seen = new WeakMap(); defs?.replaceChildren(); document.querySelectorAll<HTMLElement>('.glass').forEach((el) => { el.style.removeProperty('backdrop-filter'); el.style.removeProperty('-webkit-backdrop-filter'); }); scan(); }
export const setLens = (on: boolean) => { put(KEY, on ? 'on' : 'off'); rebuild(); };
export const setEdge = (e: Edge) => { put(KEY + '-edge', e); rebuild(); };
export const setQuality = (q: Quality) => { put(KEY + '-q', q); rebuild(); };

function supported() {
  try { return /Chrome|Chromium|Edg/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#x) blur(1px)'); } catch { return false; }
}

function slope(t: number) { const u = 1 - t, q = 1 - u * u * u * u; return (u * u * u) / Math.pow(Math.max(q, 1e-4), 0.75); }

/* Per edge style: bezel width (px, from the panel's short side) and the push profile m(t), t = 0 at the rim and 1 where the bezel ends. */
const S0 = slope(0.03);
const PROFILE: Record<Edge, { bz: (m: number) => number; k: number; m: (t: number) => number }> = {
  dome: { bz: (m) => Math.max(22, Math.min(110, m * 0.3)), k: 1.7, m: (t) => Math.pow(Math.min(1, slope(t) / S0), 0.85) },            // soft hill, steep at the rim
  lip: { bz: (m) => Math.max(12, Math.min(26, m * 0.12)), k: 2.6, m: (t) => Math.pow(1 - t, 1.5) },                                   // thin pane edge, tight strong bend
  bevel: { bz: (m) => Math.max(18, Math.min(64, m * 0.2)), k: 1.9, m: (t) => 1 - t },                                                 // cut glass, one flat ramp
  pillow: { bz: (m) => Math.max(30, Math.min(150, m * 0.5)), k: 1.25, m: (t) => Math.pow(1 - t, 2.2) * 0.9 },                          // wide magnifier, gentle everywhere
  ripple: { bz: (m) => Math.max(26, Math.min(96, m * 0.28)), k: 1.5, m: (t) => Math.pow(1 - t, 1.4) * Math.cos(t * Math.PI * 2.4) },    // water edge, bend flips twice
};

function mapUrl(w: number, h: number, rad: number, bz: number, edge: Edge) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, im = g.createImageData(w, h), d = im.data, f = PROFILE[edge].m;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    d[i] = 128; d[i + 1] = 128; d[i + 2] = 128; d[i + 3] = 255;
    const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - rad), qy = Math.abs(py) - (h / 2 - rad);
    // inside the flat middle nothing moves: skip the maths
    if (qx < -bz && qy < -bz) continue;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const dist = -(len + Math.min(Math.max(qx, qy), 0) - rad);
    if (dist < 0 || dist >= bz) continue;
    let nx = 0, ny = 0;
    if (qx > 0 && qy > 0) { nx = Math.sign(px) * ox / len; ny = Math.sign(py) * oy / len; } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    const m = f(dist / bz);
    d[i] = Math.round(128 + nx * m * 127); d[i + 1] = Math.round(128 + ny * m * 127);
  }
  g.putImageData(im, 0, 0); return c.toDataURL();
}

const maxArea = () => Number(get(KEY + '-area')) || 420000; // panels bigger than this (px^2) stay plain tinted glass: the filter cost grows with the area
const AREA_SPLIT = 150000; // balanced: panels bigger than this (px^2) skip the colour split

function filterFor(w0: number, h0: number, rad: number): string | null {
  const w = Math.ceil(w0 / Q) * Q, h = Math.ceil(h0 / Q) * Q, edge = edgeStyle(), q = lensQuality();
  const split = q === 'full' || (q === 'balanced' && w * h <= AREA_SPLIT);
  const key = `${w}x${h}x${rad}${edge}${split ? 's' : 'n'}`, hit = cache.get(key); if (hit) return hit;
  if (!defs || cache.size >= MAX_FILTERS) return null;
  const P = PROFILE[edge], bz = P.bz(Math.min(w, h)), K = bz * P.k, id = `lens${cache.size}`;
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', String(w)); f.setAttribute('height', String(h)); f.setAttribute('color-interpolation-filters', 'sRGB');
  const im = document.createElementNS(NS, 'feImage');
  im.setAttribute('href', mapUrl(w, h, rad, bz, edge)); im.setAttribute('x', '0'); im.setAttribute('y', '0'); im.setAttribute('width', String(w)); im.setAttribute('height', String(h)); im.setAttribute('preserveAspectRatio', 'none'); im.setAttribute('result', 'm');
  f.appendChild(im);
  const dmap = (scale: number, result: string) => {
    const dm = document.createElementNS(NS, 'feDisplacementMap');
    dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'm'); dm.setAttribute('scale', String(scale)); dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G'); dm.setAttribute('result', result);
    return dm;
  };
  if (!split) f.appendChild(dmap(K, 'out'));
  else {
    const cols: [string, number, string][] = [['R', K * 0.86, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['G', K, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['B', K * 1.16, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']];
    for (const [n, sc, mat] of cols) {
      const cm = document.createElementNS(NS, 'feColorMatrix');
      cm.setAttribute('in', 'd' + n); cm.setAttribute('type', 'matrix'); cm.setAttribute('values', mat); cm.setAttribute('result', 'c' + n);
      f.appendChild(dmap(sc, 'd' + n)); f.appendChild(cm);
    }
    const b1 = document.createElementNS(NS, 'feBlend'); b1.setAttribute('in', 'cR'); b1.setAttribute('in2', 'cG'); b1.setAttribute('mode', 'screen'); b1.setAttribute('result', 'rg');
    const b2 = document.createElementNS(NS, 'feBlend'); b2.setAttribute('in', 'rg'); b2.setAttribute('in2', 'cB'); b2.setAttribute('mode', 'screen');
    f.appendChild(b1); f.appendChild(b2);
  }
  defs.appendChild(f);
  const url = `url(#${id})`; cache.set(key, url); return url;
}

let seen = new WeakMap<Element, string>();
const vis = new WeakSet<Element>();   // panels currently inside the window
let io: IntersectionObserver | null = null;
let ro: ResizeObserver | null = null;
function clear(el: HTMLElement) { if (seen.has(el)) { el.style.removeProperty('backdrop-filter'); el.style.removeProperty('-webkit-backdrop-filter'); seen.delete(el); } }
function apply(el: HTMLElement, on: boolean) {
  if (!on || !vis.has(el) || el.classList.contains('no-lens') || el.parentElement?.closest('.glass')) { clear(el); return; }
  const r = el.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
  if (w < 48 || h < 40 || w > 2200 || h > 1600 || w * h > maxArea()) { clear(el); return; }
  const rad = Math.round(Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 24, w / 2, h / 2));
  const k = `${w}x${h}x${rad}`; if (seen.get(el) === k) return;
  const url = filterFor(w, h, rad); if (!url) return;
  const v = `${url} saturate(1.4)`;
  el.style.setProperty('backdrop-filter', v); el.style.setProperty('-webkit-backdrop-filter', v); seen.set(el, k);
}

const known = new Set<HTMLElement>();
let timer: number | undefined;
export function scan() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (!supported()) return;
    if (!defs) { const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; svg.setAttribute('aria-hidden', 'true'); defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs); document.body.appendChild(svg); }
    const on = lensOn();
    document.documentElement.classList.toggle('lens', on);
    const now = new Set(document.querySelectorAll<HTMLElement>('.glass'));
    for (const el of known) if (!now.has(el)) { known.delete(el); io?.unobserve(el); ro?.unobserve(el); }
    for (const el of now) { if (!known.has(el)) { known.add(el); io?.observe(el); ro?.observe(el); } apply(el, on); }
  }, 150);
}

export function startLens() {
  if (!supported()) return;
  io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) vis.add(e.target); else vis.delete(e.target); apply(e.target as HTMLElement, lensOn()); } }, { rootMargin: '80px' });
  ro = new ResizeObserver((es) => { for (const e of es) apply(e.target as HTMLElement, lensOn()); });
  scan();
  // only react when panels are added or removed, not on every text change
  new MutationObserver((ms) => { for (const m of ms) { for (const n of [...m.addedNodes, ...m.removedNodes]) if (n instanceof HTMLElement && (n.classList.contains('glass') || n.querySelector?.('.glass'))) { scan(); return; } } }).observe(document.body, { childList: true, subtree: true });
}
