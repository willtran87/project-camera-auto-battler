import { describe, expect, it } from 'vitest';
import { PUZZLES } from '../src/data/puzzles';
import { UNIT_BY_ID } from '../src/data/units';
import { equip, newGame } from '../src/game/state';
import type { OwnedUnit } from '../src/game/state';
import { puzzleFight } from '../src/app/puzzles';
import { Combat } from '../src/sim/combat';
import { CELLS, isHomeCell } from '../src/sim/hex';
import { Rng } from '../src/sim/rng';

/** One way to win each of them: the camera, its cell and the kit it gets, in that order. */
const WAYS: Record<string, [string, number, ...string[]][]> = {
  door: [['rxhundo', 33], ['coolpicks', 0], ['tuff', 42, 'carbontripod']],
  three: [['rxhundo', 1], ['maxx', 41], ['fxtree', 35]],
  reddot: [['kay1000', 27, 'reddot'], ['soffort', 11], ['queue2', 19]],
  behind: [['zero12', 3, 'raincover'], ['tuff', 24], ['eozarr5', 33], ['onestepp', 43]],
  shade: [['ohem1', 9], ['superate', 25, 'grip'], ['eoz5dee', 19]],
  rivals: [['aewon', 34, 'uvfilter', 'strap'], ['eff3', 10]],
  mute: [['see920', 32], ['meetupp', 1, 'grip', 'sdcard'], ['six7', 8], ['bryo', 25]],
  leap: [['geefx', 11, 'speedlight'], ['nikkonoss', 32], ['mavick', 1], ['six45', 34, 'housing']],
  glass: [['mewtwo', 24, 'speedlight', 'tele'], ['coolpicks', 1], ['zero12', 18], ['tuff', 19, 'instantback']],
  alone: [['wundx', 43, 'cloth', 'nifty', 'strap', 'tripod', 'raincover']],
  wardrobe: [['eoz5dee', 43], ['eozarr5', 2], ['sxseventea', 35, 'beautydish'], ['six45', 10, 'luckystrap', 'sandbag']],
  house: [['tuff', 26, 'digiback', 'ringflash'], ['miny4', 24], ['geefx', 17, 'propellers'], ['karmah', 18, 'monopod'], ['seeem500', 9], ['twentybye', 32]],
};

const wins = (f: ReturnType<typeof puzzleFight>) => {
  const c = new Combat(f.a, f.b, f.seed, f.scene);
  while (!c.over) c.step();
  return c.winner === 0;
};
/** The game's own rules for who may wear what, so that nothing here can do more than a player can. */
const team = (kit: string[], units: { id: string; star: number; cell: number; wants: string[] }[]): OwnedUnit[] => {
  const me = newGame(1, 'program').players[0];
  Object.assign(me, { units: units.map((u, i) => ({ uid: i + 1, id: u.id, star: u.star, items: [], cell: u.cell, bench: null })), kit: [...kit] });
  units.forEach((u, i) => u.wants.forEach((k) => equip(me, me.kit.indexOf(k), i + 1)));
  return me.units;
};

describe('puzzles', () => {
  it('are made of cameras that exist, standing where they may', () => {
    expect(PUZZLES.map((p) => p.id)).toEqual(Object.keys(WAYS));
    for (const p of PUZZLES) {
      expect(p.yours.length, p.id).toBeGreaterThanOrEqual(p.slots);
      expect(new Set(p.theirs.map((u) => u.cell)).size).toBe(p.theirs.length);
      for (const u of [...p.yours, ...p.theirs]) expect(UNIT_BY_ID[u.id], u.id).toBeTruthy();
      expect(p.theirs.every((u) => isHomeCell(u.cell))).toBe(true);
    }
  });

  it.each(PUZZLES.map((p) => [p.name, p] as const))('%s can be won, but not just anyhow', (_, p) => {
    const way = WAYS[p.id];
    expect(way.length).toBeLessThanOrEqual(p.slots);
    const units = team(p.kit, way.map(([id, cell, ...wants]) => ({ id, cell, wants, star: p.yours.find((y) => y.id === id)!.star })));
    expect(units.flatMap((u) => u.items).length).toBeGreaterThanOrEqual(Math.min(1, p.kit.length));
    expect(wins(puzzleFight(p, 0, units))).toBe(true);
    // The order in which they were put down makes no difference.
    expect(wins(puzzleFight(p, 0, [...units].reverse()))).toBe(true);
    // Set up without thinking: hardly ever good enough.
    const r = new Rng(77);
    const home = Array.from({ length: CELLS }, (_, c) => c).filter(isHomeCell);
    let lucky = 0;
    for (let i = 0; i < 60; i++) {
      const cells = r.shuffle(home);
      const mine = r.shuffle(p.yours).slice(0, p.slots).map((y, n) => ({ ...y, cell: cells[n], wants: [] as string[] }));
      for (const k of r.shuffle(p.kit)) r.pick(mine).wants.push(k);
      if (wins(puzzleFight(p, 0, team(p.kit, mine)))) lucky++;
    }
    expect(lucky, 'won by luck, of 60').toBeLessThan(20);
  });
});
