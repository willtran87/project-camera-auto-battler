import { click, sound, tone } from './audio';
import type { Soundtrack } from './audio';
import { BEATS, startOf } from './data/opening';

/**
 * What the opening sounds like, synthesised like everything else. It begins and ends in F major, where the tune of the
 * title is, and is in D minor in between. Every sound has a time in the film, and is handed to the sound card a moment before the picture
 * gets there, so the two stay together however slow the picture is.
 */

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** How far ahead of the picture sounds are handed over, in seconds. */
const AHEAD = 0.25;

/** The instruments, each playing into the film's own outputs. */
class Band {
  readonly hall: ConvolverNode;
  private readonly dry: GainNode;
  readonly noises: GainNode;

  constructor(private readonly track: Soundtrack) {
    const { c, music } = track;
    this.noises = track.noises;
    this.dry = music;
    // A very large room: noise that dies away over three seconds.
    const n = Math.round(c.sampleRate * 3);
    const room = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = room.getChannelData(ch);
      let soft = 0;
      // It loses its highs on the way.
      for (let i = 0; i < n; i++) d[i] = soft += (Math.random() * 2 - 1 - soft) * (0.55 * (1 - i / n) ** 2 + 0.06);
      for (let i = 0; i < n; i++) d[i] *= Math.exp((-5.2 * i) / n);
    }
    this.hall = c.createConvolver();
    this.hall.buffer = room;
    const wet = c.createGain();
    wet.gain.value = 0.55;
    this.hall.connect(wet).connect(music);
  }

  private voice(t: number, dur: number, gain: number, attack: number, release: number, cut: [number, number], hall = 0.6) {
    const { c } = this.track;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut[0], t);
    f.frequency.linearRampToValueAtTime(cut[1], t + Math.max(attack, dur * 0.7));
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, Math.max(t + attack, t + dur - release));
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g).connect(this.dry);
    if (hall) {
      const send = c.createGain();
      send.gain.value = hall;
      g.connect(send).connect(this.hall);
    }
    return f;
  }

  private saw(t: number, note: number, dur: number, cents: number, into: AudioNode, type: OscillatorType = 'sawtooth', shiver = 0) {
    const { c } = this.track;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = hz(note);
    o.detune.value = cents;
    if (shiver) {
      const v = c.createOscillator();
      const deep = c.createGain();
      v.frequency.value = 5.3;
      deep.gain.setValueAtTime(0, t);
      deep.gain.linearRampToValueAtTime(shiver, t + 0.7);
      v.connect(deep).connect(o.detune);
      v.start(t);
      v.stop(t + dur);
    }
    o.connect(into);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A section of strings: three players to a note, never quite together. */
  strings(t: number, notes: readonly number[], dur: number, gain = 0.05, attack = 0.5, cut: [number, number] = [500, 1900]) {
    const to = this.voice(t, dur, gain, attack, Math.min(0.9, dur * 0.4), cut);
    for (const n of notes) for (const cents of [-8, 1, 9]) this.saw(t, n, dur, cents + Math.random() * 3, to, 'sawtooth', 9);
  }

  /** Voices without words: the two humps in the sound that make an open "ah". */
  choir(t: number, notes: readonly number[], dur: number, gain = 0.09, attack = 0.6) {
    const { c } = this.track;
    const to = this.voice(t, dur, gain, attack, Math.min(1.2, dur * 0.4), [2600, 3200], 1.1);
    for (const [at, q, v] of [[720, 5, 1], [1180, 7, 0.55], [2750, 9, 0.16]]) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = at;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = v;
      f.connect(g).connect(to);
      for (const n of notes) for (const cents of [-11, 8]) this.saw(t, n, dur, cents, f, 'sawtooth', 16);
    }
  }

  brass(t: number, notes: readonly number[], dur: number, gain = 0.07) {
    const to = this.voice(t, dur, gain, 0.035, Math.min(0.25, dur * 0.5), [2600, 900], 0.5);
    for (const n of notes) for (const cents of [-5, 5]) this.saw(t, n, dur, cents, to);
  }

  /** Short strokes of low strings, for running. */
  stroke(t: number, note: number, gain = 0.09) {
    const to = this.voice(t, 0.15, gain, 0.008, 0.11, [2400, 700], 0.25);
    for (const cents of [-7, 6]) this.saw(t, note, 0.15, cents, to);
  }

  bass(t: number, note: number, dur: number, gain = 0.2) {
    const to = this.voice(t, dur, gain, 0.02, Math.min(0.5, dur * 0.4), [420, 160], 0.15);
    this.saw(t, note, dur, 0, to);
    this.saw(t, note - 12, dur, 4, to, 'triangle');
  }

  /** One note of a piano in an empty hall. */
  piano(t: number, note: number, gain = 0.13, long = 2.4) {
    const f = hz(note);
    for (const [k, v, l] of [[1, 1, 1], [2.003, 0.42, 0.6], [3.01, 0.17, 0.35], [4.03, 0.08, 0.2]]) {
      tone(t, f * k, f * k, long * l, gain * v, 'sine', this.dry, 0.004);
      tone(t, f * k, f * k, long * l, gain * v * 0.9, 'sine', this.hall, 0.004);
    }
    click(t, 1800, 0.012, gain * 0.3, this.dry);
  }

  drum(t: number, v = 1, note = 34) {
    tone(t, hz(note) * 2.3, hz(note), 0.42, 0.62 * v, 'sine', this.dry, 0.003);
    click(t, 260, 0.09, 0.8 * v, this.dry, 0.7);
    click(t, 1500, 0.025, 0.2 * v, this.dry);
    tone(t, hz(note) * 2, hz(note), 0.3, 0.3 * v, 'sine', this.hall, 0.003);
  }

  /** The floor drops away. */
  boom(t: number, v = 1) {
    tone(t, 120, 27, 1.9, 0.85 * v, 'sine', this.noises, 0.004);
    tone(t, 62, 30, 1.2, 0.22 * v, 'sawtooth', this.noises, 0.004);
    click(t, 220, 0.7, 0.9 * v, this.noises, 0.4);
    click(t, 160, 0.5, 0.8 * v, this.hall, 0.4);
  }

  /** Something far too heavy slides off something else: a tone that sinks until it is only felt, and stone that drags over stone, sticking at first and then faster and faster. */
  slide(t: number, dur: number, v = 1) {
    const { c } = this.track;
    // It stays for as long as the slide does, and not only for the blow it begins with.
    for (const [type, from, to, loud, into] of [['sine', 84, 27, 0.5, this.noises], ['triangle', 126, 41, 0.16, this.noises], ['triangle', 56, 27, 0.4, this.hall]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud * v, t + 0.05);
      g.gain.linearRampToValueAtTime(loud * v * 0.75, t + dur * 0.7);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g).connect(into);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(520, t);
    f.frequency.exponentialRampToValueAtTime(110, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    for (let s = 0, step = 0.13; s < dur; s += step, step = Math.max(0.03, step * 0.88)) {
      const loud = v * (1 - s / dur) ** 0.7;
      g.gain.linearRampToValueAtTime((0.5 + 0.5 * Math.random()) * loud, t + s + step * 0.25);
      g.gain.linearRampToValueAtTime(0.16 * loud, t + s + step);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    f.connect(g).connect(this.noises);
    g.connect(this.hall);
    this.hiss(t, dur + 0.05, 1.3, f);
  }

  /** Air, rising towards something. */
  rise(t: number, dur: number, v = 1, from = 300, to = 5200) {
    const { c } = this.track;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * v, t + dur * 0.96);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g).connect(this.noises);
    this.hiss(t, dur, 1, f);
  }

  hiss(t: number, dur: number, gain: number, into: AudioNode) {
    const { c } = this.track;
    const s = c.createBufferSource();
    const b = (this.air ??= (() => {
      const made = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = made.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return made;
    })());
    s.buffer = b;
    s.loop = true;
    const g = c.createGain();
    g.gain.value = gain;
    s.connect(g).connect(into);
    s.start(t, Math.random());
    s.stop(t + dur);
  }
  private air: AudioBuffer | undefined;

  /** Wind over an empty field. */
  wind(t: number, dur: number, v = 1) {
    const { c } = this.track;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.2;
    const g = c.createGain();
    f.frequency.setValueAtTime(330, t);
    g.gain.setValueAtTime(0, t);
    for (let s = 0; s < dur; s += 0.9) {
      f.frequency.linearRampToValueAtTime(260 + Math.random() * 380, t + s + 0.9);
      g.gain.linearRampToValueAtTime((0.1 + Math.random() * 0.16) * v, t + s + 0.9);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.9);
    f.connect(g).connect(this.noises);
    this.hiss(t, dur + 0.9, 1, f);
  }

  heart(t: number, v = 1) {
    tone(t, 74, 42, 0.2, 0.85 * v, 'sine', this.noises, 0.004);
    tone(t + 0.21, 64, 38, 0.24, 0.6 * v, 'sine', this.noises, 0.004);
  }

  /** Metal on metal, for a cut of light. */
  shing(t: number, v = 1) {
    for (const [f, g] of [[2710, 0.06], [4130, 0.05], [5480, 0.035], [7220, 0.02]]) {
      tone(t, f, f * 1.012, 1.5, g * v, 'sine', this.noises, 0.002);
      tone(t, f, f * 1.012, 1.1, g * v, 'sine', this.hall, 0.002);
    }
    click(t, 6200, 0.18, 0.4 * v, this.noises, 0.8);
  }

  /** The mirror goes up, the curtain runs, the mirror comes down. */
  shutter(t: number, v = 1) {
    click(t, 1700, 0.03, v, this.noises);
    click(t, 480, 0.07, 0.9 * v, this.noises, 0.7);
    click(t + 0.07, 950, 0.06, 0.8 * v, this.noises);
    click(t, 1500, 0.05, 0.5 * v, this.hall);
  }
}

type Cue = [at: number, play: (b: Band, t: number) => void];

/** Notes go by number, middle C being 60. */
/** i, VI, III, VII: the four chords every last stand is made to. */
const RUN: [bass: number, notes: number[]][] = [[38, [62, 65, 69]], [34, [58, 65, 70]], [41, [60, 65, 69]], [36, [60, 64, 67]], [43, [62, 67, 70]], [45, [61, 64, 69]]];
/** The theme: once alone, once by everybody, and once at peace. */
const THEME: [number, number][] = [[0, 74], [0.8, 72], [1.2, 69], [2, 70], [2.8, 69], [3.2, 65]];

function cues(): Cue[] {
  const out: Cue[] = [];
  const at = (t: number, play: Cue[1]) => out.push([t, play]);
  const s = (id: Parameters<typeof startOf>[0]) => startOf(id);

  // A morning in F, slow and warm.
  at(0, (b, t) => { b.strings(t, [41, 53, 60, 65, 69], 5.4, 0.045, 1.8, [420, 1900]); b.wind(t, 4, 0.35); });
  for (const [d, n] of [[0.5, 77], [1.1, 76], [1.5, 72], [2.3, 74], [2.9, 72], [3.3, 69]]) at(d, (b, t) => b.piano(t, n, 0.12, 3));
  for (const [d, f] of [[0.75, 1900], [0.95, 2300], [2.25, 1700], [2.4, 2100]]) at(d, (b, t) => tone(t, f, f * 1.2, 0.07, 0.022, 'sine', b.noises, 0.008));
  // Something is wrong with it.
  at(3.2, (b, t) => { b.strings(t, [58, 64, 65, 70], 3.1, 0.034, 2.4, [500, 3400]); b.strings(t, [22, 34], 3.1, 0.085, 2, [90, 420]); });
  at(4.6, (b, t) => { b.rise(t, 1.8, 0.8, 140, 3800); b.choir(t, [69, 70, 74], 1.75, 0.075, 1.5); });
  // And then there is nothing at all, for as long as it takes to breathe in.
  at(BEATS.snap, (b, t) => { b.boom(t, 1.15); b.shing(t, 0.35); b.wind(t + 0.2, 5, 1.3); });
  BEATS.tremor.forEach((d, i) => at(d, (b, t) => { b.boom(t, 0.4 + i * 0.15); click(t + 0.05, 900, 0.12, 0.25, b.noises, 0.6); }));
  // The great one.
  at(s('giant') - 0.35, (b, t) => b.rise(t, 0.72, 0.9, 2600, 160));
  at(BEATS.lands, (b, t) => {
    b.boom(t, 1.4);
    b.brass(t, [26, 38, 44, 50], 1.3, 0.08);
    b.strings(t, [26, 38], 7.4, 0.09, 0.3, [160, 320]);
    for (let i = 0; i < 7; i++) click(t + 0.15 + Math.random() * 0.9, 300 + Math.random() * 900, 0.08, 0.3, b.noises, 0.8);
  });
  at(BEATS.opens, (b, t) => {
    tone(t, 70, 520, 0.24, 0.16, 'sawtooth', b.noises, 0.02);
    b.brass(t + 0.1, [38, 44, 50, 56], 1.7, 0.08);
    b.choir(t + 0.1, [62, 68, 74], 1.9, 0.11, 0.3);
    b.drum(t + 0.1, 1, 28);
  });
  // The light is torn out of them. Each goes down like a motor that loses its current.
  at(s('drain'), (b, t) => b.strings(t, [34, 46, 53, 57], 5, 0.05, 1, [220, 1300]));
  BEATS.drain.forEach((d, i) => {
    at(d - 0.6, (b, t) => { b.rise(t, 0.62, 0.7, 260, 4200); tone(t, 300 + i * 60, 1300 + i * 200, 0.62, 0.05, 'sawtooth', b.noises, 0.3); });
    at(d, (b, t) => {
      b.drum(t, 0.9, 30);
      tone(t, 1250 - i * 130, 48, 0.95, 0.075, 'sawtooth', b.noises, 0.01);
      tone(t, 625 - i * 65, 34, 1.05, 0.1, 'triangle', b.noises, 0.01);
      b.shing(t, 0.3);
      b.piano(t + 0.1, [61, 58, 55][i], 0.12, 2.6);
    });
    at(d + 0.95, (b, t) => { click(t, 260, 0.14, 0.9, b.noises, 0.7); click(t + 0.03, 1400, 0.05, 0.3, b.noises); tone(t, 88, 44, 0.2, 0.5, 'sine', b.noises, 0.004); });
  });
  // One of them runs for it.
  for (let i = 0; i < 7; i++) at(s('drain') + 1.85 + i * 0.15, (b, t) => { click(t, 700, 0.03, 0.22, b.noises); b.stroke(t, 50 + (i % 2), 0.05); });
  at(s('swell'), (b, t) => { b.rise(t, 1.55, 1, 90, 2400); b.strings(t, [50, 51, 56, 62, 63], 1.6, 0.045, 1.3, [400, 3600]); b.choir(t, [62, 63, 68], 1.6, 0.09, 1.2); });
  for (let i = 0; i < 4; i++) at(s('swell') + i * 0.4, (b, t) => b.drum(t, 0.45 + i * 0.14, 28));

  // It pulls at the hero, and pulls harder, and gives up.
  const [first, harder, stops] = BEATS.pull;
  at(s('pull'), (b, t) => { b.boom(t, 0.5); b.wind(t, 3.1, 1.5); });
  at(first - 0.1, (b, t) => { b.brass(t, [38, 45], 1.4, 0.07); b.strings(t, [38, 50, 57], 1.5, 0.05, 0.2, [300, 1200]); });
  for (let i = 0; i < 6; i++) at(first + i * 0.16, (b, t) => click(t, 420 + Math.random() * 200, 0.13, 0.4, b.noises, 0.7));
  at(first + 0.95, (b, t) => { click(t, 240, 0.12, 0.9, b.noises, 0.8); tone(t, 96, 46, 0.18, 0.5, 'sine', b.noises, 0.004); });
  at(harder, (b, t) => { b.boom(t, 0.8); b.rise(t, 1.28, 1.1, 300, 5600); b.brass(t, [39, 46, 51], 1.3, 0.08); b.strings(t, [39, 51, 58, 63, 64], 1.3, 0.055, 1, [500, 3800]); });
  for (let i = 0; i < 8; i++) at(harder + i * 0.16, (b, t) => b.drum(t, 0.4 + i * 0.07, 30));
  at(stops, (b, t) => tone(t, 420, 38, 0.5, 0.12, 'triangle', b.noises, 0.01));
  // From inside the hero, close enough to touch: the slap of the mirror, and the cloth that runs, twice.
  const [flips, opens, closes, falls] = BEATS.mirror;
  at(flips, (b, t) => { click(t + 0.08, 620, 0.06, 1, b.noises, 0.8); click(t + 0.08, 2100, 0.025, 0.6, b.noises); tone(t + 0.08, 150, 78, 0.09, 0.4, 'sine', b.noises, 0.003); click(t + 0.08, 900, 0.05, 0.4, b.hall); });
  for (const d of [opens, closes]) at(d, (b, t) => { b.rise(t, 0.2, 0.7, 900, 3400); click(t + 0.2, 1500, 0.03, 0.8, b.noises); click(t + 0.2, 1500, 0.04, 0.3, b.hall); });
  at(falls, (b, t) => { click(t + 0.09, 460, 0.07, 0.9, b.noises, 0.8); click(t + 0.09, 1500, 0.02, 0.4, b.noises); tone(t + 0.09, 120, 70, 0.08, 0.35, 'sine', b.noises, 0.003); });
  for (const [d, n] of [[0, 62], [0.4, 69], [0.8, 74], [1.4, 76]]) at(s('mirror') + d, (b, t) => b.piano(t, n, 0.13, 2.8));
  at(s('mirror'), (b, t) => b.strings(t, [38, 50, 57, 62], 2.2, 0.035, 0.8, [300, 1500]));
  // It doesn't understand.
  at(s('stare'), (b, t) => { b.wind(t, 2.6, 0.9); b.strings(t, [38, 50], 2.9, 0.05, 0.9, [160, 500]); });
  at(BEATS.tilt, (b, t) => { tone(t, 74, 118, 0.4, 0.13, 'sawtooth', b.noises, 0.06); tone(t + 0.08, 210, 325, 0.3, 0.035, 'square', b.noises, 0.05); });
  at(BEATS.step, (b, t) => { click(t, 340, 0.09, 0.9, b.noises, 0.8); click(t + 0.02, 2100, 0.03, 0.2, b.noises); tone(t, 96, 50, 0.14, 0.55, 'sine', b.noises, 0.004); b.drum(t, 0.7); b.piano(t, 50, 0.15, 2.6); b.piano(t, 57, 0.11, 2.6); });

  // One picture left.
  for (let i = 0; i < 11; i++) at(BEATS.wind + i * 0.072, (b, t) => click(t, 2300 + i * 130, 0.022, 0.34, b.noises, 3));
  at(BEATS.click, (b, t) => { click(t, 1500, 0.04, 1, b.noises); click(t + 0.03, 3600, 0.03, 0.6, b.noises); tone(t, 320, 180, 0.07, 0.3, 'triangle', b.noises, 0.003); b.piano(t, 38, 0.16, 2); });

  // A spark, and then another. The notes climb as they get up.
  at(s('wake'), (b, t) => { b.strings(t, [34, 46, 53, 58, 62], 2, 0.042, 0.6, [500, 1600]); b.strings(t + 1.8, [36, 48, 55, 60, 64, 67], 2.3, 0.055, 0.5, [800, 3200]); b.choir(t + 1.6, [65, 69], 2.3, 0.055, 1); });
  at(s('wake') + 0.1, (b, t) => tone(t, 380, 1500, 0.4, 0.05, 'sine', b.noises, 0.2));
  BEATS.sparks.forEach((d, i) => {
    const n = [74, 77, 79, 81, 82, 86][i];
    at(d, (b, t) => { b.shing(t, 0.12); tone(t, hz(n) / 2, hz(n), 0.28, 0.05, 'triangle', b.noises, 0.02); });
    at(d + 0.3, (b, t) => { tone(t, hz(n), hz(n), 1.6, 0.075, 'sine', b.hall, 0.004); b.piano(t, n, 0.1, 2.4); click(t, 4200, 0.03, 0.2, b.noises, 2); });
    at(d + 0.7, (b, t) => { click(t, 800, 0.05, 0.3, b.noises); click(t + 0.04, 420, 0.09, 0.4, b.noises, 0.8); });
  });
  at(s('panels') - 1, (b, t) => b.rise(t, 1, 0.8));
  BEATS.panels.forEach((d, i) => at(d, (b, t) => {
    b.drum(t, 1);
    b.brass(t, [[50, 57, 62], [50, 57, 65], [53, 60, 67], [53, 60, 69], [55, 62, 70], [57, 64, 73]][i], 0.36, 0.085);
    b.shutter(t, 0.32);
    b.shing(t, 0.22);
  }));
  for (let i = 0; i < 8; i++) at(34.4 + i * 0.1, (b, t) => b.drum(t, 0.35 + i * 0.09, 38));
  at(34.2, (b, t) => { b.rise(t, 1, 1); b.strings(t, [57, 64, 69, 73], 1, 0.05, 0.6, [900, 3600]); });

  // The charge: eight strokes to a bar of 1.6 seconds, four drums, and the theme on top.
  RUN.forEach(([low, notes], bar) => {
    const from = s('charge') + (bar < 4 ? bar * 1.6 : 6.4 + (bar - 4) * 0.8);
    const beats = bar < 4 ? 4 : 2;
    at(from, (b, t) => { b.bass(t, low, beats * 0.4, 0.17); b.strings(t, notes, beats * 0.4 + 0.15, 0.036, 0.12, [1100, 2600]); });
    for (let i = 0; i < beats * 2; i++) at(from + i * 0.2, (b, t) => b.stroke(t, low + 12 + [0, 7, 12, 7][i % 4], i % 2 ? 0.07 : 0.1));
    for (let i = 0; i < beats; i++) at(from + i * 0.4, (b, t) => { b.drum(t, i % 2 ? 0.55 : 0.85); click(t + 0.2, 5200, 0.03, 0.12, b.noises, 2); });
    at(from + beats * 0.4 - 0.1, (b, t) => b.drum(t, 0.5, 41));
  });
  for (const [d, n] of THEME) at(s('charge') + d, (b, t) => { b.brass(t, [n - 12, n], 0.55, 0.055); b.choir(t, [n], 0.6, 0.045, 0.06); });
  at(s('charge') + 4, (b, t) => { b.brass(t, [65, 77], 0.75, 0.06); b.choir(t, [65, 72], 1.5, 0.06, 0.1); });
  for (const [d, n] of [[4.8, 76], [5.6, 72], [6.4, 74], [7.2, 73]]) at(s('charge') + d, (b, t) => b.brass(t, [n - 12, n], 0.7, 0.06));
  at(BEATS.slam, (b, t) => { b.boom(t, 1.3); b.shing(t, 0.3); for (let i = 0; i < 7; i++) click(t + 0.12 + Math.random() * 0.7, 300 + Math.random() * 900, 0.08, 0.35, b.noises, 0.8); });
  for (const id of ['left', 'right', 'pinned'] as const) at(s(id), (b, t) => { b.shutter(t, 0.45); tone(t, 1500, 420, 0.5, 0.05, 'sawtooth', b.noises, 0.01); b.shing(t, 0.18); });
  // Sparks.
  for (let i = 0; i < 16; i++) at(s('pinned') + 0.04 + i * 0.046, (b, t) => click(t + Math.random() * 0.03, 3200 + Math.random() * 4200, 0.014, 0.08 + 0.12 * Math.random(), b.noises, 3));
  at(s('run') + 0.2, (b, t) => b.rise(t, 1.4, 0.9));

  // Off the ground, all of it falls away but the voices.
  at(s('leap'), (b, t) => {
    b.boom(t, 0.55);
    b.choir(t, [62, 65, 70, 74], 1.7, 0.12, 0.12);
    b.choir(t + 1.6, [64, 67, 72, 76], 1.7, 0.13, 0.12);
    b.strings(t, [34, 46, 58, 65], 1.7, 0.05, 0.15, [900, 2400]);
    b.strings(t + 1.6, [36, 48, 60, 67, 79], 1.6, 0.055, 0.15, [1200, 3800]);
    b.wind(t, 2.4, 1.3);
  });
  // And then even those.
  for (const d of [46.75, 47.75, 48.75]) at(d, (b, t) => b.heart(t, 0.9));
  BEATS.stops.forEach((d, i) => at(d, (b, t) => { click(t, 3000 + i * 160, 0.018, 0.34, b.noises, 4); click(t + 0.03, 1500 + i * 90, 0.02, 0.16, b.noises, 3); }));
  at(49, (b, t) => tone(t, 1760, 1760, 0.95, 0.012, 'sine', b.noises, 0.8));

  at(BEATS.shutter, (b, t) => { b.shutter(t, 1.3); b.shutter(t + 0.004, 0.8); });
  at(BEATS.crack, (b, t) => { b.boom(t, 0.5); b.shing(t, 0.9); tone(t, 3520, 3500, 2.4, 0.02, 'sine', b.noises, 0.02); });
  at(BEATS.parts, (b, t) => b.slide(t, 1.75, 0.7));
  at(50.9, (b, t) => { b.rise(t, 1.5, 0.9, 200, 7000); b.choir(t, [62, 69, 74, 81], 1.6, 0.1, 0.9); });
  at(52.4, (b, t) => b.boom(t, 0.8));

  // Light again.
  at(s('print'), (b, t) => { b.strings(t, [41, 53, 60, 65, 69], 5.2, 0.04, 1.2, [500, 1700]); b.wind(t, 4.4, 0.45); });
  for (const [d, n] of [[0.4, 77], [1.2, 76], [1.6, 72], [2.2, 74], [3, 72], [3.4, 69]]) at(s('print') + d, (b, t) => b.piano(t, n, 0.12, 3));
  at(BEATS.settles, (b, t) => { click(t, 1300, 0.05, 0.3, b.noises, 0.9); click(t + 0.05, 700, 0.07, 0.2, b.noises, 0.8); });

  // But not for long.
  at(s('three') - 0.5, (b, t) => b.rise(t, 0.5, 0.4, 100, 500));
  at(s('three'), (b, t) => { b.boom(t, 0.8); b.strings(t, [26, 38, 39], 4, 0.095, 0.2, [140, 620]); b.wind(t, 3, 0.8); });
  BEATS.eyes.forEach((d, i) => at(d, (b, t) => {
    b.boom(t, 0.55 + i * 0.25);
    b.brass(t, [[38, 44], [38, 45, 51], [38, 44, 50, 56]][i], 0.8, 0.06 + i * 0.015);
    tone(t, 90 + i * 40, 700 + i * 260, 0.5, 0.05, 'sawtooth', b.noises, 0.2);
  }));
  at(BEATS.eyes[2] + 0.2, (b, t) => { b.choir(t, [62, 63, 68, 69], 1.35, 0.12, 1); b.rise(t, 1.35, 1.2, 160, 6000); });
  for (let i = 0; i < 4; i++) at(60.8 + i * 0.2, (b, t) => b.drum(t, 0.4 + i * 0.16, 32));
  // Side by side. The finder hunts, in and out.
  at(s('lock'), (b, t) => { b.boom(t, 0.7); b.strings(t, [38, 50, 57, 62, 65], 2.45, 0.055, 0.5, [500, 2600]); b.bass(t, 38, 2.3, 0.15); b.choir(t + 0.6, [62, 69, 74], 1.8, 0.09, 1.2); });
  for (let i = 0; i < 8; i++) at(s('lock') + 0.45 + i * 0.13, (b, t) => { click(t, 420, 0.08, 0.35, b.noises, 0.8); b.drum(t, 0.25 + i * 0.05, 36); });
  for (const [d, long] of [[62.65, 0.3], [63, 0.24], [63.55, 0.3]]) at(d, (b, t) => { tone(t, 210, 340, long, 0.045, 'square', b.noises, 0.03); tone(t, 1260, 2040, long, 0.012, 'sawtooth', b.noises, 0.03); });
  at(BEATS.sharp, (b, t) => { for (const d of [0, 0.11]) tone(t + d, 2100, 2100, 0.06, 0.14, 'square', b.noises, 0.004); });
  at(BEATS.last, (b, t) => { b.shutter(t, 1.3); b.boom(t + 0.02, 0.7); b.strings(t + 0.1, [41, 53, 60, 65, 69, 72], 2, 0.045, 0.1, [900, 2600]); b.piano(t + 0.1, 77, 0.14, 3); b.piano(t + 0.1, 65, 0.1, 3); });
  return out.sort((a, b) => a[0] - b[0]);
}

/** When each of them is due, for the tests. */
export const cueTimes = () => cues().map(([at]) => at);

/** Plays the music and the noises of the opening along with the picture. */
export class Overture {
  private readonly list = cues();
  private next = 0;
  private track: Soundtrack | null = null;
  private band: Band | null = null;

  /** Get the instruments out. That takes a moment, which is better spent before the picture starts than after. */
  tune() {
    if (this.track || sound.muted) return;
    this.track = sound.reel();
    if (this.track) this.band = new Band(this.track);
  }

  /** The picture has got to `t` seconds. */
  follow(t: number) {
    if (this.next < this.list.length && this.list[this.next][0] < t + AHEAD) {
      this.tune();
      const { track, band } = this;
      const on = band && track && !sound.muted && track.c.state === 'running';
      for (; this.next < this.list.length && this.list[this.next][0] < t + AHEAD; this.next++) {
        const [at, play] = this.list[this.next];
        // Just after the first click the sound card is still waking up. What starts then can wait for it.
        if (!on && !sound.muted && t < 1.5) return;
        // Too late for something short is worse than not at all.
        if (on && at > t - 1.5) play(band, track.c.currentTime + Math.max(0, at - t));
      }
    }
  }

  /** Go on from somewhere else, without what lies in between. */
  jump(t: number) {
    this.next = this.list.findIndex(([at]) => at >= t);
    if (this.next < 0) this.next = this.list.length;
  }

  stop(seconds?: number) {
    this.track?.stop(seconds);
    this.track = this.band = null;
    this.next = this.list.length;
  }
}
