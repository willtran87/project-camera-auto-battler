/** Every camera has a voice: a few chirps that are always the same for the same camera. */
import { click, sound, tone } from './audio';
import type { ClassId } from './data/types';
import { unitDef } from './data/units';

export type Mood = 'hello' | 'up' | 'shout' | 'down' | 'cheer' | 'bye';

const SCALE = [0, 2, 4, 7, 9, 12];
/** What each kind's voice is made of, how high it is, and how long its syllables are. */
const THROAT: Record<ClassId | 'other', { wave: OscillatorType; pitch: number; long: number; slide: number; gain: number; rasp?: number }> = {
  slr: { wave: 'triangle', pitch: 330, long: 0.1, slide: 1.12, gain: 0.13 },
  mirrorless: { wave: 'sine', pitch: 560, long: 0.07, slide: 1.05, gain: 0.12 },
  compact: { wave: 'triangle', pitch: 760, long: 0.06, slide: 1.3, gain: 0.1 },
  rangefinder: { wave: 'sine', pitch: 430, long: 0.12, slide: 0.94, gain: 0.13 },
  medium: { wave: 'triangle', pitch: 210, long: 0.15, slide: 0.9, gain: 0.17 },
  instant: { wave: 'triangle', pitch: 520, long: 0.09, slide: 1.4, gain: 0.1, rasp: 2100 },
  action: { wave: 'square', pitch: 640, long: 0.05, slide: 1.18, gain: 0.035 },
  cinema: { wave: 'sawtooth', pitch: 180, long: 0.15, slide: 1.04, gain: 0.06, rasp: 1300 },
  drone: { wave: 'sawtooth', pitch: 410, long: 0.11, slide: 1.5, gain: 0.04 },
  toy: { wave: 'square', pitch: 740, long: 0.06, slide: 1.6, gain: 0.03 },
  webcam: { wave: 'sine', pitch: 700, long: 0.08, slide: 1, gain: 0.11 },
  other: { wave: 'sawtooth', pitch: 95, long: 0.24, slide: 0.85, gain: 0.12, rasp: 700 },
};

export interface Syllable {
  at: number;
  from: number;
  to: number;
  long: number;
}

/** The little tune a camera is known by, and what a mood makes of it. */
export function chirp(id: string, mood: Mood): Syllable[] {
  const { classes, cost } = unitDef(id);
  const t = THROAT[classes[0] ?? 'other'];
  let seed = 7;
  for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const own = t.pitch * (0.9 + rnd() * 0.24) * (1.06 - cost * 0.03);
  const tune = Array.from({ length: 2 + (seed % 2) }, () => SCALE[Math.floor(rnd() * SCALE.length)]);
  const notes = { hello: tune, up: [tune[0], 12], shout: [...tune, tune[0] + 12], down: [...tune].reverse().map((n) => n - 3), cheer: [...tune, ...tune.map((n) => n + 5)], bye: [tune[0], tune[0] - 5] }[mood];
  const pace = { hello: 1, up: 0.7, shout: 0.75, down: 1.7, cheer: 0.8, bye: 1.4 }[mood];
  const slide = mood === 'down' || mood === 'bye' ? 0.72 : t.slide;
  return notes.map((n, i) => ({ at: i * t.long * 1.25 * pace, from: own * 2 ** (n / 12), to: own * 2 ** (n / 12) * slide, long: t.long * pace }));
}

let last = 0;

/** Have a camera say something. In a crowd only some of them get a word in. */
export function say(id: string, mood: Mood, gap = 160) {
  const now = performance.now();
  if (now - last < gap) return;
  last = now;
  const t = THROAT[unitDef(id).classes[0] ?? 'other'];
  const loud = mood === 'shout' ? 0.6 : 1;
  sound.score((start) => {
    for (const s of chirp(id, mood)) {
      tone(start + s.at, s.from, s.to, s.long, t.gain * loud, t.wave, undefined, 0.012);
      // A second, thinner voice on top makes it a throat rather than a whistle.
      tone(start + s.at, s.from * 2.01, s.to * 2.01, s.long * 0.8, t.gain * loud * 0.22, 'sine', undefined, 0.01);
      if (t.rasp) click(start + s.at, t.rasp, s.long * 0.6, t.gain * loud * 0.7, undefined, 3);
    }
  });
}
