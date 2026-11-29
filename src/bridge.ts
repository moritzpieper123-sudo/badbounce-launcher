import { cloudConfigured } from './cloud/client';
import { webBridge } from './cloud/webBridge';
import type { AppState, MailBody, PostStat, Snapshot, Video } from './types';
import { DEFAULT_SETTINGS } from './types';

export interface BB {
  getSnapshot(): Promise<Snapshot>;
  saveState(state: AppState): Promise<void>;
  onChange(cb: () => void): () => void;
  uploadPack(num: number): Promise<{ ok: boolean; folder?: string; error?: string }>;
  genStart?(job: { cid: string; num: number; via?: 'claude' | 'launcher'; reason?: string; deadline?: string; model?: string; variant?: 'job' | 'cat' }): Promise<{ ok: boolean; error?: string }>;
  genQueueWrite?(jobs: unknown[]): Promise<boolean>;
  renderSave?(num: number, files: { name: string; data: ArrayBuffer }[]): Promise<{ ok: boolean; error?: string }>;
  dayPlanWrite?(plan: unknown): Promise<string | null>;
  cleanBuilding?(keep: number[]): Promise<number>;
  checkVideo?(num: number, durationSec: number | null): Promise<{ ok: boolean; fails: string[]; notes: string[] }>;
  engineParts?(): Promise<string[]>;
  engineZip?(part: string, known?: string): Promise<{ ok: boolean; sig?: string; data?: ArrayBuffer | null; error?: string }>;
  genStatus?(): Promise<GenStatus>;
  genReady?(): Promise<string[]>;
  genStop?(): Promise<boolean>;
  autoPatch?(op: { type: 'enabled' | 'autoApprove'; value: boolean } | { type: 'approve'; nums: number[] } | { type: 'dismiss'; id: string }): Promise<boolean>;
  onGenStatus?(cb: (s: GenStatus) => void): () => void;
  copyText(text: string): Promise<void>;
  openUrl(url: string): Promise<void>;
  openPath(p: string): Promise<void>;
  openVault(sub?: string): Promise<void>;
  saveIdeaFile(name: string, data: ArrayBuffer): Promise<string>;
  backupNow(): Promise<string>;
  runGen(n: number): Promise<void>;
  setAutostart(on: boolean): Promise<void>;
  setVault?(p: string): Promise<void>;
  fileUrl(p: string): string;
  islandHover(on: boolean): void;
  islandSize(mode: 'pill' | 'alert' | 'open'): void;
  showMain(page?: string): void;
  onNavigate(cb: (page: string) => void): () => void;
  onIslandToast(cb: (msg: { title: string; sub: string }) => void): () => void;
  islandToast(title: string, sub: string): void;
  mailConnect?(clientId: string, secret: string): Promise<{ ok: boolean; email?: string; error?: string }>;
  mailDisconnect?(): Promise<void>;
  mailRefresh?(): Promise<void>;
  mailBody?(id: string): Promise<MailBody>;
  mailRead?(id: string): Promise<{ gmail: boolean }>;
  mailAllowModify?(): Promise<{ ok: boolean; error?: string }>;
  applyUpdate?(): Promise<boolean>;
  csvFetch?(): Promise<void>;
  mediaNow?(): Promise<MediaNow | null>;
  mediaCmd?(c: string): void;
  onMedia?(cb: (m: MediaNow | null) => void): () => void;
  statsFetch?(): Promise<void>;
  onStatsStatus?(cb: (s: CsvStatus) => void): () => void;
  onStatsPosts?(cb: (r: { posts: PostStat[]; followers?: number; at: string; audience?: import('./types').Audience; health?: { studio: 'ok' | 'login' | 'changed'; probed: number; keysFound: number; videos: number } }) => void): () => void;
  csvShow?(): void;
  csvCancel?(): void;
  onCsvStatus?(cb: (s: CsvStatus) => void): () => void;
  onCsvFiles?(cb: (files: { name: string; text: string }[]) => void): () => void;
  vaultGraph?(): Promise<VaultGraph>;
  finals?(): Promise<FinalVideo[]>;
  libraries?(): Promise<LibrariesScan>;
  librariesRebuild?(): Promise<LibStatus>;
  inbox?(): Promise<InboxScan>;
  inboxRefresh?(): Promise<InboxScan>;
  inboxAdd?(cid: string): Promise<{ ok: boolean; added?: number; error?: string }>;
  inboxSetPassages?(cid: string, file: string, passages: [number, number][]): Promise<{ ok: boolean; passages?: [number, number][]; error?: string }>;
  inboxSetOrder?(cid: string, names: string[]): Promise<{ ok: boolean; error?: string }>;
  inboxNewPack?(name: string): Promise<{ ok: boolean; dir?: string; error?: string }>;
  onInboxChanged?(cb: () => void): () => void;
  onLibrariesStatus?(cb: (s: LibStatus) => void): () => void;
  onGraphChanged?(cb: () => void): () => void;
  noteText?(id: string): Promise<string>;
  openNote?(id: string): Promise<void>;
  openGraphWindow?(): void;
  win?(a: 'min' | 'close' | 'full'): void;
  checkUpdate?(): Promise<{ current: string; ready: string | null; error: string | null }>;
  progressInfo?(): Promise<ProgressInfo>;
  progressSet?(p: Partial<{ display: number; autostart: boolean; hideBar: boolean }>): Promise<ProgressInfo>;
  progressCmd?(c: 'toggle' | 'show' | 'full' | 'reload' | 'browser' | 'signin' | 'signout'): Promise<ProgressInfo>;
  onProgressChanged?(cb: () => void): () => void;
}
export interface ProgressInfo { displays: { id: number; label: string; chosen: boolean }[]; autostart: boolean; hideBar: boolean; visible: boolean; full: boolean; signedIn: boolean }
export interface FinalVideo { id: string; folder: string; video: string; thumb: string | null; description: string; size: number; mtime: number }
export interface GenStatus { state: 'idle' | 'running' | 'done' | 'error'; num?: number; cid?: string; msg?: string }
export interface UploadStatus { state: 'idle' | 'running' | 'ok' | 'error'; key?: string; mode?: string; msg?: string }
export interface CsvStatus { state: 'idle' | 'running' | 'login' | 'needs-you' | 'done' | 'error'; msg: string }
export interface GraphNode { id: string; name: string; folder: string; tags: string[]; unresolved?: boolean; mtime?: number }
export interface VaultGraph { ok: boolean; vaultName: string; nodes: GraphNode[]; links: { s: string; t: string }[]; error?: string }

declare global { interface Window { bb?: BB } }

/* Browser fallback (for previews): demo data in localStorage. */
function demoSnapshot(): Snapshot {
  const now = new Date();
  const mk = (num: number, k: number, ready = true): Video => ({ num, folder: `/demo/Results/#${num}`, konzept: k, title: `Demo video #${num}`, hasVideo: ready, hasThumb: ready, hasDesc: ready, description: `Demo description for #${num}\n#satisfying #physics`, durationSec: 30 + num, createdMs: now.getTime() - (30 - num) * 3600000 });
  let state: AppState | null = null;
  try { const raw = localStorage.getItem('bb-demo-state'); if (raw) state = JSON.parse(raw); } catch { /* ignore */ }
  if (!state) state = { version: 1, uploads: {}, notes: {}, tasks: [], autoCols: {}, ideas: [], stats: { days: Array.from({ length: 14 }, (_, i) => { const d = new Date(now.getTime() - (13 - i) * 864e5); return { date: d.toISOString().slice(0, 10), views: Math.round(400 + i * 180 + Math.sin(i * 1.3) * 300), followers: 20 + i * 9 + Math.round(Math.sin(i) * 4) }; }), posts: [] }, milestonesSeen: [], alertsSeen: {}, settings: { ...DEFAULT_SETTINGS } };
  return { vaultPath: 'C:\\Users\\Morit\\OneDrive\\Badbounce', vaultOk: true, videos: [mk(1, 1), mk(2, 2), mk(3, 4), mk(4, 5), mk(5, 6), mk(6, 3), mk(7, 1, false)], state, render: null, mail: { connected: true, email: 'demo@gmail.com', unread: 2, updated: now.toISOString(), error: null, items: [
    { id: 'm1', threadId: 'm1', from: 'TikTok', subject: 'Your video is trending', snippet: 'Congrats! Your video reached 10K views in the last 24 hours…', date: new Date(now.getTime() - 8 * 60e3).toISOString(), unread: true },
    { id: 'm2', threadId: 'm2', from: 'Brand Partner GmbH', subject: 'Collaboration request for Badbounce', snippet: 'Hi Mo, we love your physics simulations and would like to…', date: new Date(now.getTime() - 3 * 3600e3).toISOString(), unread: true },
    { id: 'm3', threadId: 'm3', from: 'Google', subject: 'Security alert', snippet: 'A new sign-in on Windows…', date: new Date(now.getTime() - 30 * 3600e3).toISOString(), unread: false }] }, fullscreen: false, now: now.toISOString() };
}
const listeners = new Set<() => void>();
const fallback: BB = {
  async getSnapshot() { return demoSnapshot(); },
  async mailBody(id) { const it = demoSnapshot().mail?.items.find((x) => x.id === id); return { ok: true, id, from: `${it?.from} <hello@example.com>`, to: 'demo@gmail.com', subject: it?.subject ?? '', date: it?.date ?? '', files: ['stats.pdf'], html: `<table width="100%" bgcolor="#ffffff" style="background:#fff;font-family:Roboto,Arial"><tr><td align="center"><table width="520" style="border:1px solid #dadce0;border-radius:8px;padding:40px 20px"><tr><td><img src="https://www.gstatic.com/images/branding/googlelogo/2x/googlelogo_color_74x24dp.png" width="74" height="24"><h2 style="color:#202124;font-size:24px">${it?.subject}</h2><p style="color:#3c4043">${it?.snippet}</p><p style="color:#3c4043">Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer posuere erat a ante.</p><a href="https://example.com" style="background-color:#4184f3;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">Check activity</a><p style="color:#5f6368;font-size:12px">You can also see security activity at <a href="https://myaccount.google.com/notifications">myaccount.google.com/notifications</a></p><img src="https://example.com/t.gif" width="1" height="1"><script>alert(1)</script></td></tr></table></td></tr></table>` }; },
  async saveState(s) { try { localStorage.setItem('bb-demo-state', JSON.stringify(s)); } catch { /* ignore */ } listeners.forEach((l) => l()); },
  onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  async uploadPack() { return { ok: true, folder: 'Downloads\\Badbounce upload' }; },
  async copyText(t) { try { await navigator.clipboard.writeText(t); } catch { /* ignore */ } },
  async openUrl(u) { window.open(u, '_blank'); },
  async openPath() { /* no-op */ },
  async openVault() { /* no-op */ },
  async saveIdeaFile(name) { return name; },
  async backupNow() { return 'demo-backup.json'; },
  async runGen() { /* no-op */ },
  async setAutostart() { /* no-op */ },
  fileUrl() { return ''; },
  islandHover() { /* no-op */ },
  islandSize() { /* no-op */ },
  showMain() { /* no-op */ },
  onNavigate() { return () => undefined; },
  onIslandToast() { return () => undefined; },
  islandToast() { /* no-op */ },
};
/** true inside the Windows app (vault, island, folders); false on phone / iPad */
export const isDesktop = !!window.bb;
export const bb: BB = window.bb ?? (cloudConfigured ? webBridge : fallback);

export interface MediaNow { app: string; title: string; artist: string; album?: string; playing: boolean; pos: number; dur: number; at: number; cover: string | null }

/* Libraries page (vault Libraries/, built by Engine/Libraries/build_libraries.py) */
export interface LibItem { file: string | null; name: string; desc?: string; tag?: string | null; when?: string; seconds?: number; path: string | null }
export interface LibConcept { id: string; name: string; items: LibItem[] }
export interface Lib { folder: string; kind: 'images' | 'sounds'; title: string; concept: string | null; desc: string; items: LibItem[]; concepts: LibConcept[] }
export interface LibStatus { state: 'idle' | 'running' | 'done' | 'error'; msg: string; at: number }
/* Temp library (vault Inbox/): one-time-use songs + meme packs */
export interface InboxItem { name: string; file?: string; theme?: string; status: 'new' | 'used'; start?: number | null; usedOn?: string; video?: string | null; problem?: string | null; images?: string[]; sound?: string | null; passages?: [number, number][]; path: string | null }
export interface InboxCat { id: string; sub: string; kind: 'song' | 'pack'; title: string; dir: string; items: InboxItem[]; left: number; used: number; low: boolean; problems: number }
export interface InboxScan { root: string; exists: boolean; low: number; cats: InboxCat[] }
export interface LibrariesScan { root: string; built: number; libraries: Lib[]; status?: LibStatus }
