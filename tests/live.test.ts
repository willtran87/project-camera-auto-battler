import { describe, expect, it } from 'vitest';
import { UNITS, WILD } from '../src/data/units';
import { ALL_ITEMS } from '../src/data/items';
import { ASSIGNMENTS, PERKS } from '../src/data/choices';
import * as ai from '../src/game/ai';
import { fingerprint, markStart, moveOf, readMove, takeMoves } from '../src/game/live';
import { beginBattles, resolveRound } from '../src/game/round';
import { newGame, reroll } from '../src/game/state';
import type { Game } from '../src/game/state';
import { Combat } from '../src/sim/combat';
import type { FighterSpec, Scene } from '../src/sim/combat';
import { CELLS, isHomeCell, rotateCell } from '../src/sim/hex';
import { Rng } from '../src/sim/rng';

const HOME = Array.from({ length: CELLS }, (_, c) => c).filter(isHomeCell);

/** Everybody's own shopping, done the way rivals do it, with some local luck thrown in. */
function shopFor(g: Game) {
  const p = g.players.find((x) => x.human)!;
  while (g.market?.order.length) ai.pickMarket(g, p, g.market.items.findIndex((x) => x.by === null));
  g.market = null;
  ai.chooseFor(g, p);
  if (g.rng & 1) reroll(g, p);
  p.human = false;
  ai.playShop(g, p);
  p.human = true;
}

/** What goes over the wire. */
const sent = (g: Game) => JSON.parse(JSON.stringify(moveOf(g.players.find((p) => p.human)!)));

function table(names: string[], seed: number, quick = true) {
  const screens = names.map((_, me) => newGame(seed, 'program', 'You', false, { quick, live: { names, me } }));
  screens.forEach(markStart);
  return screens;
}

describe('a battle seen from the other side', () => {
  it('goes exactly the same way, blow for blow', () => {
    const r = new Rng(20);
    for (let n = 0; n < 60; n++) {
      const team = (from: number): FighterSpec[] => {
        const cells = r.shuffle(HOME);
        return Array.from({ length: 2 + r.int(7) }, (_, i) => ({
          uid: from + i, id: r.pick(n % 7 === 0 && from ? WILD : UNITS).id, star: (1 + r.int(3)) as 1, cell: cells[i],
          items: r.shuffle(ALL_ITEMS).slice(0, r.int(3)).map((x) => x.id),
        }));
      };
      const [a, b] = [team(1), team(100)];
      const scene: Scene = {
        rule: r.int(2) ? r.pick(ASSIGNMENTS).id : null, features: [{ cell: 9, kind: 'light' }, { cell: 19, kind: 'box' }, { cell: 34, kind: 'shade' }],
        sides: [{ perks: r.shuffle(PERKS).slice(0, 2).map((p) => p.id) }, { perks: r.shuffle(PERKS).slice(0, 2).map((p) => p.id), scale: 1.1 }],
      };
      const [one, two] = [new Combat(a, b, n, scene), new Combat(a, b, n, scene, true)];
      while (!one.over) {
        one.step();
        two.step();
        for (const [i, f] of one.fighters.entries()) {
          const m = two.fighters[i];
          if (m.uid !== f.uid || m.team === f.team || m.hp !== f.hp || m.mana !== f.mana || m.alive !== f.alive || m.cell !== rotateCell(f.cell)) {
            throw new Error(`battle ${n}: ${f.def.id} differs at ${one.time.toFixed(2)}s`);
          }
        }
      }
      expect(two.over).toBe(true);
      expect(two.winner).toBe(one.winner === null ? null : 1 - one.winner);
      expect(two.course.map((p) => [...p.left].reverse())).toEqual(one.course.map((p) => p.left));
    }
  });
});

describe('several people at one table', () => {
  it.each([[2, 3, true], [3, 11, true], [5, 40, false], [8, 77, true]])('%i screens stay together to the very end (seed %i)', (n, seed, quick) => {
    const names = Array.from({ length: n }, (_, i) => `P${i}`);
    const screens = table(names, seed, quick);
    expect(new Set(screens.map(fingerprint)).size).toBe(1);
    const left = new Set(screens);
    let rounds = 0;
    let met = 0;
    while (left.size && rounds++ < 40) {
      const alive = [...left];
      alive.forEach(shopFor);
      const moves = names.map((_, seat) => { const g = alive.find((x) => x.players[seat].human); return g ? sent(g) : null; });
      const fought = alive.map((g) => {
        takeMoves(g, moves);
        return beginBattles(g);
      });
      expect(new Set(alive.map(fingerprint)).size, `after the shop of round ${rounds}`).toBe(1);
      alive.forEach((g, i) => resolveRound(g, fought[i]));
      // Those who met each other agree on who won.
      for (const [i, g] of alive.entries()) {
        const me = g.players.findIndex((p) => p.human);
        const mine = fought[i].find((b) => b.pair.home === me)!;
        const other = alive.findIndex((x) => x.players[mine.pair.away]?.human);
        if (other < 0 || mine.pair.ghost) continue;
        met++;
        const theirs = fought[other].find((b) => b.pair.home === mine.pair.away)!;
        expect(mine.combat.winner).toBe(theirs.combat.winner === null ? null : 1 - theirs.combat.winner);
      }
      const on = alive.filter((g) => g.phase !== 'over');
      expect(new Set(on.map(fingerprint)).size, `after round ${rounds}`).toBeLessThanOrEqual(1);
      for (const g of alive) if (g.phase === 'over') left.delete(g);
    }
    expect(left.size).toBe(0);
    expect(met).toBeGreaterThan(0);
    // Everybody has a place of their own.
    const places = screens.map((g) => g.players.find((p) => p.human)!.place);
    expect(new Set(places).size).toBe(n);
  });

  it('plays on without somebody who has gone quiet, and gives their seat to a rival', () => {
    const screens = table(['A', 'B', 'C'], 5);
    for (let round = 1; round <= 4; round++) {
      screens.forEach(shopFor);
      // B says nothing from round 2 on. A sends rubbish once.
      const moves = [round === 3 ? { units: 'all of them' } : sent(screens[0]), round >= 2 ? null : sent(screens[1]), sent(screens[2])];
      const [a, , c] = screens;
      const fought = screens.map((g) => {
        takeMoves(g, moves);
        return beginBattles(g);
      });
      expect(fingerprint(a)).toBe(fingerprint(c));
      screens.forEach((g, i) => resolveRound(g, fought[i]));
      expect(fingerprint(a), `round ${round}`).toBe(fingerprint(c));
      expect(a.players[1].guest).toBe(round < 3);
    }
    expect(screens[0].players[0].human).toBe(true);
  });

  it('takes no nonsense from another screen', () => {
    const g = table(['A', 'B'], 9)[0];
    shopFor(g);
    const good = sent(g);
    expect(readMove(good)).not.toBeNull();
    const bad = (change: (m: typeof good) => void) => { const m = structuredClone(good); change(m); return readMove(m); };
    expect(readMove(null)).toBeNull();
    expect(readMove('AF1')).toBeNull();
    expect(bad((m) => (m.gold = -5))).toBeNull();
    expect(bad((m) => (m.gold = 1e9))).toBeNull();
    expect(bad((m) => (m.units[0].id = 'sinnar'))).toBeNull();
    expect(bad((m) => (m.units[0].id = 'constructor'))).toBeNull();
    expect(bad((m) => (m.units[0].star = 9))).toBeNull();
    expect(bad((m) => (m.units[0].items = ['grip', 'grip', 'grip', 'grip']))).toBeNull();
    expect(bad((m) => Object.assign(m.units[0], { cell: 7, bench: null }))).toBeNull();
    expect(bad((m) => m.units.push({ ...m.units[0] }))).toBeNull();
    expect(bad((m) => (m.perks = ['__proto__']))).toBeNull();
  });
});
