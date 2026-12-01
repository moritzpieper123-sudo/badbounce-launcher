/* Background: a smooth, slowly moving colour gradient that follows the time of day in Hamm.
   Night = deep blue, sunrise = pink and orange, day = clear blue, golden hour, sunset = red and orange, dusk = purple.
   In auto mode the colours follow the real sun; a fixed theme picks night (dark), sunset (medium) or day (light). */
import React, { useEffect, useState } from 'react';
import { sunTimes, useTheme } from './theme';

// [top, bottom, blob 1, blob 2, blob 3]
type Pal = string[];
const P: Record<string, Pal> = {
  night: ['#050614', '#0A0B2A', '#3B1F9A', '#0E6FA8', '#8A2A84'],
  dawn: ['#241A5E', '#FF8FB0', '#FF6FA3', '#7C5CFF', '#FFD1A3'],
  morning: ['#4F6CFF', '#BDE9FF', '#7FD8FF', '#C9B6FF', '#FFC9E6'],
  day: ['#2E6BFF', '#9FE6FF', '#5FD0FF', '#B49CFF', '#6FF2D0'],
  golden: ['#4A5FD6', '#FFC1D6', '#FF9CC0', '#8F7BFF', '#FFD7A8'],
  sunset: ['#2A1B72', '#FF5FA8', '#FF4F8B', '#FF9A5C', '#7A4DFF'],
  dusk: ['#0F1038', '#5A2A86', '#4B2FD0', '#C2409A', '#1F5AA8'],
};
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const ease = (t: number) => t * t * (3 - 2 * t);

/** The palette for a moment in time, blended between anchors around sunrise and sunset. */
export function skyPalette(now: Date): Pal {
  const { rise, set } = sunTimes(now), m = 60e3, r = rise.getTime(), s = set.getTime();
  const keys: [number, Pal][] = [
    [r - 100 * m, P.night], [r - 15 * m, P.dawn], [r + 20 * m, P.dawn], [r + 110 * m, P.morning], [r + 220 * m, P.day],
    [s - 170 * m, P.day], [s - 70 * m, P.golden], [s - 5 * m, P.sunset], [s + 25 * m, P.sunset], [s + 70 * m, P.dusk], [s + 140 * m, P.night],
  ];
  const t = now.getTime();
  if (t <= keys[0][0] || t >= keys[keys.length - 1][0]) return P.night;
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t >= t0 && t <= t1) { const k = ease((t - t0) / (t1 - t0)); return a.map((c, j) => mix(c, b[j], k)); }
  }
  return P.night;
}

/** The palette the app display setting picks right now (auto follows the sun, dark / medium / light are fixed). */
export function themePalette(mode: string, theme: string, now: Date): Pal {
  return mode === 'auto' ? skyPalette(now) : theme === 'dark' ? P.night : theme === 'medium' ? P.sunset : P.day;
}
/** The same palette pulled towards black: for the screen saver. */
export function darkPalette(pal: Pal, k = 0.78): Pal { return pal.map((c) => mix(c, '#010206', k)); }

export function Background() {
  const { mode, theme } = useTheme();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 60e3); return () => clearInterval(i); }, []);
  const pal = mode === 'auto' ? skyPalette(now) : theme === 'dark' ? P.night : theme === 'medium' ? P.sunset : P.day;
  const vars = { '--sky-top': pal[0], '--sky-bot': pal[1], '--sky-a': pal[2], '--sky-b': pal[3], '--sky-c': pal[4] } as React.CSSProperties;
  return <div className="bg sky" aria-hidden="true" style={vars}>
    <i className="blob a" /><i className="blob b" /><i className="blob c" />
    <svg className="bg-wall" width="100%" height="100%" aria-hidden="true">
      <defs><pattern id="wl-dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="rgba(255,255,255,.55)" /></pattern></defs>
      <rect width="100%" height="100%" fill="url(#wl-dots)" />
      <g fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1.6"><circle cx="22%" cy="34%" r="170" /><circle cx="22%" cy="34%" r="120" /><circle cx="22%" cy="34%" r="70" /><circle cx="80%" cy="76%" r="210" /><circle cx="80%" cy="76%" r="150" /><circle cx="80%" cy="76%" r="90" /></g>
      <g stroke="rgba(255,255,255,.4)" strokeWidth="1.6"><path d="M0 62% L100% 18%" /><path d="M0 88% L100% 44%" /><path d="M34% 0 L72% 100%" /></g>
    </svg>
    <i className="bg-shade" />
  </div>;
}
