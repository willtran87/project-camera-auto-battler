/**
 * The score. A small band made of oscillators, with shutters and film advances for percussion,
 * plays the tune of wherever the table stands (scores.ts); what changes is who is playing. The shop
 * gets chords, bass and a melody, battles add drums and a pulse, and a low health total takes the
 * melody away and leaves something ticking.
 */
import { click, sound, tone } from './audio';
import type { SetId } from './data/choices';
import { ENDINGS, SCORES, lengthOf, phrase } from './scores';
import type { Ending, Score } from './scores';

export type Scene = 'title' | 'shop' | 'battle' | 'over';
type Part = 'keys' | 'bass' | 'tune' | 'drums' | 'pulse' | 'tick';

const BAR = 16;
/** Seconds to schedule ahead. Long enough to survive a slow frame. */
const AHEAD = 0.35;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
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

let ctx: AudioContext | null = null;
let parts: Record<Part, GainNode>;
let step = 0;
let at = 0;
let scene: Scene = 'title';
let danger = false;
let place: SetId = 'studio';
let score: Score = SCORES.studio;
/** Everything goes through this, so that the music can step back for a moment. */
let duck: GainNode;
let echo: DelayNode;
let before = 0;

function levels(time = 0.9) {
  if (!ctx) return;
  const m = mix(scene, danger);
  for (const [k, g] of Object.entries(parts)) g.gain.setTargetAtTime(m[k as Part] * score.level, ctx.currentTime, time / 3);
}

function playStep(n: number, t: number) {
  const { song, keys, bass, tune, drums, pulse } = score;
  const bar = Math.floor(n / BAR) % song.length;
  const s = n % BAR;
  const chord = song[bar];
  const m = mix(scene, danger);
  if (m.keys && (keys.on.includes(s) || (s === keys.extra && bar % 2))) {
    const long = s === keys.on[0] ? keys.long : keys.short;
    for (const [i, note] of chord.slice(1).entries()) {
      tone(t + i * 0.012, hz(note), hz(note), long, keys.wave === 'sawtooth' ? 0.045 : 0.07, keys.wave, parts.keys, 0.015);
      tone(t + i * 0.012, hz(note + 12), hz(note + 12), long * 0.6, 0.018, 'sine', parts.keys, 0.01);
    }
  }
  const low = m.bass ? bass.on.find(([at]) => at === s) : undefined;
  if (low) {
    const note = chord[0] - (chord[0] > 50 ? 24 : 12) + low[1];
    tone(t, hz(note), hz(note), s === 0 ? bass.long * 1.7 : bass.long, bass.wave === 'sine' ? 0.34 : 0.22, bass.wave, parts.bass, 0.01);
  }
  if (m.tune) {
    const note = phrase(bar, score)[s];
    if (note !== null) {
      const loud = tune.wave === 'square' ? 0.028 : 0.075;
      tone(t, tune.slide && before ? hz(before) : hz(note), hz(note), tune.ring, loud, tune.wave, parts.tune, tune.slide ? 0.12 : 0.008);
      tone(t, hz(note) * tune.over[0], hz(note) * tune.over[0], tune.ring * 0.3, loud * tune.over[1], 'sine', parts.tune, 0.004);
      before = note;
    }
  }
  if (m.drums) {
    // Kick, a shutter for a snare, and film advance for a hat.
    if (drums.kick.includes(s) || (s === 11 && bar % 2 && score === SCORES.studio)) tone(t, 128, 46, 0.14, 0.5, 'sine', parts.drums, 0.003);
    if (drums.snare.includes(s)) {
      click(t, 2300, 0.035, 0.42, parts.drums);
      click(t + 0.034, 1500, 0.04, 0.32, parts.drums);
    }
    const hat = drums.hat(s);
    if (hat) click(t, drums.hatAt, 0.018, hat, parts.drums, 2.4);
  }
  if (m.pulse && s % pulse.every === 0) {
    const note = chord[1 + (Math.floor(s / pulse.every) % 3)] + (s % 8 > 5 ? 12 : 0);
    tone(t, hz(note), hz(note), 0.09, pulse.gain, pulse.wave, parts.pulse, 0.004);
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
  duck = c.createGain();
  if (hushed) duck.gain.value = 0;
  duck.connect(out);
  warm.connect(duck);
  const make = (to: AudioNode) => {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(to);
    return g;
  };
  // The melody and the chords hang in the room for a moment.
  const room = c.createGain();
  echo = c.createDelay(1);
  const again = c.createGain();
  const wet = c.createGain();
  echo.delayTime.value = 45 / score.bpm;
  again.gain.value = 0.34;
  wet.gain.value = 0.3;
  room.connect(warm);
  room.connect(echo).connect(wet).connect(warm);
  echo.connect(again).connect(echo);
  parts = { keys: make(room), bass: make(warm), tune: make(room), pulse: make(warm), drums: make(duck), tick: make(duck) };
  at = c.currentTime + 0.1;
  levels(1.6);
  setInterval(() => {
    if (c.state !== 'running') return;
    // After a pause, or a tab asleep in the background, pick up from now instead of catching up.
    if (at < c.currentTime - 0.1) at = c.currentTime + 0.05;
    while (at < c.currentTime + AHEAD) {
      const sixteenth = 15 / score.bpm;
      playStep(step, at + (step % 2 ? sixteenth * score.swing : 0));
      step = (step + 1) % (BAR * score.song.length);
      at += sixteenth;
    }
  }, 90);
});

let hushed = false;
/** Turn the music down to a share of itself, and bring it back after a while. */
function dip(to: number, seconds: number) {
  if (!ctx || hushed) return;
  const g = duck.gain;
  const now = ctx.currentTime;
  g.cancelScheduledValues(now);
  g.setTargetAtTime(to, now, 0.05);
  g.setTargetAtTime(1, now + seconds, 0.4);
}

export const music = {
  play(to: Scene, inDanger = false) {
    if (to === scene && inDanger === danger) return;
    scene = to;
    danger = inDanger;
    levels();
  },

  /** Play the tune that belongs to a place, from the top. */
  place(to: SetId) {
    if (to === place) return;
    place = to;
    if (!ctx) {
      score = SCORES[to];
      return;
    }
    dip(0, 0.7);
    setTimeout(() => {
      score = SCORES[place];
      step = 0;
      before = 0;
      levels(0.1);
      echo.delayTime.value = 45 / score.bpm;
      at = Math.max(at, ctx!.currentTime + 0.1);
    }, 260);
  },

  /** Step back while something else has the stage. */
  dip,

  /** Not a note for as long as a film has music of its own. After that, from the top. */
  hush(on: boolean) {
    hushed = on;
    if (!ctx) return;
    duck.gain.cancelScheduledValues(ctx.currentTime);
    duck.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, on ? 0.05 : 0.3);
    if (on) return;
    step = 0;
    before = 0;
  },

  /** A few notes to finish on, in the key of the tune. They count as an effect, so they are there without the music too. */
  end(what: Ending) {
    dip(0.06, lengthOf(what) * 0.85);
    const key = score.song[0][0];
    sound.score((t) => {
      for (const [when, up, long, who] of ENDINGS[what]) {
        const f = hz((key > 51 ? key - 12 : key) + 12 + up);
        const s = t + when;
        if (who === 'brass') {
          tone(s, f * 0.985, f, long, 0.052, 'sawtooth', undefined, 0.03);
          tone(s, f, f, long, 0.07, 'triangle', undefined, 0.02);
        } else if (who === 'bell') {
          tone(s, f, f, long, 0.055, 'sine', undefined, 0.004);
          tone(s, f * 2.76, f * 2.76, long * 0.3, 0.014, 'sine', undefined, 0.003);
        } else if (who === 'low') tone(s, f / 4, f / 4, long, 0.26, 'triangle', undefined, 0.02);
        else {
          tone(s, 120, 48, long, 0.42, 'sine', undefined, 0.004);
          click(s, 5200, long * 0.8, 0.1, undefined, 0.5);
        }
      }
    });
  },
};
