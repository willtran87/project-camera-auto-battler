/** Everything that can be heard, checked as numbers: nobody can listen to a test. */
import { describe, expect, it } from 'vitest';
import { UNITS, WILD } from '../src/data/units';
import { ENDINGS, SCORES, lengthOf } from '../src/scores';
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

describe('tunes', () => {
  it('only ask for steps that exist, and keep the band playable', () => {
    for (const [place, s] of Object.entries(SCORES)) {
      const steps = [...s.keys.on, ...s.bass.on.map(([at]) => at), ...s.tune.steps, ...s.drums.kick, ...s.drums.snare];
      for (const n of steps) expect(n >= 0 && n < 16, place).toBe(true);
      expect(s.bpm, place).toBeGreaterThan(60);
      expect(s.bpm, place).toBeLessThan(140);
      for (const chord of s.song) expect([...chord], place).toEqual([...chord].sort((a, b) => a - b));
    }
  });
});
