/**
 * The score. A small band made of oscillators, with shutters and film advances for percussion,
 * plays the same sixteen bars in every situation; what changes is who is playing. The shop gets
 * chords, bass and a melody, battles add drums and a pulse, and a low health total takes the
 * melody away and leaves something ticking.
 */
import { click, sound, tone } from './audio';

export type Scene = 'title' | 'shop' | 'battle' | 'over';
type Part = 'keys' | 'bass' | 'tune' | 'drums' | 'pulse' | 'tick';

const BEAT = 60 / 98;
/** Sixteenths, swung a little. */
const STEP = BEAT / 4;
const SWING = 0.16;
const BAR = 16;
/** Seconds to schedule ahead. Long enough to survive a slow frame. */
const AHEAD = 0.35;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Chords as notes from the bottom up, one per bar: a verse, a lift, and a way home. */
const F = [53, 57, 60, 64];
const Dm = [50, 57, 60, 65];
const Gm = [55, 58, 62, 65];
const C = [48, 55, 58, 64];
const Bb = [46, 53, 57, 62];
const Am = [45, 52, 55, 60];
export const SONG = [F, Dm, Gm, C, F, Am, Bb, C, Bb, C, Am, Dm, Gm, Bb, C, C];

const MIX: Record<Scene, Record<Part, number>> = {
  title: { keys: 1, bass: 0.7, tune: 0.8, drums: 0, pulse: 0, tick: 0 },
  shop: { keys: 0.9, bass: 0.8, tune: 0.65, drums: 0.25, pulse: 0, tick: 0 },
  battle: { keys: 0.55, bass: 1, tune: 0, drums: 1, pulse: 0.75, tick: 0 },
  over: { keys: 1, bass: 0.5, tune: 1, drums: 0, pulse: 0, tick: 0 },
};
/** Who plays, given where we are and whether you are close to losing. */
export function mix(scene: Scene, danger: boolean): Record<Part, number> {
  const m = { ...MIX[scene] };
  if (danger && (scene === 'shop' || scene === 'battle')) Object.assign(m, { tune: 0, tick: 0.9, keys: m.keys * 0.7 });
  return m;
}

/** The melody: a phrase of chord tones and neighbours that is new every eight bars but the same each time round. */
export function phrase(bar: number): (number | null)[] {
  const chord = SONG[bar % SONG.length];
  let seed = (Math.floor(bar / 4) * 7919 + (bar % 2) * 104729 + 13) % 2147483647;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const line: (number | null)[] = Array(BAR).fill(null);
  // The last bar of every four breathes.
  const steps = bar % 4 === 3 ? [0, 6] : [0, 3, 6, 10, 12, 14].filter(() => rnd() > 0.32);
  for (const s of steps) line[s] = chord[1 + Math.floor(rnd() * 3)] + 12 + (rnd() > 0.78 ? 12 : 0);
  return line;
}

let ctx: AudioContext | null = null;
let parts: Record<Part, GainNode>;
let step = 0;
let at = 0;
let scene: Scene = 'title';
let danger = false;

function levels(time = 0.9) {
  if (!ctx) return;
  const m = mix(scene, danger);
  for (const [k, g] of Object.entries(parts)) g.gain.setTargetAtTime(m[k as Part], ctx.currentTime, time / 3);
}

function playStep(n: number, t: number) {
  const bar = Math.floor(n / BAR) % SONG.length;
  const s = n % BAR;
  const chord = SONG[bar];
  const m = mix(scene, danger);
  if (m.keys && (s === 0 || s === 6 || (s === 11 && bar % 2))) {
    for (const [i, note] of chord.slice(1).entries()) {
      tone(t + i * 0.012, hz(note), hz(note), s ? 0.9 : 2.2, 0.07, 'triangle', parts.keys, 0.015);
      tone(t + i * 0.012, hz(note + 12), hz(note + 12), 0.7, 0.018, 'sine', parts.keys, 0.01);
    }
  }
  if (m.bass && [0, 3, 8, 10, 14].includes(s)) {
    const note = chord[0] - (chord[0] > 50 ? 24 : 12) + (s === 10 ? 7 : s === 14 ? 12 : 0);
    tone(t, hz(note), hz(note), s === 0 ? 0.6 : 0.34, 0.22, 'triangle', parts.bass, 0.01);
  }
  if (m.tune) {
    const note = phrase(bar)[s];
    if (note !== null) {
      tone(t, hz(note), hz(note), 1, 0.075, 'sine', parts.tune, 0.008);
      tone(t, hz(note) * 3, hz(note) * 3, 0.12, 0.012, 'sine', parts.tune, 0.004);
    }
  }
  if (m.drums) {
    // Kick, a shutter for a snare, and film advance for a hat.
    if (s === 0 || s === 8 || (s === 11 && bar % 2)) tone(t, 128, 46, 0.14, 0.5, 'sine', parts.drums, 0.003);
    if (s === 4 || s === 12) {
      click(t, 2300, 0.035, 0.42, parts.drums);
      click(t + 0.034, 1500, 0.04, 0.32, parts.drums);
    }
    if (s % 2 === 0) click(t, 7200, 0.018, s % 4 === 2 ? 0.16 : 0.08, parts.drums, 2.4);
  }
  if (m.pulse) {
    const note = chord[1 + ((s >> 1) % 3)] + (s % 8 > 5 ? 12 : 0);
    if (s % 2 === 0) tone(t, hz(note), hz(note), 0.09, 0.05, 'sawtooth', parts.pulse, 0.004);
  }
  if (m.tick && s % 4 === 0) {
    click(t, s % 8 ? 2600 : 3300, 0.02, 0.5, parts.tick, 9);
    if (s === 0) tone(t, hz(38), hz(37), 1.6, 0.16, 'sawtooth', parts.tick, 0.4);
  }
}

sound.onStart((c, out) => {
  ctx = c;
  // Soft edges on everything but the percussion.
  const warm = c.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 1900;
  warm.connect(out);
  const make = (to: AudioNode) => {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(to);
    return g;
  };
  // The melody and the chords hang in the room for a moment.
  const room = c.createGain();
  const echo = c.createDelay(1);
  const again = c.createGain();
  const wet = c.createGain();
  echo.delayTime.value = BEAT * 0.75;
  again.gain.value = 0.34;
  wet.gain.value = 0.3;
  room.connect(warm);
  room.connect(echo).connect(wet).connect(warm);
  echo.connect(again).connect(echo);
  parts = { keys: make(room), bass: make(warm), tune: make(room), pulse: make(warm), drums: make(out), tick: make(out) };
  at = c.currentTime + 0.1;
  levels(1.6);
  setInterval(() => {
    if (c.state !== 'running') return;
    // After a pause, or a tab asleep in the background, pick up from now instead of catching up.
    if (at < c.currentTime - 0.1) at = c.currentTime + 0.05;
    while (at < c.currentTime + AHEAD) {
      playStep(step, at + (step % 2 ? STEP * SWING : 0));
      step = (step + 1) % (BAR * SONG.length);
      at += STEP;
    }
  }, 90);
});

export const music = {
  play(to: Scene, inDanger = false) {
    if (to === scene && inDanger === danger) return;
    scene = to;
    danger = inDanger;
    levels();
  },
};
