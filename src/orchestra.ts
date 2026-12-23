/**
 * The instruments. Every one of them is worked out from how it makes its sound, as short recordings a third apart, before
 * the first note is played (orchestra.worker.ts). To play one costs next to nothing after that, however many players it has.
 */

/** Whoever plays notes. `short` are strings that hardly touch the string, `power` is a whole chord on a loud guitar. */
export type Who = 'piano' | 'strings' | 'short' | 'choir' | 'horns' | 'trumpet' | 'flute' | 'harp' | 'marimba' | 'glass' | 'bass' | 'twang' | 'lead' | 'power' | 'organ' | 'timp';
/** Whatever is hit. `shutter` and `winder` are what cameras have instead of a snare and a hi-hat. */
export type Hit = 'taiko' | 'kick' | 'shutter' | 'winder' | 'brush' | 'shaker' | 'crash' | 'low' | 'high' | 'clave' | 'tick';

/** Dots a second. Nothing in here reaches higher than half of that. */
export const RATE = 32000;
/** How far apart the recordings are, in semitones. What lies in between is played a little faster or slower. */
const APART = 4;
/** The recording that is closest to a note. */
export const nearest = (midi: number) => Math.round(midi / APART) * APART;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Random = () => number;
const TAU = Math.PI * 2;
const { sin, exp, max, min, abs, tanh } = Math;
/** Always the same, so that every visit has the same instruments. */
const dice = (seed: number): Random => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const empty = (seconds: number) => new Float32Array(Math.round(seconds * RATE));
const ease = (k: number) => (k >= 1 ? 1 : k <= 0 ? 0 : k * k * (3 - 2 * k));

// ------------------------------------------------------------ how sounds are made

/** One turn of a string or a column of air: how strong each overtone is, by its number and its pitch. */
function wave(f: number, loud: (n: number, f: number) => number, rnd: Random): Float32Array {
  const size = 1024;
  const out = new Float32Array(size + 1);
  for (let n = 1; n * f < 11000; n++) {
    const a = loud(n, n * f);
    if (a < 1e-4) continue;
    const from = rnd() * TAU;
    for (let i = 0; i < size; i++) out[i] += a * sin((TAU * n * i) / size + from);
  }
  out[size] = out[0];
  return out;
}

const peak = (f: number, at: number, wide: number, high: number) => high / (1 + ((f - at) / wide) ** 2);

interface Section {
  players: number;
  long: number;
  /** How far out of tune with each other, and how deep and how fast they shake a note, in cents and times a second. */
  spread: number;
  shiver: number;
  rate: number;
  /** Seconds until a note is there. */
  attack: number;
  /** How a player begins below the note, in cents. */
  scoop?: number;
  /** How bright it is after so many seconds, from the first wave at 0 to the second at 1. */
  bright?: (t: number) => number;
  /** How loud it is after so many seconds. */
  shape?: (t: number) => number;
}

/** People who play the same note, each a little differently and in a different chair. */
function section(f: number, waves: Float32Array[], s: Section, rnd: Random): Float32Array[] {
  const [left, right] = [empty(s.long), empty(s.long)];
  const [dull, sharp] = [waves[0], waves[1] ?? waves[0]];
  for (let p = 0; p < s.players; p++) {
    const seat = s.players > 1 ? p / (s.players - 1) : 0.5;
    const [l, r] = [Math.cos((0.2 + seat * 0.6) * Math.PI / 2), sin((0.2 + seat * 0.6) * Math.PI / 2)];
    const off = (seat - 0.5) * 2 * s.spread + (rnd() - 0.5) * 3;
    const rate = s.rate * (0.9 + 0.2 * rnd());
    const [turn, sway] = [rnd() * TAU, rnd() * TAU];
    const late = Math.round(rnd() * min(0.03, s.attack * 0.3) * RATE);
    let at = rnd() * 1024;
    let [step, loud, k] = [0, 0, 0];
    for (let i = late; i < left.length; i++) {
      if (!((i - late) & 31)) {
        const t = (i - late) / RATE;
        const cents = off + s.shiver * ease((t - 0.15) / 0.7) * sin(TAU * rate * t + turn) + 2.5 * sin(TAU * 0.37 * t + sway) - (s.scoop ?? 0) * exp(-t / 0.03);
        step = (f * 2 ** (cents / 1200) * 1024) / RATE;
        loud = ease(t / s.attack) * (s.shape?.(t) ?? 1);
        k = s.bright?.(t) ?? 0;
      }
      const a = at | 0;
      const b = at - a;
      const v = loud * ((1 - k) * (dull[a] + (dull[a + 1] - dull[a]) * b) + k * (sharp[a] + (sharp[a + 1] - sharp[a]) * b));
      left[i] += v * l;
      right[i] += v * r;
      if ((at += step) >= 1024) at -= 1024;
    }
  }
  return [left, right];
}

/** Something that is struck or plucked and left to ring: tones that each die away in their own time. */
function ring(long: number, tones: readonly (readonly [f: number, loud: number, seconds: number])[], attack = 0.001): Float32Array {
  const out = empty(long);
  for (const [f, loud, seconds] of tones) {
    if (f > RATE * 0.45) continue;
    // A pointer that turns and shrinks: far cheaper than asking for a sine every time.
    const k = exp(-1 / (seconds * RATE));
    const [c, s] = [Math.cos((TAU * f) / RATE) * k, sin((TAU * f) / RATE) * k];
    let [x, y] = [loud, 0];
    // Nobody hears what comes after this.
    const last = min(out.length, Math.ceil(seconds * RATE * Math.log(max(loud, 2e-5) / 1e-5)));
    for (let i = 0; i < last; i++) {
      out[i] += y;
      [x, y] = [x * c - y * s, x * s + y * c];
    }
  }
  for (let i = 0; i < attack * RATE; i++) out[i] *= i / (attack * RATE);
  return out;
}

/** Noise with one hump in it, which dies away. */
function puff(out: Float32Array, rnd: Random, f: number, q: number, loud: number, seconds: number, at = 0, attack = 0) {
  const w = (TAU * f) / RATE;
  const a = sin(w) / (2 * q);
  const [b0, a1, a2] = [a / (1 + a), (-2 * Math.cos(w)) / (1 + a), (1 - a) / (1 + a)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = Math.round(at * RATE), n = 0; i < out.length; i++, n++) {
    const t = n / RATE;
    const x = rnd() * 2 - 1;
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    out[i] += y * loud * exp(-t / seconds) * (attack ? min(1, t / attack) : 1);
  }
  return out;
}

/** A skin that is struck: its pitch falls as it calms down. */
function skin(long: number, from: number, to: number, fall: number, seconds: number, loud = 1): Float32Array {
  const out = empty(long);
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    turn += (TAU * (to + (from - to) * exp(-t / fall))) / RATE;
    out[i] = sin(turn) * loud * exp(-t / seconds) * min(1, t / 0.0015);
  }
  return out;
}

/** What an amplifier does to a string: louder than it can go, without the harshest of it, and around zero again. */
function amplify(x: Float32Array, push: number, f: number) {
  const k = 1 - exp((-TAU * f) / RATE);
  const still = 1 - exp((-TAU * 24) / RATE);
  let [a, b, rest] = [0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    b += k * ((a += k * (tanh(x[i] * push) - a)) - b);
    rest += still * (b - rest);
    x[i] = b - rest;
  }
  return x;
}

/** A string, struck or plucked at one place along it. `stiff` strings have overtones that are a little too high. */
function string(f: number, long: number, o: { count: number; at: number; dull: number; stiff: number; seconds: number; fade: number }, twins = 1): Float32Array {
  const tones: [number, number, number][] = [];
  for (let n = 1; n <= o.count; n++) {
    const loud = (abs(sin(n * Math.PI * o.at)) + 0.06) / n ** o.dull;
    const high = n * f * Math.sqrt(1 + o.stiff * n * n);
    // Struck strings die away fast at first, and then slowly.
    const seconds = o.seconds / (1 + o.fade * (n - 1));
    // The highest are gone before anyone could tell two strings from one.
    const same = n > 10 ? 1 : twins;
    for (let i = 0; i < same; i++) {
      const off = i - (same - 1) / 2;
      tones.push([high * (1 + off * 0.0007), (loud * 0.7) / same, seconds * 0.45]);
      if (n <= 10) tones.push([high * (1 + off * 0.0009), (loud * 0.3) / same, seconds * 1.6]);
    }
  }
  return ring(long, tones);
}

// ------------------------------------------------------------ who there is

const bow = (n: number, f: number) => (0.3 + peak(f, 290, 90, 0.6) + peak(f, 520, 140, 0.8) + peak(f, 1100, 350, 0.5) + peak(f, 2600, 900, 0.4)) / n / (1 + (f / 5200) ** 4);
const voice = (n: number, f: number) => (0.05 + peak(f, 640, 130, 1) + peak(f, 1080, 120, 0.6) + peak(f, 2700, 220, 0.16) + peak(f, 3400, 300, 0.1)) / n ** 0.9;

interface Player {
  /** Seconds a note takes to die away once it is let go. Without one, it rings for as long as it likes. */
  release?: number;
  /** How loud next to the others. */
  level: number;
  /** Where it sits, from -1 to 1. */
  seat: number;
  make: (f: number, rnd: Random) => Float32Array[];
}

export const PLAYERS: Record<Who, Player> = {
  piano: {
    release: 0.5, level: 1, seat: -0.12,
    make: (f, rnd) => {
      const x = string(f, 3.4, { count: min(22, Math.floor(7000 / f)), at: 0.12, dull: 1 + 0.25 * min(1, f / 600), stiff: 0.00022, seconds: 2.6 * (220 / f) ** 0.45, fade: 0.28 }, 2);
      return [puff(x, rnd, 900, 0.7, 0.35, 0.012)];
    },
  },
  strings: {
    release: 0.5, level: 0.8, seat: 0,
    make: (f, rnd) => section(f, [wave(f, bow, rnd)], { players: 6, long: 4.6, spread: 9, shiver: 11, rate: 5.4, attack: 0.28 }, rnd),
  },
  short: {
    level: 0.9, seat: -0.3,
    make: (f, rnd) => section(f, [wave(f, bow, rnd)], { players: 4, long: 0.42, spread: 7, shiver: 0, rate: 5, attack: 0.012, shape: (t) => exp(-t / 0.085) }, rnd).map((x) => puff(x, rnd, 2600, 0.8, 0.5, 0.018)),
  },
  choir: {
    release: 0.7, level: 0.8, seat: 0,
    make: (f, rnd) => section(f, [wave(f, voice, rnd)], { players: 7, long: 4.6, spread: 13, shiver: 22, rate: 5.1, attack: 0.36 }, rnd).map((x) => puff(x, rnd, 1900, 0.6, 0.05, 9, 0, 0.4)),
  },
  horns: {
    release: 0.22, level: 1, seat: 0.22,
    make: (f, rnd) => section(f, [wave(f, (n, h) => 1 / n ** 0.8 / (1 + (h / 700) ** 2), rnd), wave(f, (n, h) => 1 / n ** 0.6 / (1 + (h / 1900) ** 2.6), dice(7))], { players: 4, long: 3.4, spread: 6, shiver: 5, rate: 4.8, attack: 0.055, scoop: 45, bright: (t) => 0.42 + 0.5 * ease(t / 0.07) * exp(-t / 0.5) }, rnd),
  },
  trumpet: {
    release: 0.14, level: 0.8, seat: 0.18,
    make: (f, rnd) => section(f, [wave(f, (n, h) => (0.12 + peak(h, 1500, 420, 1) + peak(h, 2500, 500, 0.4)) / n ** 0.6 / (1 + (h / 5000) ** 4), rnd)], { players: 1, long: 3, spread: 0, shiver: 17, rate: 5.6, attack: 0.035, scoop: 60, shape: (t) => 0.72 + 0.28 * exp(-t / 0.12) }, rnd),
  },
  flute: {
    release: 0.2, level: 0.9, seat: 0.1,
    make: (f, rnd) => section(f, [wave(f, (n) => [0, 1, 0.34, 0.13, 0.05, 0.02][n] ?? 0, rnd)], { players: 1, long: 4, spread: 0, shiver: 16, rate: 5, attack: 0.07, scoop: 20 }, rnd).map((x) => puff(puff(x, rnd, f * 2, 1.2, 0.06, 9, 0, 0.05), rnd, 3000, 0.6, 0.12, 0.05)),
  },
  harp: {
    level: 0.9, seat: 0.28,
    make: (f, rnd) => [puff(string(f, 2, { count: min(14, Math.floor(6000 / f)), at: 0.36, dull: 1.45, stiff: 0.00004, seconds: 1.15 * (260 / f) ** 0.4, fade: 0.5 }), rnd, 1700, 1, 0.12, 0.008)],
  },
  marimba: {
    level: 1, seat: 0.2,
    make: (f, rnd) => [puff(ring(1.1, [[f, 1, 0.34 * (300 / f) ** 0.5], [f * 3.93, 0.26, 0.09], [f * 9.2, 0.09, 0.03]], 0.0015), rnd, 1100, 0.8, 0.2, 0.01)],
  },
  glass: {
    level: 0.7, seat: -0.24,
    make: (f) => [-0.0012, 0.0012].map((off) => ring(3.4, [[f * (1 + off), 1, 1.5], [f * 2.002, 0.22, 0.9], [f * 3.01 * (1 - off), 0.16, 0.6], [f * 5.4, 0.05, 0.24]], 0.012)),
  },
  bass: {
    release: 0.12, level: 0.8, seat: 0,
    make: (f, rnd) => [puff(string(f, 1.7, { count: 12, at: 0.2, dull: 1.25, stiff: 0.00006, seconds: 1.1, fade: 0.55 }), rnd, 700, 0.8, 0.22, 0.014)],
  },
  twang: {
    release: 0.4, level: 0.8, seat: -0.26,
    make: (f, rnd) => [puff(string(f, 2.4, { count: min(24, Math.floor(6500 / f)), at: 0.13, dull: 0.95, stiff: 0.00005, seconds: 1.7 * (220 / f) ** 0.4, fade: 0.24 }, 2), rnd, 2600, 1, 0.25, 0.005)],
  },
  lead: {
    release: 0.16, level: 0.62, seat: 0.12,
    make: (f, rnd) => section(f, [wave(f, (n) => 1 / n, rnd)], { players: 1, long: 3, spread: 0, shiver: 24, rate: 5.7, attack: 0.012, scoop: 80 }, rnd).map((x) => amplify(x, 5, 2900)),
  },
  power: {
    release: 0.08, level: 0.62, seat: -0.2,
    make: (f, rnd) => [0, 1].map(() => {
      const x = empty(2.2);
      for (const [k, a] of [[1, 1], [1.4983, 0.8], [2.003, 0.55]]) {
        const one = section(f * k, [wave(f * k, (n) => 1 / n, rnd)], { players: 1, long: 2.2, spread: 0, shiver: 0, rate: 5, attack: 0.004, shape: (t) => 0.35 + 0.65 * exp(-t / 0.5) }, rnd)[0];
        for (let i = 0; i < x.length; i++) x[i] += one[i] * a;
      }
      return amplify(x, 3.4, 2400);
    }),
  },
  organ: {
    release: 0.12, level: 0.55, seat: 0,
    make: (f, rnd) => section(f, [wave(f, (n) => ({ 1: 1, 2: 0.7, 3: 0.5, 4: 0.35, 6: 0.16, 8: 0.2 })[n] ?? 0, rnd)], { players: 2, long: 4.6, spread: 2, shiver: 9, rate: 6.2, attack: 0.02 }, rnd),
  },
  timp: {
    level: 0.9, seat: 0.1,
    make: (f, rnd) => [puff(ring(1.8, [[f, 1, 0.6], [f * 1.5, 0.6, 0.5], [f * 1.99, 0.3, 0.36], [f * 2.44, 0.18, 0.26]], 0.002), rnd, 260, 0.8, 0.6, 0.03)],
  },
};

const mixed = (...all: Float32Array[]) => {
  const out = new Float32Array(max(...all.map((x) => x.length)));
  for (const x of all) for (let i = 0; i < x.length; i++) out[i] += x[i];
  return out;
};

export const HITS: Record<Hit, { level: number; seat: number; make: (rnd: Random) => Float32Array }> = {
  taiko: { level: 1.05, seat: -0.06, make: (rnd) => puff(mixed(skin(0.9, 132, 68, 0.03, 0.2), skin(0.4, 220, 112, 0.03, 0.1, 0.6)), rnd, 420, 0.6, 1.1, 0.03) },
  kick: { level: 0.95, seat: 0, make: (rnd) => puff(skin(0.34, 150, 52, 0.022, 0.09), rnd, 1800, 0.8, 0.3, 0.004) },
  shutter: { level: 0.75, seat: 0.05, make: (rnd) => puff(puff(skin(0.26, 260, 180, 0.02, 0.035, 0.3), rnd, 2300, 1.4, 1.6, 0.02), rnd, 1500, 1.2, 1.2, 0.03, 0.034) },
  winder: { level: 0.2, seat: 0.32, make: (rnd) => puff(empty(0.09), rnd, 7000, 2.2, 1, 0.012) },
  brush: { level: 0.3, seat: 0.16, make: (rnd) => puff(empty(0.3), rnd, 4200, 0.6, 1, 0.06, 0, 0.012) },
  shaker: { level: 0.22, seat: 0.4, make: (rnd) => puff(empty(0.16), rnd, 6400, 1, 1, 0.026, 0, 0.018) },
  crash: { level: 0.4, seat: -0.3, make: (rnd) => puff(puff(ring(2, [3170, 4210, 5390, 6830, 8120, 9760].map((f) => [f, 0.05, 0.5] as const)), rnd, 6200, 0.5, 1, 0.42), rnd, 3000, 0.7, 0.6, 0.12) },
  low: { level: 0.7, seat: -0.36, make: (rnd) => puff(skin(0.4, 215, 188, 0.02, 0.1), rnd, 900, 0.8, 0.5, 0.006) },
  high: { level: 0.55, seat: -0.24, make: (rnd) => puff(skin(0.3, 350, 318, 0.015, 0.06), rnd, 1900, 0.9, 0.7, 0.008) },
  clave: { level: 0.4, seat: 0.34, make: () => ring(0.2, [[1850, 1, 0.022], [2780, 0.4, 0.014]]) },
  tick: { level: 0.4, seat: 0, make: (rnd) => puff(empty(0.12), rnd, 2700, 9, 1, 0.02) },
};

// ------------------------------------------------------------ recording them

/** One recording: who plays, which note (0 for what is hit), and the sound for one or two speakers. */
export interface Take {
  who: Who | Hit;
  midi: number;
  sound: Float32Array[];
}

/** Every recording is as loud as every other in its loudest twentieth of a second, and begins and ends in silence. */
function level(sound: Float32Array[]): Float32Array[] {
  const slice = Math.round(RATE * 0.05);
  let most = 0;
  for (let from = 0; from < sound[0].length; from += slice / 2) {
    let sum = 0;
    for (const x of sound) for (let i = from; i < min(x.length, from + slice); i++) sum += x[i] * x[i];
    most = max(most, sum / sound.length / slice);
  }
  const k = 0.2 / Math.sqrt(most || 1);
  for (const x of sound) {
    const fade = min(x.length * 0.2, RATE * 0.3);
    for (let i = 0; i < x.length; i++) x[i] *= k * min(1, i / 24, (x.length - 1 - i) / fade);
  }
  return sound;
}

export function record(who: Who | Hit, midi: number): Take {
  const rnd = dice(midi * 131 + who.length * 7919 + who.charCodeAt(0) * 31 + 1);
  return { who, midi, sound: level(who in PLAYERS ? PLAYERS[who as Who].make(hz(midi), rnd) : [HITS[who as Hit].make(rnd)]) };
}

/** How a hall answers: noise that loses its highs, and then the rest. For a sound card that plays so many dots a second. */
export function hall(rate: number, seconds = 2.2): Float32Array<ArrayBuffer>[] {
  const rnd = dice(4211);
  return [0, 1].map(() => {
    const x = new Float32Array(Math.round(seconds * rate));
    let soft = 0;
    for (let i = 0; i < x.length; i++) {
      const left = 1 - i / x.length;
      soft += (rnd() * 2 - 1 - soft) * (0.6 * left * left + 0.06);
      // The first answer takes a moment, or everything would sound as if it stood against the wall.
      x[i] = soft * exp((-5.6 * i) / x.length) * min(1, i / (0.012 * rate));
    }
    return x;
  });
}
