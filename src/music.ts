/**
 * The music. A small orchestra (orchestra.ts) plays what is written for wherever the table stands (scores.ts): one piece
 * while there is time to think, another when it comes to a battle. A low health total takes the melody away and leaves
 * a clock and a heart. The instruments are recorded in the background the first time they are needed.
 */
import { click, sound, tone } from './audio';
import type { SetId } from './data/choices';
import { HITS, PLAYERS, RATE, hz, nearest } from './orchestra';
import type { Hit, Who } from './orchestra';
import type { Recorded, Wanted } from './orchestra.worker';
import { BARS, ENDINGS, SCORES, barOf, lengthOf } from './scores';
import type { Ending, Note, Part, Piece, Played } from './scores';

export type Scene = 'title' | 'shop' | 'battle' | 'over';
type Kind = 'calm' | 'battle';

const BAR = 16;
/** Seconds to schedule ahead. Long enough to survive a slow frame. */
const AHEAD = 0.35;

const MIX: Record<Scene, Record<Part, number>> = {
  title: { tune: 1, keys: 1, pad: 1, bass: 0.7, pulse: 0, drums: 0, tick: 0 },
  shop: { tune: 0.8, keys: 0.9, pad: 0.9, bass: 0.85, pulse: 0, drums: 0.6, tick: 0 },
  battle: { tune: 0.9, keys: 0.9, pad: 0.8, bass: 1, pulse: 1, drums: 0.9, tick: 0 },
  over: { tune: 1, keys: 1, pad: 1, bass: 0.7, pulse: 0, drums: 0, tick: 0 },
};
/** Who plays, given where we are and whether you are close to losing. */
export function mix(scene: Scene, danger: boolean): Record<Part, number> {
  const m = { ...MIX[scene] };
  if (danger && (scene === 'shop' || scene === 'battle')) Object.assign(m, { tune: 0, tick: 0.9, keys: m.keys * 0.7 });
  return m;
}
/** How much of each part goes out into the hall. The lower and the quicker, the less. */
const FAR: Record<Part, number> = { tune: 0.5, keys: 0.4, pad: 0.55, bass: 0.08, pulse: 0.2, drums: 0.22, tick: 0.12 };

// ------------------------------------------------------------ the recordings

const nameOf = (who: Wanted[0], midi: number) => `${who} ${midi}`;
const takes = new Map<string, AudioBuffer>();
let want: Wanted[] = [];
/** The one that is being recorded. */
let busy = '';
let worker: Worker | null = null;
let told: (() => void)[] = [];

/** Every recording a piece needs. */
function needs(piece: Piece): Map<string, Wanted> {
  const all = new Map<string, Wanted>();
  for (let turn = 0; turn < piece.leads.length; turn++) {
    for (let bar = 0; bar < BARS; bar++) for (const { who, midi } of barOf(piece, bar, turn)) all.set(nameOf(who, nearest(midi)), [who, nearest(midi)]);
  }
  return all;
}
/** Who plays the notes of an ending, and which. */
function played(key: number, [, up, long, who]: Note): (readonly [Who | Hit, number])[] {
  if (who === 'brass') return [['horns', key + up]];
  if (who === 'bell') return [['glass', key + up]];
  if (who === 'low') return [['timp', key + up - 24], ['strings', key + up - 24]];
  return long < 0.6 ? [['taiko', 0]] : [['taiko', 0], ['crash', 0]];
}
const lists = new Map<SetId, Record<Kind | 'ends', Map<string, Wanted>>>();
function listOf(set: SetId) {
  let l = lists.get(set);
  if (!l) {
    const { key, calm, battle } = SCORES[set];
    const ends = Object.values(ENDINGS).flat().flatMap((n) => played(key, n)).map(([who, midi]): Wanted => [who, nearest(midi)]);
    lists.set(set, (l = { calm: needs(calm), battle: needs(battle), ends: new Map(ends.map((w) => [nameOf(...w), w])) }));
  }
  return l;
}
const has = (set: SetId, kind: Kind) => takes.has(nameOf('hall', ctx!.sampleRate)) && [...listOf(set)[kind].keys()].every((k) => takes.has(k));

function record() {
  const next = want.shift();
  busy = next ? nameOf(...next) : '';
  if (next) return worker!.postMessage(next);
  for (const f of told) f();
  told = [];
}

/** Get together what a place needs, what is heard first first, and let go of what only others do. */
function gather() {
  if (typeof Worker === 'undefined') return;
  if (!worker) {
    worker = new Worker(new URL('./orchestra.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { who, midi, sound: heard } }: MessageEvent<Recorded>) => {
      const b = new AudioBuffer({ numberOfChannels: heard.length, length: heard[0].length, sampleRate: who === 'hall' ? midi : RATE });
      heard.forEach((x, i) => b.copyToChannel(x, i));
      takes.set(nameOf(who, midi), b);
      record();
    };
  }
  const { calm, battle, ends } = listOf(place);
  const all = new Map([...(kindOf(scene) === 'calm' ? [...calm, ...battle] : [...battle, ...calm]), ...ends]);
  // Nobody knows how large it has to be before there is any sound.
  if (ctx) all.set(nameOf('hall', ctx.sampleRate), ['hall', ctx.sampleRate]);
  // Whatever is still being played goes on until the next piece can start.
  const still = run && listOf(run.set)[run.kind];
  for (const k of takes.keys()) if (!all.has(k) && !still?.has(k)) takes.delete(k);
  want = [...all].filter(([k]) => !takes.has(k) && k !== busy).map(([, w]) => w).sort((a, b) => Number(b[0] === 'hall') - Number(a[0] === 'hall'));
  if (!busy) record();
}

// ------------------------------------------------------------ playing them

/** One piece being played. The next one has everything of its own, so that the two can cross over. */
interface Run {
  set: SetId;
  kind: Kind;
  piece: Piece;
  /** Straight to the listener, and by way of the hall. */
  outs: [GainNode, GainNode];
  parts: Record<Part, GainNode>;
  seats: Map<string, StereoPannerNode>;
  turn: number;
  step: number;
  /** When that step is due. */
  at: number;
  bar: Played[];
}

let ctx: AudioContext | null = null;
let scene: Scene = 'title';
let danger = false;
let place: SetId = 'studio';
/** Everything goes through this, so that the music can step back for a moment. */
let duck: GainNode;
/** The hall. Getting it ready takes long enough to be seen, so that waits until there is something to play in it. */
let far: ConvolverNode | null = null;
let run: Run | null = null;
let hushed = false;
/** Nothing starts before this: an ending is being played. */
let rest = 0;
/** Where each piece was left, in bars, so that nobody hears the same beginning every round. */
const left = new Map<Piece, number>();

const kindOf = (s: Scene): Kind => (s === 'battle' ? 'battle' : 'calm');

function strike(c: AudioContext, into: (who: Who | Hit) => AudioNode, who: Who | Hit, midi: number, t: number, long: number, gain: number): boolean {
  const from = nearest(midi);
  const take = takes.get(nameOf(who, from));
  if (!take) return false;
  const s = c.createBufferSource();
  s.buffer = take;
  s.playbackRate.value = hz(midi) / hz(from);
  const g = c.createGain();
  const player = who in PLAYERS ? PLAYERS[who as Who] : HITS[who as Hit];
  g.gain.value = gain * player.level;
  s.connect(g).connect(into(who));
  s.start(t);
  if ('release' in player && player.release) {
    g.gain.setValueAtTime(gain * player.level, t + long);
    g.gain.setTargetAtTime(0, t + long, player.release / 3);
    s.stop(t + long + player.release * 1.6);
  }
  return true;
}

function levels(r: Run, time = 0.9) {
  const m = mix(scene, danger);
  for (const [k, g] of Object.entries(r.parts)) g.gain.setTargetAtTime(m[k as Part] * r.piece.level, ctx!.currentTime, time / 3);
}

/** Let the piece that is playing go, from `t` on. */
function leave(t: number, seconds: number) {
  if (!run) return;
  const { outs, piece, turn, step } = run;
  left.set(piece, turn * BARS + Math.ceil(step / BAR / 8) * 8);
  for (const g of outs) g.gain.setTargetAtTime(0, t, seconds / 4);
  setTimeout(() => outs.forEach((g) => g.disconnect()), (t - ctx!.currentTime + seconds * 2) * 1000 + 500);
  run = null;
}

function begin(c: AudioContext, t: number, seconds: number) {
  const kind = kindOf(scene);
  const piece = SCORES[place][kind];
  if (!far) {
    far = c.createConvolver();
    far.buffer = takes.get(nameOf('hall', c.sampleRate))!;
    far.connect(duck);
  }
  const outs = [duck, far].map((to) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + seconds);
    g.connect(to);
    return g;
  }) as [GainNode, GainNode];
  const m = mix(scene, danger);
  const parts = Object.fromEntries((Object.keys(m) as Part[]).map((k) => {
    const g = c.createGain();
    const send = c.createGain();
    g.gain.value = m[k] * piece.level;
    send.gain.value = FAR[k];
    g.connect(outs[0]);
    g.connect(send).connect(outs[1]);
    return [k, g];
  })) as Record<Part, GainNode>;
  const from = left.get(piece) ?? 0;
  run = { set: place, kind, piece, outs, parts, seats: new Map(), turn: Math.floor(from / BARS), step: (from % BARS) * BAR, at: t, bar: [] };
}

/** Everybody sits somewhere, and stays there. */
function seat(c: AudioContext, r: Run, part: Part, who: Who | Hit): AudioNode {
  const k = `${part} ${who}`;
  let p = r.seats.get(k);
  if (!p) {
    p = c.createStereoPanner();
    p.pan.value = (who in PLAYERS ? PLAYERS[who as Who] : HITS[who as Hit]).seat;
    p.connect(r.parts[part]);
    r.seats.set(k, p);
  }
  return p;
}

/** Hand over everything that is due soon. */
function follow(c: AudioContext) {
  if (c.state !== 'running' || hushed) return;
  const now = c.currentTime;
  const kind = kindOf(scene);
  if (now >= rest && (!run || run.set !== place || run.kind !== kind) && has(place, kind)) {
    let t = now + 0.08;
    if (run && run.at > now) {
      // On the beat, whichever is the first that can still be made.
      const beat = 60 / run.piece.bpm;
      t = run.at + (((4 - (run.step % 4)) % 4) * beat) / 4;
      while (t - beat > now + 0.06) t -= beat;
    }
    const here = run?.set === place;
    leave(t, here ? 0.35 : 0.9);
    begin(c, t, kind === 'battle' ? 0.02 : here ? 0.5 : 1);
  }
  if (!run) return;
  const r = run;
  const sixteenth = 15 / r.piece.bpm;
  const m = mix(scene, danger);
  // After a pause, or a tab asleep in the background, pick up from now instead of catching up.
  if (r.at < now - 0.1) r.at = now + 0.05;
  while (r.at < now + AHEAD) {
    const s = r.step % BAR;
    if (!s || !r.bar.length) r.bar = barOf(r.piece, r.step / BAR | 0, r.turn);
    const t = r.at + (r.step % 2 ? sixteenth * r.piece.swing : 0);
    for (const { step, who, midi, long, gain, part } of r.bar) {
      if (step !== s || !m[part]) continue;
      // Nobody is ever quite together, or quite as loud as the last time.
      const late = midi ? Math.random() * 0.012 : 0;
      strike(c, (w) => seat(c, r, part, w), who, midi, t + late, long * sixteenth, gain * (0.92 + Math.random() * 0.16));
    }
    r.at += sixteenth;
    if (++r.step === BAR * BARS) {
      r.step = 0;
      r.turn++;
    }
  }
}

sound.onStart((c, out) => {
  ctx = c;
  duck = c.createGain();
  if (hushed) duck.gain.value = 0;
  duck.connect(out);
  gather();
  setInterval(() => follow(c), 90);
});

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
    // Another piece comes in at its own level.
    if (run && run.kind === kindOf(to)) levels(run);
  },

  /** Play what belongs to a place. */
  place(to: SetId) {
    if (to === place) return;
    place = to;
    if (worker) gather();
  },

  /** Whether everybody who is playing has their instrument. */
  get complete(): boolean {
    return !run || has(run.set, run.kind);
  },

  /** What can be heard now, and which bar of it, or null between two pieces. */
  get playing(): { set: SetId; kind: Kind; bar: number } | null {
    return run && { set: run.set, kind: run.kind, bar: run.turn * BARS + Math.floor(run.step / BAR) };
  },

  /** Record the instruments before anybody needs them. Settles once they are all there. */
  ready(): Promise<void> {
    if (!worker) gather();
    return busy ? new Promise((r) => told.push(r)) : Promise.resolve();
  },

  /** Step back while something else has the stage. */
  dip,

  /** Not a note for as long as a film has music of its own. After that, from the top. */
  hush(on: boolean) {
    hushed = on;
    if (!ctx) return;
    duck.gain.cancelScheduledValues(ctx.currentTime);
    duck.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, on ? 0.05 : 0.3);
    if (!on) return;
    leave(ctx.currentTime, 0.2);
    left.clear();
  },

  /** A few notes to finish on, in the key of the place. They count as an effect, so they are there without the music too. */
  end(what: Ending) {
    if (what === 'boss') dip(0.06, lengthOf(what) * 0.85);
    else {
      // The battle is over, and so is its music. What comes next waits for the last note.
      if (scene === 'battle') scene = 'shop';
      if (ctx) {
        leave(ctx.currentTime, 0.25);
        rest = ctx.currentTime + lengthOf(what) * 0.95;
      }
    }
    const { key } = SCORES[place];
    sound.score((t) => {
      for (const note of ENDINGS[what]) {
        const [when, up, long, who] = note;
        const s = t + when;
        const f = hz(key + up);
        const loud = { brass: 0.17, bell: 0.12, low: 0.3, hit: 0.4 }[who];
        const [first, ...others] = played(key, note).map(([w, midi]) => strike(ctx!, () => sound.effects, w, midi, s, long, loud));
        if (first && others.every(Boolean)) continue;
        // The orchestra has not arrived yet.
        if (who === 'hit') click(s, 5200, long * 0.8, 0.1, undefined, 0.5);
        else tone(s, who === 'low' ? f / 4 : f, who === 'low' ? f / 4 : f, long, who === 'low' ? 0.26 : 0.07, 'triangle', undefined, 0.02);
      }
    });
  },
};
