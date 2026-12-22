import { describe, expect, it } from 'vitest';
import { dailySeed, niceDate, today } from '../src/app/daily';
import { earn, freshProfile, looksFrom, nemesisOf, noteRound, noteRun, parseProfile, unlocked } from '../src/app/profile';
import { parseSettings } from '../src/app/settings';
import { cleanName, dailyText, decodeRun, encodeRun } from '../src/app/share';
import { ACHIEVEMENTS } from '../src/data/achievements';
import { LOOKS, LOOK_KINDS, PAPER_SETS } from '../src/data/looks';
import { RIVALS } from '../src/data/rivals';
import { beginBattles, resolveRound } from '../src/game/round';
import { boardOf, boardUnits, buy, newGame, takeAssignment, takeKit, takePerk } from '../src/game/state';
import type { Board, Game } from '../src/game/state';

/** Play a human run badly: buy whatever fits, take whatever is offered. */
function playRun(seed: number, note: (g: Game, fielded: string[]) => void = () => {}, daily?: string) {
  const g = newGame(seed, 'auto', 'You', false, { daily });
  const p = g.players[0];
  while (g.phase !== 'over') {
    while (p.kitOffers.length) takeKit(p, 0);
    while (p.perkOffers.length) takePerk(g, p, 0);
    if (g.assignmentOffer) takeAssignment(g, 0);
    g.market = null;
    p.shop.forEach((_, i) => buy(g, p, i));
    resolveRound(g, beginBattles(g));
    note(g, boardUnits(p).map((u) => u.id));
  }
  return g;
}

describe('settings', () => {
  it('replaces anything damaged and keeps the rest', () => {
    const fresh = parseSettings(null);
    expect(parseSettings('nonsense')).toEqual(fresh);
    expect(parseSettings('null')).toEqual(fresh);
    expect(parseSettings('{"mode":"manual","speed":3,"music":7,"effects":0,"text":1.3,"shake":"no"}'))
      .toEqual({ ...fresh, mode: 'manual', effects: 0, text: 1.3 });
  });
});

describe('profile', () => {
  it('remembers rounds, runs and rivals', () => {
    const p = freshProfile();
    const g = playRun(5, (x, fielded) => void noteRound(p, x, fielded, 1000));
    const { earned } = noteRun(p, g, 2000);
    expect(p.runs).toHaveLength(1);
    expect(p.runs[0]).toMatchObject({ at: 2000, place: g.players[0].place, round: g.round });
    const wins = g.log.filter((l) => l.won).length;
    expect(p.battles).toBe(wins);
    // Special rounds are not anybody's win or loss.
    const met = Object.values(p.rivals).reduce((n, [a, b]) => n + a + b, 0);
    expect(met).toBeLessThanOrEqual(g.log.length);
    expect(p.fielded.length).toBeGreaterThan(3);
    expect(p.earned.first).toBe(1000);
    // Nothing is awarded twice.
    for (const a of earned) expect(p.earned[a.id]).toBe(2000);
    expect(earn(p, g, 3000)).toEqual([]);
    expect(parseProfile(JSON.stringify(p))).toEqual(p);
  });

  it('starts over from damage and drops looks that are gone', () => {
    expect(parseProfile('{')).toEqual(freshProfile());
    const odd = { ...freshProfile(), looks: { finish: 'strap-red', strap: 'strap-red' } };
    expect(parseProfile(JSON.stringify(odd)).looks).toEqual({ ...freshProfile().looks, strap: 'strap-red' });
  });

  it('names a nemesis only when someone has earned it', () => {
    const p = freshProfile();
    expect(nemesisOf(p)).toBeUndefined();
    p.rivals = { gus: [4, 5], iso: [0, 2] };
    expect(nemesisOf(p)).toBeUndefined();
    p.rivals.dot = [1, 4];
    expect(nemesisOf(p)).toBe('dot');
    expect(RIVALS.some((r) => r.id === nemesisOf(p))).toBe(true);
  });

  it('opens the next Manual tier after a win there', () => {
    const p = freshProfile();
    const g = playRun(6);
    g.mode = 'manual';
    g.push = 2;
    g.players[0].place = 1;
    noteRun(p, g);
    expect(p.push).toBe(3);
    g.push = 5;
    noteRun(p, g);
    expect(p.push).toBe(5);
  });
});

describe('looks and achievements', () => {
  it('points every look at a real achievement, with a free one of each kind first', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length);
    for (const l of LOOKS) if (l.by) expect(ids, l.id).toContain(l.by);
    for (const k of LOOK_KINDS) expect(LOOKS.find((l) => l.kind === k.id)!.by).toBeUndefined();
    for (const l of LOOKS) if (l.kind === 'paper') expect(PAPER_SETS[l.id].length).toBeGreaterThan(2);
    const p = freshProfile();
    expect(unlocked(p, 'finish-gold')).toBe(false);
    p.earned.manual = 1;
    expect(unlocked(p, 'finish-gold')).toBe(true);
    expect(looksFrom('manual').map((l) => l.id)).toEqual(['finish-gold']);
  });

  it('can work out progress on everything with no run in play', () => {
    for (const a of ACHIEVEMENTS) {
      const [n, goal] = a.progress(freshProfile(), null);
      expect(n, a.id).toBe(0);
      expect(goal).toBeGreaterThan(0);
    }
  });
});

describe('the daily shoot', () => {
  it('is the same for everyone on a day and different the next', () => {
    expect(today(Date.UTC(2026, 11, 22, 23, 59))).toBe('2026-12-22');
    expect(niceDate('2026-12-22')).toBe('22 December');
    const seeds = Array.from({ length: 60 }, (_, i) => dailySeed(today(Date.UTC(2026, 0, 1 + i))));
    expect(new Set(seeds).size).toBe(60);
    for (const s of seeds) expect(s).toBeGreaterThanOrEqual(0);
    const [a, b] = [1, 2].map(() => newGame(seeds[0], 'program'));
    expect(a).toEqual(b);
  });

  it('writes a result with a square per round', () => {
    const g = playRun(7, () => {}, '2026-12-22');
    const text = dailyText(g);
    expect(text).toContain('22 December');
    expect([...text].filter((c) => '🟩🟨🟥'.includes(c))).toHaveLength(g.log.length);
  });
});

describe("a friend's code", () => {
  it('survives the trip', () => {
    const g = playRun(8);
    const code = encodeRun("  Zoë <b>O'Neil</b> ", g.tape);
    expect(code).toMatch(/^AF1\.[\w-]+$/);
    const back = decodeRun(` ${code}\n`)!;
    expect(back.name).toBe("Zoë bO'Neilb");
    expect(back.tape).toEqual(g.tape);
  });

  it('refuses anything that could not have come from the game', () => {
    const board = (over: Partial<Board['units'][0]> = {}): Board => ({ perks: [], units: [{ id: 'aewon', star: 1, items: [], cell: 3, ...over }] });
    expect(decodeRun(encodeRun('A', [board()]))).not.toBeNull();
    for (const bad of [board({ id: 'nope' }), board({ star: 9 as 1 }), board({ cell: 7 }), board({ cell: -1 }), board({ items: ['sword'] }), board({ items: ['grip', 'grip', 'grip', 'grip'] }),
      { ...board(), perks: ['cheat'] }, { perks: [], units: [...board().units, ...board().units] }]) {
      expect(decodeRun(encodeRun('A', [bad]))).toBeNull();
    }
    for (const junk of ['', 'hello', 'AF1.', 'AF1.!!!!', `AF1.${'A'.repeat(70000)}`]) expect(decodeRun(junk)).toBeNull();
    expect(cleanName('<script>')).toBe('script');
  });

  it('is what a friend plays against', () => {
    const mine = boardOf(playRun(9).players[0]);
    const friend = decodeRun(encodeRun('Sam', [mine]))!;
    const g = newGame(1, 'program', 'You', false, { friend });
    expect(g.players.filter((p) => p.tape).map((p) => p.name)).toEqual(['Sam']);
  });
});
