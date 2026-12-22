import type { Mode } from '../game/state';

export interface Settings {
  mode: Mode;
  /** Harder tier to play Manual at. */
  push: number;
  speed: 1 | 2 | 4;
  /** Volumes from 0 to 1. */
  music: number;
  effects: number;
  /** What can be heard around the table. */
  around: number;
  muted: boolean;
  shake: boolean;
  /** Colours that stay apart with any kind of colour blindness. */
  safeColours: boolean;
  text: 1 | 1.15 | 1.3;
  /** Has been through the first-run guide, or skipped it. */
  coached: boolean;
}

const KEY = 'autofocus.prefs';
const fresh: Settings = { mode: 'program', push: 0, speed: 1, music: 0.6, effects: 0.8, around: 0.5, muted: false, shake: true, safeColours: false, text: 1, coached: false };

const share = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
const one = <T>(v: unknown, of: readonly T[], or: T) => (of.includes(v as T) ? (v as T) : or);

/** Read settings back, replacing anything missing or damaged with the default. */
export function parseSettings(text: string | null): Settings {
  let p: Record<string, unknown> = {};
  try {
    p = JSON.parse(text ?? '{}') ?? {};
  } catch { /* Start from defaults. */ }
  return {
    mode: one(p.mode, ['auto', 'program', 'manual'], fresh.mode),
    push: one(p.push, [0, 1, 2, 3, 4, 5], fresh.push),
    speed: one(p.speed, [1, 2, 4], fresh.speed),
    music: share(p.music, fresh.music),
    effects: share(p.effects, fresh.effects),
    around: share(p.around, fresh.around),
    muted: flag(p.muted, fresh.muted),
    shake: flag(p.shake, fresh.shake),
    safeColours: flag(p.safeColours, fresh.safeColours),
    text: one(p.text, [1, 1.15, 1.3], fresh.text),
    coached: flag(p.coached, fresh.coached),
  };
}

export function loadSettings(): Settings {
  const s = parseSettings(localStorage.getItem(KEY));
  // Where the first version kept it.
  if (localStorage.getItem('autofocus.muted') === '1') s.muted = true;
  localStorage.removeItem('autofocus.muted');
  return s;
}

export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));
