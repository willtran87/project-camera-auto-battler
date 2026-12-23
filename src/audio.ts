/** Every sound is synthesised, so there are no audio files to ship. */
import type { BrandId } from './data/types';

/** How loud each side is with its slider all the way up. */
const EFFECTS = 1.5;
const MUSIC = 1.25;

let ctx: AudioContext | null = null;
let effects: GainNode;
let noise: AudioBuffer;
let muted = false;
let volume = 0.8;
const last: Record<string, number> = {};
/** The music hangs off this. It is made when the first sound is. */
let musicOut: GainNode;
let musicVolume = 0.6;
const starters: ((c: AudioContext, out: GainNode) => void)[] = [];
/** What can be heard around the table has a volume of its own. */
let aroundOut: GainNode;
let aroundVolume = 0.5;

function ready(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    // Before the first click browsers don't allow sound, and complain if you try.
    if (!(navigator.userActivation?.hasBeenActive ?? true)) return null;
    ctx = new AudioContext();
    // Keeps a busy battle from distorting.
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 5;
    squash.attack.value = 0.002;
    // Whatever still gets past that is rounded off instead of cut.
    const soft = ctx.createWaveShaper();
    soft.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = i / 512 - 1;
      const a = Math.abs(x);
      return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36));
    });
    squash.connect(soft).connect(ctx.destination);
    effects = ctx.createGain();
    effects.gain.value = volume * EFFECTS;
    effects.connect(squash);
    musicOut = ctx.createGain();
    musicOut.gain.value = musicVolume * MUSIC;
    musicOut.connect(squash);
    aroundOut = ctx.createGain();
    aroundOut.gain.value = aroundVolume;
    aroundOut.connect(squash);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const s of starters) s(ctx, musicOut);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Skip a sound if the same one played a moment ago. */
function tooSoon(key: string, gap: number) {
  const now = performance.now();
  if (now - (last[key] ?? -1e9) < gap) return true;
  last[key] = now;
  return false;
}

/** Where the next sounds sit between the speakers, -1 to 1. */
let pan = 0;
function out(): AudioNode {
  if (!pan) return effects;
  const p = ctx!.createStereoPanner();
  p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
  p.connect(effects);
  return p;
}
/** A little different every time, so repeats don't sound like a machine. */
const vary = (n: number, by = 0.08) => n * (1 + (Math.random() * 2 - 1) * by);

export function click(at: number, freq: number, dur: number, gain: number, to: AudioNode = out(), q = 1.4) {
  const s = ctx!.createBufferSource();
  s.buffer = noise;
  const f = ctx!.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx!.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  s.connect(f).connect(g).connect(to);
  s.start(at, Math.random() * 0.5, dur + 0.02);
}

export function tone(at: number, from: number, to: number, dur: number, gain: number, type: OscillatorType = 'sine', into: AudioNode = out(), attack = 0.02) {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(attack, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(into);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** One layer of steady noise: how high it reaches, how low, how loud, and how it swells, in times a second. */
export interface Layer {
  low: number;
  high?: number;
  gain: number;
  sway?: number;
  deep?: number;
  late?: number;
}

/** Noise that goes on until told to stop. */
export function bed(to: AudioNode, layers: Layer[]): () => void {
  const c = ctx!;
  const on: AudioScheduledSourceNode[] = [];
  for (const { low, high, gain, sway, deep = 0.5, late = 0 } of layers) {
    const s = c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const top = c.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = low;
    const g = c.createGain();
    g.gain.value = gain;
    let end: AudioNode = s.connect(top);
    if (high) {
      const bottom = c.createBiquadFilter();
      bottom.type = 'highpass';
      bottom.frequency.value = high;
      end = end.connect(bottom);
    }
    end.connect(g).connect(to);
    s.start(0, Math.random());
    on.push(s);
    if (!sway) continue;
    const o = c.createOscillator();
    const depth = c.createGain();
    o.frequency.value = sway;
    depth.gain.value = gain * deep;
    o.connect(depth).connect(g.gain);
    o.start(c.currentTime + late);
    on.push(o);
  }
  return () => on.forEach((s) => s.stop());
}

/** Mirror up, curtain, mirror down, at a given pitch and speed. */
const snap = (t: number, high: number, gap: number, v: number) => {
  click(t, vary(high), 0.03, v);
  click(t + gap, vary(high * 0.68), 0.03, v * 0.8);
};

/** What each brand's attacks sound like. */
const VOICE: Record<BrandId, (t: number) => void> = {
  cannon: (t) => { snap(t, 2300, 0.05, 0.26); tone(t, vary(130), 48, 0.12, 0.3); },
  nikkon: (t) => snap(t, 2900, 0.035, 0.32),
  sonny: (t) => { for (let i = 0; i < 3; i++) click(t + i * 0.028, vary(4200, 0.04), 0.014, 0.2); },
  fudgifilm: (t) => { snap(t, 2100, 0.05, 0.22); click(t + 0.07, 900, 0.09, 0.1); },
  leeka: (t) => click(t, vary(3300, 0.03), 0.018, 0.3),
  hassleblad: (t) => { click(t, 1300, 0.05, 0.34); click(t + 0.08, 700, 0.07, 0.26); },
  polaroyd: (t) => { snap(t, 1900, 0.05, 0.2); tone(t + 0.05, vary(210), 260, 0.16, 0.05, 'sawtooth'); },
  gobro: (t) => { tone(t, vary(620), 900, 0.06, 0.09, 'square'); click(t, 2600, 0.02, 0.16); },
  redd: (t) => tone(t, vary(1500), 320, 0.13, 0.08, 'sawtooth'),
  pentacks: (t) => { snap(t, 2000, 0.06, 0.24); tone(t, vary(330), 520, 0.09, 0.08, 'triangle'); },
  olympuss: (t) => { click(t, 3600, 0.02, 0.2); tone(t, vary(980), 1240, 0.09, 0.06); },
  kodakk: (t) => { snap(t, 1700, 0.04, 0.2); for (let i = 0; i < 4; i++) click(t + 0.06 + i * 0.02, 3000, 0.01, 0.09); },
  djeye: (t) => tone(t, vary(480), 240, 0.16, 0.07, 'triangle'),
  loggitek: (t) => { tone(t, vary(740, 0.02), 740, 0.05, 0.09); tone(t + 0.05, 988, 988, 0.06, 0.07); },
};

const chord = (notes: number[], gap: number, dur: number, gain: number, type: OscillatorType = 'triangle') => {
  const c = ready();
  if (c) notes.forEach((f, i) => tone(c.currentTime + i * gap, f, f, dur, gain, type));
};

/** Run a sound if sound is on, giving it the time to start at. */
const play = (make: (t: number) => void) => {
  const c = ready();
  if (c) make(c.currentTime);
};

export interface Soundtrack {
  c: AudioContext;
  music: GainNode;
  noises: GainNode;
  /** Fade out everything that is still to come. */
  stop(seconds?: number): void;
}

export const sound = {
  get muted() {
    return muted;
  },
  set muted(on: boolean) {
    muted = on;
    if (on) void ctx?.suspend();
    else ready();
  },
  setVolumes(effectsTo: number, musicTo: number, aroundTo: number) {
    volume = effectsTo;
    musicVolume = musicTo;
    aroundVolume = aroundTo;
    if (!ctx) return;
    effects.gain.setTargetAtTime(volume * EFFECTS, ctx.currentTime, 0.04);
    musicOut.gain.setTargetAtTime(musicVolume * MUSIC, ctx.currentTime, 0.1);
    aroundOut.gain.setTargetAtTime(aroundVolume, ctx.currentTime, 0.1);
  },
  /** Browsers only allow sound after a click or key press. Call this from one. */
  wake() {
    ready();
  },
  /** Go quiet while the page is out of sight. */
  sleep(on: boolean) {
    if (!ctx || muted) return;
    if (on) void ctx.suspend();
    else void ctx.resume();
  },
  /** Where effects go, once there is sound. */
  get effects(): AudioNode {
    return effects;
  },
  onStart(f: (c: AudioContext, out: GainNode) => void) {
    starters.push(f);
  },
  /** Anything made of tones and clicks, given the time to start at. */
  score(make: (t: number) => void) {
    if (!ctx || ctx.state === 'running') play(make);
  },
  /** The two inputs a film needs, for its music and its noises, each as loud as the player likes them. Null while there can't be any sound. */
  reel(): Soundtrack | null {
    const c = ready();
    if (!c) return null;
    const [music, noises] = [musicOut, effects].map((to) => {
      const g = c.createGain();
      g.connect(to);
      return g;
    });
    return {
      c, music, noises,
      stop(seconds = 0.35) {
        for (const g of [music, noises]) {
          g.gain.setTargetAtTime(0, c.currentTime, seconds / 4);
          setTimeout(() => g.disconnect(), seconds * 1000 + 200);
        }
      },
    };
  },
  /** Bring in the sound of a place, slowly. Returns how to fade it out again, or null if there is no sound yet. */
  surround(make: (to: AudioNode) => () => void): (() => void) | null {
    if (!ctx) return null;
    const c = ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(1, c.currentTime + 1.6);
    g.connect(aroundOut);
    const quiet = make(g);
    return () => {
      g.gain.cancelScheduledValues(c.currentTime);
      g.gain.setTargetAtTime(0, c.currentTime, 0.25);
      setTimeout(() => {
        quiet();
        g.disconnect();
      }, 1400);
    };
  },
  /** Play what follows from a place across the screen, 0 at the left edge to 1 at the right. */
  from(x: number, make: () => void) {
    pan = (x - 0.5) * 1.3;
    make();
    pan = 0;
  },

  shot(brand: BrandId | null) {
    if (tooSoon('shot', 45)) return;
    play(brand ? VOICE[brand] : (t) => snap(t, 2400, 0.04, 0.25));
  },
  shutter(big = false) {
    if (tooSoon('shutter', big ? 0 : 55)) return;
    play((t) => {
      if (!big) return snap(t, 2900, 0.04, vary(0.27, 0.2));
      click(t, 1700, 0.03, 1);
      click(t + 0.075, 950, 0.06, 0.8);
    });
  },
  thump() {
    if (tooSoon('thump', 90)) return;
    play((t) => { tone(t, vary(170), 55, 0.13, 0.5); click(t, vary(700, 0.2), 0.04, 0.2); });
  },
  /** Something breaks: a crunch and a scatter of small parts. */
  smash() {
    play((t) => {
      tone(t, vary(210), 45, 0.2, 0.5);
      click(t, 1100, 0.12, 0.6, undefined, 0.6);
      for (let i = 0; i < 6; i++) click(t + 0.1 + Math.random() * 0.4, 3000 + Math.random() * 3500, 0.02, 0.13);
    });
  },
  flash() {
    if (tooSoon('flash', 110)) return;
    play((t) => { click(t, vary(4200), 0.12, 0.35); tone(t + 0.03, 2400, vary(6200), 0.4, 0.035); });
  },
  /** A flash unit charging up, before something big. */
  charge() {
    play((t) => { tone(t, 700, 5200, 0.55, 0.05, 'sine', undefined, 0.3); tone(t, 90, 180, 0.55, 0.22, 'triangle', undefined, 0.3); click(t + 0.55, 3000, 0.25, 0.5); });
  },
  coin(step = 0) {
    play((t) => { const up = 1.06 ** step; tone(t, 1250 * up, 1300 * up, 0.07, 0.14, 'triangle'); tone(t + 0.06, 1850 * up, 1900 * up, 0.12, 0.12, 'triangle'); });
  },
  /** One coin among many. */
  clink(step: number) {
    play((t) => tone(t, 1900 * 1.045 ** step, 1950 * 1.045 ** step, 0.09, 0.1, 'triangle'));
  },
  slide() {
    play((t) => { for (let i = 0; i < 5; i++) click(t + i * 0.035, vary(1500 + i * 130), 0.03, 0.22); });
  },
  /** A slide worth stopping for. */
  shimmer() {
    chord([1568, 1976, 2349, 3136, 3951], 0.055, 0.5, 0.055, 'sine');
  },
  place() {
    play((t) => click(t, vary(420, 0.12), 0.05, 0.6));
  },
  /** Kit snapping into the hot shoe. */
  clip() {
    play((t) => { click(t, 1900, 0.025, 0.5); click(t + 0.05, 2700, 0.02, 0.4); });
  },
  focus() {
    play((t) => { for (const d of [0, 0.11]) tone(t + d, 2100, 2100, 0.06, 0.12, 'square'); });
  },
  upgrade() {
    chord([523, 659, 784, 1047], 0.07, 0.22, 0.17);
  },
  /** Three stars. */
  fanfare() {
    chord([392, 523, 659, 784, 1047, 1319], 0.1, 0.5, 0.17);
    play((t) => { for (const f of [523, 659, 784, 1047]) tone(t + 0.68, f, f, 1.3, 0.11, 'triangle'); this.shimmer(); });
  },
  /** A trait switches on. */
  trait(level: number) {
    chord([440 * 2 ** ((level - 1) / 6), 660 * 2 ** ((level - 1) / 6)], 0.06, 0.28, 0.13);
  },
  secret() {
    chord([659, 622, 659, 988, 1319], 0.11, 0.4, 0.13, 'sine');
  },
  nope() {
    play((t) => tone(t, 210, 160, 0.14, 0.16, 'square'));
  },
  /** One of a health total's ticks. */
  hurt(step: number) {
    play((t) => { tone(t, 240 * 0.965 ** step, 90, 0.12, 0.34); click(t, 1400, 0.03, 0.24); });
  },
  heartbeat() {
    play((t) => { tone(t, 72, 44, 0.16, 0.75); tone(t + 0.2, 64, 40, 0.2, 0.55); });
  },
  /** The bass drops. */
  drop() {
    play((t) => { tone(t, 150, 34, 0.7, 0.85, 'sine'); tone(t, 74, 36, 0.5, 0.25, 'sawtooth'); click(t, 1400, 0.05, 0.3); });
  },
  overtime() {
    play((t) => { for (let i = 0; i < 3; i++) tone(t + i * 0.2, 880, 880, 0.1, 0.13, 'square'); tone(t + 0.6, 110, 55, 0.6, 0.4, 'sawtooth'); });
  },
  /** Blades closing over the lens. */
  iris() {
    play((t) => { for (let i = 0; i < 7; i++) click(t + i * 0.016, 2200 + i * 260, 0.02, 0.13); });
  },
  achieve() {
    chord([784, 988, 1175, 1568], 0.08, 0.5, 0.11);
  },
};
