/** Everything that can be heard, checked as numbers: nobody can listen to a test. */
import { describe, expect, it } from 'vitest';
import { UNITS, WILD } from '../src/data/units';
import { HITS, PLAYERS, RATE, hz, nearest, record } from '../src/orchestra';
import type { Hit, Who } from '../src/orchestra';
import { BARS, ENDINGS, SCORES, barOf, chordOf, lengthOf, phrase } from '../src/scores';
import type { Ending } from '../src/scores';
import { chirp } from '../src/voices';
import type { Mood } from '../src/voices';

const MOODS: Mood[] = ['hello', 'up', 'shout', 'down', 'cheer', 'bye'];
const all = [...UNITS, ...WILD];

describe('voices', () => {
  it('are always the same for the same camera, and no two cameras share one', () => {
    for (const { id } of all) expect(chirp(id, 'hello')).toEqual(chirp(id, 'hello'));
    expect(new Set(all.map(({ id }) => JSON.stringify(chirp(id, 'hello')))).size).toBe(all.length);
  });

  it('stay short and within what small speakers can play', () => {
    for (const { id } of all) {
      for (const mood of MOODS) {
        const said = chirp(id, mood);
        const end = Math.max(...said.map((s) => s.at + s.long));
        expect(end, `${id} ${mood}`).toBeLessThan(2);
        for (const s of said) {
          for (const f of [s.from, s.to]) {
            expect(f, `${id} ${mood}`).toBeGreaterThan(40);
            expect(f, `${id} ${mood}`).toBeLessThan(5000);
          }
        }
      }
    }
  });
});

describe('endings', () => {
  it('are over before the next thing starts', () => {
    const most: Record<Ending, number> = { won: 1.9, lost: 2.1, draw: 1.6, boss: 3, down: 3.3, run: 5.5 };
    for (const e of Object.keys(ENDINGS) as Ending[]) {
      expect(lengthOf(e), e).toBeLessThan(most[e]);
      for (const [at, up, long] of ENDINGS[e]) {
        expect(at).toBeGreaterThanOrEqual(0);
        expect(long).toBeGreaterThan(0);
        expect(up).toBeLessThanOrEqual(43);
      }
    }
  });

  it('cannot be confused with each other', () => {
    expect(new Set(Object.values(ENDINGS).map((n) => JSON.stringify(n))).size).toBe(Object.keys(ENDINGS).length);
  });
});

const pieces = Object.entries(SCORES).flatMap(([place, { calm, battle }]) => [[`${place}, calm`, calm], [`${place}, battle`, battle]] as const);
const bars = [...Array(BARS).keys()];

describe('the music', () => {
  it('is written out to the last sixteenth, sixteen bars each', () => {
    for (const [name, p] of pieces) {
      expect(p.chords.split(' '), name).toHaveLength(BARS);
      const written = p.tune.split('|');
      expect(written, name).toHaveLength(BARS);
      written.forEach((b, i) => expect([...b.matchAll(/:(\d+)/g)].reduce((n, m) => n + Number(m[1]), 0), `${name}, bar ${i + 1}`).toBe(16));
      for (const beat of [...Object.values(p.drums), ...Object.values(p.fill ?? {})]) expect(beat, name).toMatch(/^[Xxo.]{16}$/);
      expect(p.bpm, name).toBeGreaterThan(60);
      expect(p.bpm, name).toBeLessThan(140);
    }
    expect(new Set(pieces.map(([, p]) => p.tune)).size).toBe(pieces.length);
  });

  it("begins everywhere with the first notes of the film's theme", () => {
    for (const [name, p] of pieces) {
      const [a, b, c] = bars.flatMap((bar) => phrase(bar, p)).map(([, midi]) => midi);
      expect([b - a, c - b], name).toEqual([-2, -3]);
    }
  });

  it('never leaves a long note hanging outside its chord', () => {
    for (const [name, p] of pieces) {
      const names = p.chords.split(' ');
      const sung = bars.flatMap((bar) => phrase(bar, p).map(([, midi, long]) => ({ midi, long, bar, fits: chordOf(names[bar]).names.has(midi % 12) })));
      sung.forEach(({ midi, long, bar, fits }, i) => {
        if (fits || long < 4) return;
        // It may lean on the next one, if that is a step away and does fit.
        const next = sung[i + 1];
        expect(next?.fits && Math.abs(next.midi - midi) <= 2, `${name}, bar ${bar + 1}`).toBe(true);
      });
    }
  });

  it('keeps everybody within reach, and the bass below the chords', () => {
    for (const name of new Set(pieces.flatMap(([, p]) => p.chords.split(' ')))) {
      const { low, high } = chordOf(name);
      expect(high, name).toEqual([...high].sort((a, b) => a - b));
      expect(low[0], name).toBeGreaterThanOrEqual(28);
      expect(low[0], name).toBeLessThan(40);
      expect(high[0], name).toBeGreaterThan(low[2]);
      high.slice(1).forEach((n, i) => expect(n - high[i], name).toBeGreaterThan(1));
    }
    for (const [name, p] of pieces) {
      for (let turn = 0; turn < p.leads.length; turn++) {
        for (const bar of bars) {
          for (const e of barOf(p, bar, turn)) {
            expect(e.step >= 0 && e.step < 16, name).toBe(true);
            expect(e.gain, name).toBeGreaterThan(0);
            if (e.midi) expect(e.midi >= 27 && e.midi <= 98, `${name}: ${e.who} on ${e.midi}`).toBe(true);
            // Longer than a recording lasts would be a hole at the end of the note.
            if (['strings', 'choir', 'organ'].includes(e.who)) expect((e.long * 15) / p.bpm, name).toBeLessThan(4.2);
          }
        }
      }
    }
  });

  it('has more going on in a battle than in the shop', () => {
    for (const [place, { calm, battle }] of Object.entries(SCORES)) {
      const busy = (p: typeof calm) => bars.reduce((n, bar) => n + barOf(p, bar, 0).filter((e) => e.part !== 'tick').length, 0) * p.bpm;
      expect(busy(battle), place).toBeGreaterThan(busy(calm) * 1.2);
    }
  });
});

describe('the orchestra', () => {
  /** How far a sound is from the note it should be, in cents: where it matches itself best, one turn later. */
  const off = (x: Float32Array, midi: number) => {
    const turn = RATE / hz(midi);
    const from = Math.min(3000, x.length >> 3);
    let [best, at] = [-1, 0];
    for (let lag = turn * 0.96; lag < turn * 1.04; lag += turn * 0.001) {
      const [a, b] = [Math.floor(lag), lag % 1];
      let [sum, all] = [0, 0];
      for (let i = from; i < from + 4000; i++) {
        const y = x[i + a] * (1 - b) + x[i + a + 1] * b;
        sum += x[i] * y;
        all += y * y;
      }
      if (sum / Math.sqrt(all) > best) [best, at] = [sum / Math.sqrt(all), lag];
    }
    return 1200 * Math.log2(turn / at);
  };

  it.each(Object.keys(PLAYERS) as Who[])('has a %s that is in tune, and never clicks', (who) => {
    for (const midi of who === 'power' || who === 'bass' || who === 'timp' ? [36, 44] : [56, 72]) {
      const { sound } = record(who, midi);
      // A drum also sounds a fifth higher, so it takes two turns to look like itself again.
      expect(Math.abs(off(sound[0], who === 'timp' ? midi - 12 : midi)), `${midi}`).toBeLessThan(12);
      for (const x of sound) {
        expect(x.every(Number.isFinite)).toBe(true);
        expect(Math.abs(x.reduce((a, b) => a + b, 0) / x.length)).toBeLessThan(0.002);
        expect(Math.abs(x[0])).toBeLessThan(0.001);
        expect(Math.abs(x.at(-1)!)).toBeLessThan(0.001);
      }
    }
  });

  it('has drums that end in silence, and is the same orchestra every time', () => {
    for (const who of Object.keys(HITS) as Hit[]) {
      const [x] = record(who, 0).sound;
      expect(x.every(Number.isFinite), who).toBe(true);
      expect(Math.abs(x.at(-1)!), who).toBeLessThan(0.001);
      expect(record(who, 0).sound[0], who).toEqual(x);
    }
  });

  it('has a recording within two semitones of every note', () => {
    for (let midi = 24; midi < 100; midi++) expect(Math.abs(nearest(midi) - midi)).toBeLessThanOrEqual(2);
  });
});
