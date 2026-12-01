/* Liquid glass lens. Every .glass panel gets its own refraction filter: a displacement map built from the panel's rounded-rectangle
   shape (squircle bezel, gentle in the middle, steep at the rim, the edge pulls its picture from outside the panel) and a three-pass
   red / green / blue displacement for the colour fringe. Chromium only (the launcher is Electron). Same recipe as the saved
   web-liquid-glass skill. No glass on glass: a panel inside another panel stays plain. */
const NS = 'http://www.w3.org/2000/svg';
const KEY = 'bb-lens';
let defs: SVGDefsElement | null = null;
const cache = new Map<string, string>();
const MAX_FILTERS = 160;
const Q = 16;   // filter sizes are rounded up to 16 px so panels of nearly the same size share one filter

export const lensOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setLens = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* */ } scan(); };

function supported() {
  try { return /Chrome|Chromium|Edg/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#x) blur(1px)'); } catch { return false; }
}

function slope(t: number) { const u = 1 - t, q = 1 - u * u * u * u; return (u * u * u) / Math.pow(Math.max(q, 1e-4), 0.75); }

function mapUrl(w: number, h: number, rad: number, bz: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, im = g.createImageData(w, h), d = im.data, s0 = slope(0.03);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - rad), qy = Math.abs(py) - (h / 2 - rad);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const dist = -(len + Math.min(Math.max(qx, qy), 0) - rad);
    let nx = 0, ny = 0;
    if (qx > 0 && qy > 0) { nx = Math.sign(px) * ox / len; ny = Math.sign(py) * oy / len; } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    let m = 0; if (dist >= 0 && dist < bz) m = Math.pow(Math.min(1, slope(dist / bz) / s0), 0.85);
    const i = (y * w + x) * 4;
    d[i] = Math.round(128 + nx * m * 127); d[i + 1] = Math.round(128 + ny * m * 127); d[i + 2] = 128; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c.toDataURL();
}

function filterFor(w0: number, h0: number, rad: number): string | null {
  const w = Math.ceil(w0 / Q) * Q, h = Math.ceil(h0 / Q) * Q;
  const key = `${w}x${h}x${rad}`, hit = cache.get(key); if (hit) return hit;
  if (!defs || cache.size >= MAX_FILTERS) return null;
  const bz = Math.max(22, Math.min(120, Math.min(w, h) * 0.34)), K = bz * 1.7, id = `lens${cache.size}`;
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', String(w)); f.setAttribute('height', String(h)); f.setAttribute('color-interpolation-filters', 'sRGB');
  const im = document.createElementNS(NS, 'feImage');
  im.setAttribute('href', mapUrl(w, h, rad, bz)); im.setAttribute('x', '0'); im.setAttribute('y', '0'); im.setAttribute('width', String(w)); im.setAttribute('height', String(h)); im.setAttribute('preserveAspectRatio', 'none'); im.setAttribute('result', 'm');
  f.appendChild(im);
  const cols: [string, number, string][] = [['R', K * 0.86, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['G', K, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['B', K * 1.16, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']];
  for (const [n, sc, mat] of cols) {
    const dm = document.createElementNS(NS, 'feDisplacementMap');
    dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'm'); dm.setAttribute('scale', String(sc)); dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G'); dm.setAttribute('result', 'd' + n);
    const cm = document.createElementNS(NS, 'feColorMatrix');
    cm.setAttribute('in', 'd' + n); cm.setAttribute('type', 'matrix'); cm.setAttribute('values', mat); cm.setAttribute('result', 'c' + n);
    f.appendChild(dm); f.appendChild(cm);
  }
  const b1 = document.createElementNS(NS, 'feBlend'); b1.setAttribute('in', 'cR'); b1.setAttribute('in2', 'cG'); b1.setAttribute('mode', 'screen'); b1.setAttribute('result', 'rg');
  const b2 = document.createElementNS(NS, 'feBlend'); b2.setAttribute('in', 'rg'); b2.setAttribute('in2', 'cB'); b2.setAttribute('mode', 'screen');
  f.appendChild(b1); f.appendChild(b2); defs.appendChild(f);
  const url = `url(#${id})`; cache.set(key, url); return url;
}

const seen = new WeakMap<Element, string>();
function apply(el: HTMLElement, on: boolean) {
  if (!on || el.classList.contains('no-lens') || el.parentElement?.closest('.glass')) { if (seen.has(el)) { el.style.backdropFilter = ''; el.style.removeProperty('-webkit-backdrop-filter'); seen.delete(el); } return; }
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
  if (w < 48 || h < 40 || w > 2200 || h > 1600) return;
  const rad = Math.round(Math.min(parseFloat(cs.borderTopLeftRadius) || 24, w / 2, h / 2));
  const k = `${w}x${h}x${rad}`; if (seen.get(el) === k) return;
  const url = filterFor(w, h, rad); if (!url) return;
  const v = `${url} saturate(1.4)`;
  el.style.setProperty('backdrop-filter', v); el.style.setProperty('-webkit-backdrop-filter', v); seen.set(el, k);
}

let timer: number | undefined;
export function scan() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (!supported()) return;
    if (!defs) { const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; svg.setAttribute('aria-hidden', 'true'); defs = document.createElementNS(NS, 'defs'); svg.appendChild(defs); document.body.appendChild(svg); }
    const on = lensOn();
    document.documentElement.classList.toggle('lens', on);
    document.querySelectorAll<HTMLElement>('.glass').forEach((el) => apply(el, on));
  }, 120);
}

export function startLens() {
  if (!supported()) return;
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', scan);
  document.addEventListener('transitionend', scan, true);
  setInterval(scan, 4000);
}
