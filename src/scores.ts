/** Six tunes for the same small band, one for each place a round can be shot in. */
import type { SetId } from './data/choices';

export interface Score {
  /** Evens out how loud they are, measured from recordings. */
  level: number;
  bpm: number;
  /** How late the off-beat sixteenths come, as a share of one. */
  swing: number;
  /** Sixteen bars of chords, each as notes from the bottom up. */
  song: readonly (readonly number[])[];
  /** Chords: the steps they fall on, how long they ring, and whether every other bar adds one. */
  keys: { on: readonly number[]; long: number; short: number; extra?: number; wave: OscillatorType };
  /** Bass: steps, with how far above the root. */
  bass: { on: readonly (readonly [number, number])[]; long: number; wave: OscillatorType };
  /** The melody's voice: an overtone and how loud it is, and whether it slides from note to note. */
  tune: { wave: OscillatorType; ring: number; over: readonly [number, number]; slide?: boolean; steps: readonly number[]; fewer: number };
  drums: { kick: readonly number[]; snare: readonly number[]; hat: (s: number) => number; hatAt: number };
  pulse: { wave: OscillatorType; every: number; gain: number };
}

const [F, Dm, Gm, C, Bb, Am] = [[53, 57, 60, 64], [50, 57, 60, 65], [55, 58, 62, 65], [48, 55, 58, 64], [46, 53, 57, 62], [45, 52, 55, 60]];
const [Dm9, G13, Em7b5, A7, Fmaj] = [[50, 57, 60, 64], [55, 59, 64, 65], [52, 58, 62, 67], [45, 55, 61, 64], [53, 57, 60, 64]];
const [G, Em, Cadd, D, Bm, Am7] = [[55, 59, 62, 67], [52, 59, 62, 67], [48, 55, 62, 64], [50, 57, 62, 66], [47, 54, 57, 62], [45, 55, 60, 64]];
const [Em5, G5, D5, A5, C5, B7] = [[52, 59, 64, 67], [55, 59, 62, 67], [50, 57, 62, 66], [45, 52, 57, 61], [48, 55, 60, 64], [47, 54, 57, 63]];
const [Bb6, F6, Eb, Cm] = [[46, 53, 58, 62], [53, 57, 60, 65], [51, 55, 58, 63], [48, 55, 60, 63]];
const [E9, Clyd, A9, B4, Fsharp] = [[52, 59, 62, 66], [48, 55, 59, 66], [45, 52, 59, 60], [47, 54, 57, 64], [54, 57, 61, 64]];

export const SCORES: Record<SetId, Score> = {
  // Warm and unhurried: the studio between two shoots.
  studio: {
    level: 1, bpm: 98, swing: 0.16, song: [F, Dm, Gm, C, F, Am, Bb, C, Bb, C, Am, Dm, Gm, Bb, C, C],
    keys: { on: [0, 6], long: 2.2, short: 0.9, extra: 11, wave: 'triangle' },
    bass: { on: [[0, 0], [3, 0], [8, 0], [10, 7], [14, 12]], long: 0.34, wave: 'triangle' },
    tune: { wave: 'sine', ring: 1, over: [3, 0.16], steps: [0, 3, 6, 10, 12, 14], fewer: 0.32 },
    drums: { kick: [0, 8], snare: [4, 12], hat: (s) => (s % 2 ? 0 : s % 4 === 2 ? 0.16 : 0.08), hatAt: 7200 },
    pulse: { wave: 'sawtooth', every: 2, gain: 0.05 },
  },
  // A walking bass and brushes, for a city that never holds still.
  street: {
    level: 1.25, bpm: 112, swing: 0.34, song: [Dm9, G13, Dm9, G13, Gm, C, Fmaj, Bb, Em7b5, A7, Dm9, G13, Bb, A7, Dm9, A7],
    keys: { on: [3, 10], long: 0.34, short: 0.26, extra: 14, wave: 'triangle' },
    bass: { on: [[0, 0], [4, 7], [8, 10], [12, 12], [15, 11]], long: 0.3, wave: 'triangle' },
    tune: { wave: 'square', ring: 0.42, over: [2, 0.1], steps: [2, 3, 6, 7, 10, 11, 14], fewer: 0.42 },
    drums: { kick: [0, 10], snare: [4, 12], hat: (s) => ([0, 4, 7, 8, 12, 15].includes(s) ? 0.2 : 0), hatAt: 8600 },
    pulse: { wave: 'triangle', every: 3, gain: 0.09 },
  },
  // Chords on the off-beat and something like a steel pan.
  beach: {
    level: 1.25, bpm: 104, swing: 0.06, song: [G, Em, Cadd, D, G, Em, Am7, D, Cadd, D, Bm, Em, Am7, Cadd, D, D],
    keys: { on: [2, 6, 10, 14], long: 0.16, short: 0.16, wave: 'sawtooth' },
    bass: { on: [[0, 0], [6, 7], [8, 12], [12, 7]], long: 0.42, wave: 'triangle' },
    tune: { wave: 'triangle', ring: 0.5, over: [2, 0.42], steps: [0, 2, 3, 6, 8, 10, 11, 14], fewer: 0.38 },
    drums: { kick: [0, 7, 8], snare: [3, 6, 12], hat: (s) => (s % 4 === 2 ? 0.2 : 0.1), hatAt: 5600 },
    pulse: { wave: 'triangle', every: 2, gain: 0.09 },
  },
  // Slow, wide and a little lonely.
  moon: {
    level: 0.62, bpm: 76, swing: 0, song: [E9, E9, Clyd, Clyd, A9, A9, B4, B4, Clyd, Clyd, Fsharp, B4, A9, Clyd, B4, B4],
    keys: { on: [0], long: 3.4, short: 3.4, wave: 'triangle' },
    bass: { on: [[0, 0], [10, 7]], long: 1.4, wave: 'sine' },
    tune: { wave: 'sine', ring: 1.5, over: [2, 0.08], slide: true, steps: [0, 6, 10], fewer: 0.25 },
    drums: { kick: [0], snare: [8], hat: (s) => (s === 4 || s === 14 ? 0.14 : 0), hatAt: 6200 },
    pulse: { wave: 'sine', every: 1, gain: 0.07 },
  },
  // Three chords and the truth, played louder than the room is large.
  concert: {
    level: 0.92, bpm: 134, swing: 0, song: [Em5, Em5, C5, D5, Em5, Em5, C5, D5, G5, D5, A5, C5, G5, D5, C5, B7],
    keys: { on: [0, 3, 6, 8, 11, 14], long: 0.2, short: 0.15, wave: 'sawtooth' },
    bass: { on: [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0], [12, 0], [14, 7]], long: 0.17, wave: 'sawtooth' },
    tune: { wave: 'sawtooth', ring: 0.6, over: [2, 0.2], slide: true, steps: [0, 3, 4, 6, 8, 11, 12, 14], fewer: 0.4 },
    drums: { kick: [0, 6, 8, 10], snare: [4, 12], hat: (s) => (s % 2 ? 0 : s % 4 === 0 ? 0.2 : 0.13), hatAt: 7800 },
    pulse: { wave: 'sawtooth', every: 1, gain: 0.03 },
  },
  // Something like a marimba, in threes against the fours.
  safari: {
    level: 1.15, bpm: 116, swing: 0.1, song: [Bb6, Bb6, Eb, F6, Bb6, Cm, Eb, F6, Eb, Bb6, Cm, F6, Eb, Eb, F6, F6],
    keys: { on: [0, 3, 6, 9, 12, 14], long: 0.2, short: 0.16, wave: 'triangle' },
    bass: { on: [[0, 0], [3, 7], [8, 0], [11, 12], [14, 7]], long: 0.3, wave: 'sine' },
    tune: { wave: 'sine', ring: 0.34, over: [4, 0.34], steps: [0, 1, 3, 4, 6, 8, 9, 11, 12, 14], fewer: 0.34 },
    drums: { kick: [0, 3, 8, 11], snare: [6, 14], hat: (s) => (s % 2 ? 0.05 : s % 4 === 2 ? 0.16 : 0.1), hatAt: 4600 },
    pulse: { wave: 'triangle', every: 3, gain: 0.08 },
  },
};

/** The melody of one bar: chord tones that are new every four bars, but the same each time round. */
export function phrase(bar: number, { song, tune }: Score = SCORES.studio): (number | null)[] {
  const chord = song[bar % song.length];
  let seed = (Math.floor(bar / 4) * 7919 + (bar % 2) * 104729 + 13) % 2147483647;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const line: (number | null)[] = Array(16).fill(null);
  // The last bar of every four breathes.
  const steps = bar % 4 === 3 ? tune.steps.filter((_, i) => i % 3 === 0).slice(0, 2) : tune.steps.filter(() => rnd() > tune.fewer);
  for (const s of steps.length ? steps : tune.steps.slice(0, 1)) line[s] = chord[1 + Math.floor(rnd() * 3)] + 12 + (rnd() > 0.78 ? 12 : 0);
  return line;
}

export type Ending = 'won' | 'lost' | 'draw' | 'boss' | 'down' | 'run';
/** One note of an ending: when, how high above the key note, for how long, and who plays it. */
export type Note = readonly [at: number, up: number, long: number, who: 'brass' | 'bell' | 'low' | 'hit'];

const stab = (at: number, notes: readonly number[], long: number): Note[] => notes.map((n) => [at, n, long, 'brass']);

/** What to play when something is over, in the key of whatever was playing. */
export const ENDINGS: Record<Ending, readonly Note[]> = {
  // Four, five, one, and a flourish on top.
  won: [...stab(0, [5, 9, 12], 0.2), ...stab(0.24, [7, 11, 14], 0.2), ...stab(0.5, [12, 16, 19], 0.95), [0, 5, 0.3, 'low'], [0.24, 7, 0.3, 'low'], [0.5, 0, 1.1, 'low'],
    [0.5, 0, 0.3, 'hit'], [0.62, 24, 0.5, 'bell'], [0.74, 28, 0.5, 'bell'], [0.86, 31, 0.9, 'bell']],
  // Down the stairs, and one step too far.
  lost: [[0, 15, 0.26, 'brass'], [0.24, 12, 0.26, 'brass'], [0.48, 8, 0.26, 'brass'], ...stab(0.76, [0, 3, 6], 1.1), [0.76, 0, 1.2, 'low'], [0.76, 0, 0.3, 'hit']],
  draw: [...stab(0, [0, 7], 0.22), ...stab(0.26, [0, 7], 0.22), ...stab(0.52, [2, 7, 12], 0.8), [0.52, 7, 0.9, 'low']],
  // Two low notes that mean trouble.
  boss: [[0, 0, 0.5, 'low'], [0, 0, 0.4, 'hit'], [0.42, 1, 0.5, 'low'], [0.42, 0, 0.4, 'hit'], [0.84, 0, 0.5, 'low'], [0.84, 0, 0.4, 'hit'], ...stab(1.26, [0, 1, 6, 12], 1.2), [1.26, 0, 1.5, 'low'], [1.26, 0, 0.6, 'hit']],
  // The big one goes down.
  down: [...stab(0, [0, 7, 12], 0.16), ...stab(0.18, [0, 7, 12], 0.16), ...stab(0.36, [0, 7, 12], 0.16), ...stab(0.54, [8, 12, 15], 0.4), ...stab(0.98, [10, 14, 17], 0.4), ...stab(1.42, [12, 16, 19, 24], 1.5),
    [0, 0, 0.3, 'hit'], [0.54, 8, 0.5, 'low'], [0.98, 10, 0.5, 'low'], [1.42, 0, 1.6, 'low'], [1.42, 0, 0.6, 'hit'], ...[24, 28, 31, 36].map((n, i): Note => [1.6 + i * 0.12, n, 0.9, 'bell'])],
  run: [...stab(0, [0, 4, 7], 0.2), ...stab(0.22, [0, 4, 7], 0.12), ...stab(0.36, [0, 4, 7], 0.12), ...stab(0.5, [5, 9, 12], 0.5), ...stab(1.05, [7, 11, 14], 0.5), ...stab(1.6, [9, 12, 16], 0.5), ...stab(2.15, [10, 14, 17], 0.5),
    ...stab(2.7, [12, 16, 19, 24], 2.4), [0, 0, 0.4, 'hit'], [0.5, 5, 0.6, 'low'], [1.05, 7, 0.6, 'low'], [1.6, 9, 0.6, 'low'], [2.15, 10, 0.6, 'low'], [2.7, 0, 2.6, 'low'], [2.7, 0, 0.8, 'hit'],
    ...[24, 28, 31, 36, 40, 43].map((n, i): Note => [2.85 + i * 0.11, n, 1.3, 'bell'])],
};
/** How long an ending goes on, in seconds. */
export const lengthOf = (e: Ending) => Math.max(...ENDINGS[e].map(([at, , long]) => at + long));
