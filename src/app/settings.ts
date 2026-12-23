import type { Mode } from '../game/state';
import { parseButtons, parseKeys } from './keys';
import type { Buttons, Keys } from './keys';
import { cleanName } from './share';
import { LANGUAGES, languageOf } from '../ui/words';
import type { Language } from '../ui/words';
import { drop, get, put } from './store';

export interface Settings {
  /** What others see, at a shared table or on the daily board. Only leaves this computer when you go to either. */
  name: string;
  language: Language;
  mode: Mode;
  /** Harder tier to play Manual at. */
  push: number;
  /** Runs of about half the length. */
  quick: boolean;
  speed: 1 | 2 | 4;
  /** Volumes from 0 to 1. */
  music: number;
  effects: number;
  /** What can be heard around the table. */
  around: number;
  muted: boolean;
  shake: boolean;
  /** The picture moves along with a battle. */
  roams: boolean;
  /** Fewer and softer flashes. */
  gentle: boolean;
  /** Keys and controller buttons that were changed. */
  keys: Keys;
  pad: Buttons;
  /** Vibration, on controllers and phones that have it. */
  buzz: boolean;
  /** How much the picture may cost: judged as you play, always the best, or as light as it goes. */
  quality: 'auto' | 'best' | 'light';
  /** What has been given up so far to keep things smooth, and when. */
  eased: { level: number; at: number; done: boolean };
  /** Colours that stay apart with any kind of colour blindness. */
  safeColours: boolean;
  text: 1 | 1.15 | 1.3;
  /** Has been through the first-run guide, or skipped it. */
  coached: boolean;
  /** Begin with the opening film, which can be skipped, whenever the game is loaded. */
  film: boolean;
}

const KEY = 'autofocus.prefs';
const fresh: Settings = { name: '', language: languageOf(typeof navigator === 'undefined' ? [] : navigator.languages ?? []), mode: 'auto', push: 0, quick: false, speed: 1, music: 0.6, effects: 0.8, around: 0.5, muted: false, shake: true, roams: true, gentle: false, keys: {}, pad: {}, buzz: true, quality: 'auto', eased: { level: 0, at: 0, done: false }, safeColours: false, text: 1, coached: false, film: true };

const share = (v: unknown, or: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
const one = <T>(v: unknown, of: readonly T[], or: T) => (of.includes(v as T) ? (v as T) : or);

/** A computer that struggled last week gets another chance. */
const A_WEEK = 7 * 24 * 3600 * 1000;
function easedOf(v: unknown): Settings['eased'] {
  const e = v as Settings['eased'] | null;
  return e && typeof e.at === 'number' && Math.abs(Date.now() - e.at) < A_WEEK ? { level: one(e.level, [0, 1, 2], 0), at: e.at, done: flag(e.done, false) } : { ...fresh.eased };
}

/** Read settings back, replacing anything missing or damaged with the default. */
export function parseSettings(text: string | null): Settings {
  let p: Record<string, unknown> = {};
  try {
    p = JSON.parse(text ?? '{}') ?? {};
  } catch { /* Start from defaults. */ }
  return {
    name: typeof p.name === 'string' ? cleanName(p.name) : fresh.name,
    language: one(p.language, LANGUAGES.map(([id]) => id), fresh.language),
    mode: one(p.mode, ['auto', 'program', 'manual'], fresh.mode),
    push: one(p.push, [0, 1, 2, 3, 4, 5], fresh.push),
    quick: flag(p.quick, fresh.quick),
    speed: one(p.speed, [1, 2, 4], fresh.speed),
    music: share(p.music, fresh.music),
    effects: share(p.effects, fresh.effects),
    around: share(p.around, fresh.around),
    muted: flag(p.muted, fresh.muted),
    shake: flag(p.shake, fresh.shake),
    roams: flag(p.roams, fresh.roams),
    gentle: flag(p.gentle, fresh.gentle),
    keys: parseKeys(p.keys),
    pad: parseButtons(p.pad),
    buzz: flag(p.buzz, fresh.buzz),
    quality: one(p.quality, ['auto', 'best', 'light'], fresh.quality),
    eased: easedOf(p.eased),
    safeColours: flag(p.safeColours, fresh.safeColours),
    text: one(p.text, [1, 1.15, 1.3], fresh.text),
    coached: flag(p.coached, fresh.coached),
    film: flag(p.film, fresh.film),
  };
}

export function loadSettings(): Settings {
  const s = parseSettings(get(KEY));
  // Where the first version kept it.
  if (get('autofocus.muted') === '1') s.muted = true;
  drop('autofocus.muted');
  return s;
}

export const saveSettings = (s: Settings) => put(KEY, JSON.stringify(s));
