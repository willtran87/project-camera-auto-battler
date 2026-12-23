import { describe, expect, it } from 'vitest';
import { UNITS, unitDef } from '../src/data/units';
import { ASSIGNMENTS, PAIRS, PERKS, PERK_BY_ID, improved, perkBase } from '../src/data/choices';
import { ITEMS, PRO_ITEMS, recipe } from '../src/data/items';
import { RIVALS } from '../src/data/rivals';
import { TEAMS } from '../src/data/teams';
import { lookAround, pickMarket } from '../src/game/ai';
import { beginBattles, keepWatching, resolveRound, startEndless } from '../src/game/round';
import { FULL, featuresFor, isBoss, marketAfter, waysOn, wildRound } from '../src/game/schedule';
import { isHomeCell } from '../src/sim/hex';
import {
  POOL_SIZE, addXp, alivePlayers, autoFill, boardOf, boardUnits, buy, canTrade, combatOf, copiesIn, copiesLeft, equip, fillShop, freeBench, income, interest, moveUnit, newGame,
  remember, reroll, rerollCost, saving, sell, surplus, takeAssignment, takeCopy, takeKit, takePerk, takeWay, teamSize, tradePerk, undo, upgradeSave,
} from '../src/game/state';
import type { Game, Player } from '../src/game/state';

/** Force a particular camera into the first shop slot, keeping the pool balanced. */
function stock(g: Game, p: Player, id: string) {
  if (p.shop[0]) g.pool[p.shop[0]!]++;
  g.pool[id]--;
  p.shop[0] = id;
}

function give(g: Game, p: Player, id: string) {
  stock(g, p, id);
  p.gold = 50;
  return buy(g, p, 0);
}

function poolTotal(g: Game, id: string) {
  let n = g.pool[id];
  for (const p of g.players) {
    if (p.place !== null && p.place > 1) continue;
    n += p.shop.filter((s) => s === id).length;
    n += p.units.filter((u) => u.id === id).reduce((s, u) => s + copiesIn(u.star), 0);
  }
  return n;
}

describe('shop and bench', () => {
  it('combines three into a star, and nine into three stars', () => {
    const g = newGame(1, 'program');
    const p = g.players[0];
    for (let i = 0; i < 9; i++) give(g, p, 'aewon');
    expect(p.units).toHaveLength(1);
    expect(p.units[0].star).toBe(3);
    expect(poolTotal(g, 'aewon')).toBe(POOL_SIZE[1]);
  });

  it('keeps the board copy and its kit when combining', () => {
    const g = newGame(1, 'program');
    const p = g.players[0];
    give(g, p, 'eff3');
    const first = p.units[0];
    moveUnit(p, first.uid, { cell: 11 });
    p.kit.push('grip');
    equip(p, 0, first.uid);
    give(g, p, 'eff3');
    const { upgraded } = give(g, p, 'eff3');
    expect(upgraded?.uid).toBe(first.uid);
    expect(upgraded).toMatchObject({ star: 2, cell: 11, items: ['grip'] });
  });

  it('allows a purchase with a full bench only when it completes a set', () => {
    const g = newGame(2, 'program');
    const p = g.players[0];
    const ids = UNITS.slice(0, 7).map((u) => u.id);
    for (const id of ids) give(g, p, id);
    give(g, p, ids[0]);
    give(g, p, 'zee9');
    expect(p.units).toHaveLength(9);
    expect(give(g, p, 'vrapture').result).toBe('bench');
    expect(give(g, p, ids[0]).upgraded?.star).toBe(2);
  });

  it('refuses to exceed the team size but still allows swaps', () => {
    const g = newGame(3, 'program');
    const p = g.players[0];
    for (const id of ['aewon', 'rxhundo', 'instacks', 'zero12']) give(g, p, id);
    expect(autoFill(p)).toBe(3);
    const spare = p.units.find((u) => u.bench !== null)!;
    expect(moveUnit(p, spare.uid, { cell: 0 })).toBe('full');
    const on = boardUnits(p)[0];
    const cell = on.cell!;
    expect(moveUnit(p, spare.uid, { cell })).toBe('ok');
    expect(on.cell).toBeNull();
    expect(on.bench).not.toBeNull();
    expect(moveUnit(p, spare.uid, { cell: 5 })).toBe('invalid');
  });

  it('auto-fills with new cameras first, then duplicates', () => {
    const g = newGame(3, 'program');
    const p = g.players[0];
    for (const id of ['aewon', 'aewon', 'rxhundo']) give(g, p, id);
    expect(autoFill(p)).toBe(3);
    p.units.forEach((u) => moveUnit(p, u.uid, { bench: p.units.indexOf(u) }));
    p.level = 2;
    autoFill(p);
    expect(boardUnits(p).map((u) => u.id).sort()).toEqual(['aewon', 'rxhundo']);
  });

  it('returns kit and copies to the right places on sale', () => {
    const g = newGame(4, 'program');
    const p = g.players[0];
    for (let i = 0; i < 3; i++) give(g, p, 'komoodo');
    p.kitOffers.push(['tele', 'grip', 'strap']);
    expect(takeKit(p, 0)).toBe('tele');
    equip(p, 0, p.units[0].uid);
    p.gold = 0;
    expect(sell(g, p, p.units[0].uid)).toBe(5);
    expect(p.kit).toEqual(['tele']);
    expect(poolTotal(g, 'komoodo')).toBe(POOL_SIZE[2]);
  });

  it('caps interest and carries xp over levels', () => {
    expect([0, 9, 10, 49, 50, 99].map((n) => interest(n))).toEqual([0, 0, 1, 4, 5, 5]);
    const p = newGame(5, 'program').players[0];
    addXp(p, 17);
    expect([p.level, p.xp]).toEqual([5, 1]);
  });

  it('only deals costs the level allows', () => {
    const g = newGame(6, 'program');
    const p = g.players[0];
    for (let i = 0; i < 60; i++) {
      fillShop(g, p);
      for (const id of p.shop) expect(unitDef(id!).cost).toBeLessThanOrEqual(2);
    }
  });
});

describe('a whole run', () => {
  it.each(['auto', 'program', 'manual'] as const)('has a camera on every table from the first battle on (%s)', (mode) => {
    const bare: string[] = [];
    for (let seed = 1; seed <= 250; seed++) {
      const g = newGame(seed * 7919, mode);
      beginBattles(g);
      for (const p of g.players) if (!p.human && !boardUnits(p).length) bare.push(`${p.name} in run ${g.seed}`);
    }
    expect(bare).toEqual([]);
  });

  it.each([11, 12, 13])('plays seed %i to a finish without breaking the pool', (seed) => {
    const g = newGame(seed, 'program', 'x', true);
    while (g.phase !== 'over') {
      resolveRound(g, beginBattles(g));
      expect(g.round).toBeLessThan(45);
      for (const p of alivePlayers(g)) {
        expect(boardUnits(p).length).toBeLessThanOrEqual(teamSize(p));
        expect(p.gold).toBeGreaterThanOrEqual(0);
        const spots = p.units.map((u) => (u.cell !== null ? `c${u.cell}` : `b${u.bench}`));
        expect(new Set(spots).size).toBe(spots.length);
      }
      for (const u of UNITS) expect(poolTotal(g, u.id), `${u.id} in round ${g.round}`).toBe(POOL_SIZE[u.cost]);
    }
    expect(g.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('survives a save and load mid-run', () => {
    const a = newGame(21, 'program', 'x', true);
    for (let i = 0; i < 4; i++) resolveRound(a, beginBattles(a));
    const b: Game = JSON.parse(JSON.stringify(a));
    for (let i = 0; i < 3; i++) {
      resolveRound(a, beginBattles(a));
      resolveRound(b, beginBattles(b));
    }
    expect(b).toEqual(a);
  });
});

/** Play the human's side of a round without buying anything: choose the first of whatever is offered. */
function choose(g: Game) {
  const p = g.players[0];
  while (p.kitOffers.length) takeKit(p, 0);
  while (p.perkOffers.length) takePerk(g, p, 0);
  while (p.copyOffers.length) takeCopy(g, p, 0);
  if (g.assignmentOffer) takeAssignment(g, 0);
  if (g.market) { pickMarket(g, p, g.market.items.findIndex((x) => x.by === null)); g.market = null; }
}

describe('data that belongs together', () => {
  it('points recipes, pairs, rivals and perks at things that exist', () => {
    const ids = ITEMS.map((i) => i.id);
    for (const i of PRO_ITEMS) {
      for (const f of i.from!) expect(ids, i.id).toContain(f);
      expect(recipe(i.from![1], i.from![0])).toBe(i.id);
    }
    expect(new Set(PRO_ITEMS.map((i) => [...i.from!].sort().join())).size).toBe(PRO_ITEMS.length);
    for (const p of PAIRS) for (const id of [p.a, p.b]) expect(unitDef(id).id).toBe(id);
    for (const r of RIVALS) expect(unitDef(r.avatar).id).toBe(r.avatar);
    for (const t of TEAMS) {
      expect(new Set(t.units).size, t.id).toBe(t.units.length);
      for (const id of t.units) expect(unitDef(id).id).toBe(id);
    }
    for (const list of [PERKS, ASSIGNMENTS, PAIRS, RIVALS, TEAMS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
});

describe('kit that combines', () => {
  it('joins two pieces into one and hands both back as one', () => {
    const g = newGame(7, 'program');
    const p = g.players[0];
    give(g, p, 'aewon');
    p.kit.push('grip', 'tele', 'nifty', 'strap');
    const { uid } = p.units[0];
    for (let i = 0; i < 4; i++) expect(equip(p, 0, uid)).toBe(true);
    // Grip and nifty make a motor winder, which frees a place for the strap.
    expect(p.units[0].items).toEqual(['motorwinder', 'tele', 'strap']);
    p.kit.push('cloth');
    expect(equip(p, 0, uid)).toBe(false);
    p.kit.push('nifty');
    expect(equip(p, 1, uid)).toBe(true);
    expect(p.units[0].items).toEqual(['motorwinder', 'cineprime', 'strap']);
    sell(g, p, uid);
    expect(p.kit).toEqual(['cloth', 'motorwinder', 'cineprime', 'strap']);
  });

  it('never loses a piece when three cameras become one', () => {
    const g = newGame(8, 'program');
    const p = g.players[0];
    const loads = [['tripod', 'speedlight'], ['cloth', 'tele', 'uvfilter'], ['grip']];
    for (const items of loads) {
      if (items === loads[2]) p.units.forEach((u, i) => (u.items = [...loads[i]]));
      give(g, p, 'eff3');
    }
    const [u] = p.units;
    expect(u.star).toBe(2);
    expect(u.items).toEqual(['sandbag', 'beautydish', 'uvfilter']);
    expect(p.kit).toEqual([]);
  });
});

describe('perks and assignments', () => {
  it('widens the team, the table and the interest cap', () => {
    const g = newGame(9, 'program');
    const p = g.players[0];
    p.perkOffers.push(['wide'], ['bulk'], ['savings'], ['freeroll'], ['kitbag']);
    for (let i = 0; i < 5; i++) takePerk(g, p, 0);
    expect(teamSize(p)).toBe(p.level + 1);
    expect(p.shop).toHaveLength(6);
    expect(p.kit).toHaveLength(2);
    p.gold = 100;
    expect(income(g, p).interest).toBe(8);
    expect(rerollCost(g, p)).toBe(0);
    reroll(g, p);
    reroll(g, p);
    expect([p.gold, rerollCost(g, p)]).toEqual([100, 2]);
    g.assignmentOffer = ['budget'];
    takeAssignment(g, 0);
    expect(rerollCost(g, p)).toBe(1);
    // Two from the bulk order, less one for the budget.
    expect(income(g, p).extra).toBe(1);
  });

  it('improves a perk in place, and says in a few words what each one does', () => {
    for (const d of PERKS) {
      expect(d.short.length, d.id).toBeLessThanOrEqual(34);
      expect(PERK_BY_ID[improved(d.id)].name).toBe(`${d.name} Mark II`);
      expect(PERK_BY_ID[improved(d.id)].text, d.id).not.toBe(d.text);
    }
    const g = newGame(9, 'program');
    const p = g.players[0];
    p.perkOffers.push(['savings'], [improved('savings')], ['wide'], [improved('wide')]);
    const seen: unknown[] = [];
    for (let i = 0; i < 2; i++) { takePerk(g, p, 0); seen.push(saving(g, p)); }
    expect(seen).toEqual([{ every: 5, cap: 8 }, { every: 4, cap: 12 }]);
    takePerk(g, p, 0);
    takePerk(g, p, 0);
    expect(teamSize(p)).toBe(p.level + 2);
    expect(p.perks).toEqual([improved('savings'), improved('wide')]);
  });

  it('offers something new and an improvement from the second time on', () => {
    const g = newGame(12, 'program');
    const p = g.players[0];
    while (g.round < 9) {
      p.hp = 100;
      if (g.round === 9 || p.perkOffers.length === 0 || p.perks.length === 0) choose(g);
      resolveRound(g, beginBattles(g));
    }
    const [offer] = p.perkOffers;
    expect(offer).toHaveLength(4);
    expect(offer.filter((id) => perkBase(id) !== id)).toEqual([improved(p.perks[0])]);
  });

  it('swaps one perk for two, once', () => {
    const g = newGame(9, 'program');
    const p = g.players[0];
    expect(canTrade(p)).toBe(false);
    p.perkOffers.push(['wide']);
    takePerk(g, p, 0);
    p.perkOffers.push(['hero', 'party', improved('wide')]);
    const size = teamSize(p);
    expect(tradePerk(g, p, 'wide')).toBe(true);
    expect(teamSize(p)).toBe(size - 1);
    expect(p.perkOffers).toEqual([['hero', 'party'], ['hero', 'party']]);
    expect(tradePerk(g, p, 'wide')).toBe(false);
  });

  it('sets aside the copies it offers', () => {
    const g = newGame(13, 'program');
    const p = g.players[0];
    give(g, p, 'aewon');
    const before = [copiesLeft(g, p, 'aewon'), copiesLeft(g, p, 'eff3')];
    g.pool.aewon--;
    g.pool.eff3--;
    p.copyOffers.push(['aewon', 'eff3']);
    expect(takeCopy(g, p, 0)!.id).toBe('aewon');
    expect([copiesLeft(g, p, 'aewon'), copiesLeft(g, p, 'eff3')]).toEqual([before[0] - 1, before[1]]);
  });

  it('counts borrowed traits', () => {
    const g = newGame(9, 'program');
    const p = g.players[0];
    p.level = 5;
    for (const id of ['alfa7', 'rxhundo']) give(g, p, id);
    autoFill(p);
    const compact = () => income(g, p) && boardOf(p) && g.players[0].units.length;
    expect(compact()).toBe(2);
    p.perks.push('crop');
    expect(new Set(boardOf(p).perks)).toEqual(new Set(['crop']));
  });

  it('puts surplus cameras back in the case when an assignment ends', () => {
    const g = newGame(10, 'program');
    const p = g.players[0];
    for (const id of ['aewon', 'rxhundo', 'instacks', 'zero12']) give(g, p, id);
    g.assignmentOffer = ['wedding'];
    takeAssignment(g, 0);
    expect(autoFill(p)).toBe(4);
    p.extra = 0;
    beginBattles(g);
    expect(boardUnits(p)).toHaveLength(3);
  });

  it('always leaves a way on when the case is full as well', () => {
    const g = newGame(10, 'program');
    const p = g.players[0];
    const ids = UNITS.filter((u) => u.cost <= 2).map((u) => u.id);
    g.assignmentOffer = ['wedding'];
    takeAssignment(g, 0);
    for (const id of ids.slice(0, 4)) give(g, p, id);
    autoFill(p);
    for (const id of ids.slice(4, 13)) give(g, p, id);
    p.extra = 0;
    expect(freeBench(p)).toBeNull();
    const cheapest = surplus(p);
    expect(cheapest).toHaveLength(1);
    sell(g, p, cheapest[0].uid);
    expect(surplus(p)).toEqual([]);
    p.extra = 1;
    autoFill(p);
    p.extra = 0;
    beginBattles(g);
    expect(boardUnits(p)).toHaveLength(teamSize(p));
  });
});

describe('marks on the table', () => {
  it('stay on the home half, never share a cell, and only change with the paper', () => {
    for (let seed = 1; seed < 60; seed++) {
      expect(featuresFor({ seed }, 3)).toEqual([]);
      for (let round = 4; round < 30; round++) {
        const f = featuresFor({ seed }, round);
        expect(new Set(f.map((x) => x.cell)).size).toBe(f.length);
        for (const x of f) expect(isHomeCell(x.cell)).toBe(true);
        if ((round - 1) % 3) expect(f).toEqual(featuresFor({ seed }, round - 1));
      }
    }
  });
});

describe('undo', () => {
  it('puts a sold camera, its kit and the money back', () => {
    const g = newGame(12, 'program');
    const p = g.players[0];
    give(g, p, 'eff3');
    p.units[0].items = ['grip'];
    const before = JSON.stringify([p, g.pool]);
    const u = remember(g, p);
    sell(g, p, p.units[0].uid);
    undo(g, p, u);
    expect(JSON.stringify([p, g.pool])).toBe(before);
  });
});

describe('special rounds', () => {
  it('sends everyone against the wild, then shares out a flea market', () => {
    const g = newGame(31, 'auto');
    const p = g.players[0];
    let markets = 0;
    let wild = 0;
    while (g.phase !== 'over' && g.round < 12) {
      p.hp = 100;
      for (const q of g.players) if (q !== p) q.hp = 60;
      choose(g);
      const battles = beginBattles(g);
      if (wildRound(g, g.round)) {
        wild++;
        expect(battles).toHaveLength(8);
        expect(battles.every((b) => b.pair.away === -1)).toBe(true);
      }
      const { round } = g;
      resolveRound(g, battles);
      if (marketAfter(g, round)) {
        markets++;
        expect(g.market!.items).toHaveLength(9);
        // The human had the most health, so everyone else has already chosen.
        expect(g.market!.order).toEqual([0]);
        expect(g.market!.items.filter((x) => x.by === null)).toHaveLength(2);
      }
      if (wildRound(g, round)) expect(g.lastResults.every((r) => r.foeId === -1)).toBe(true);
    }
    expect([markets, wild]).toEqual([2, 2]);
    expect(g.log).toHaveLength(11);
  });

  it('brings three different bosses in a run that seeks them out, in an order that varies', () => {
    const firsts = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const wild = Object.keys(FULL.wild).map(Number);
      const seen = wild.map((r) => wildRound({ seed }, r)!);
      expect(new Set(seen.filter(isBoss)).size).toBe(3);
      firsts.add(seen.find(isBoss)!);
      for (let r = 1; r <= 30; r++) expect(Boolean(wildRound({ seed }, r))).toBe(wild.includes(r));
    }
    expect(firsts.size).toBe(4);
  });

  it('forks: a boss or one of two easier ways, and the run goes where it was sent', () => {
    for (let seed = 1; seed < 30; seed++) {
      const g = newGame(seed, 'program');
      g.round = 9;
      const ways = waysOn(g, 10);
      expect(new Set(ways).size).toBe(3);
      expect(ways.filter(isBoss)).toHaveLength(1);
      expect(takeWay(g, 0)).toBeNull();
      for (const [i, way] of ways.entries()) {
        g.fork = { round: 10, ways };
        expect(takeWay(g, i)).toBe(way);
        expect(g.fork).toBeNull();
        expect(wildRound(g, 10)).toBe(way === 'market' ? null : way);
        expect(marketAfter(g, 9)).toBe(way === 'market');
        // The other fork, and the boss at the end, stay as they were.
        expect(isBoss(wildRound(g, 20))).toBe(true);
      }
    }
  });

  it('asks which way to go before each fork, and only the human', () => {
    const g = newGame(31, 'auto');
    const asked: number[] = [];
    while (g.phase !== 'over' && g.round < 17) {
      g.players[0].hp = 100;
      if (g.fork) asked.push(g.fork.round);
      takeWay(g, 1);
      choose(g);
      resolveRound(g, beginBattles(g));
    }
    expect(asked).toEqual([10, 16]);
  });

  it('keeps the last battle, and it plays out the same again', () => {
    const g = newGame(35, 'program');
    choose(g);
    const [mine] = beginBattles(g);
    resolveRound(g, [mine]);
    const again = combatOf(JSON.parse(JSON.stringify(g.last))).finish();
    expect([again.winner, again.time]).toEqual([mine.combat.winner, mine.combat.time]);
  });

  it('makes rivals wary of what beat them', () => {
    const g = newGame(36, 'manual');
    const p = g.players[0];
    p.level = 6;
    for (const id of ['queue2', 'x100vee', 'emm6', 'instacks']) give(g, p, id);
    autoFill(p);
    lookAround(g);
    expect(g.players.slice(1).some((q) => q.wary === 'leap')).toBe(true);
    const relaxed = newGame(36, 'auto');
    lookAround(relaxed);
    expect(relaxed.players.every((q) => !q.wary)).toBe(true);
  });

  it('lets you see your next opponent, and then sends exactly them', () => {
    const g = newGame(32, 'program');
    for (let i = 0; i < 5; i++) {
      g.players[0].hp = 100;
      choose(g);
      const next = JSON.stringify(g.next);
      expect(JSON.stringify(beginBattles(g).map((b) => b.pair))).toBe(next);
      resolveRound(g, g.next.map((pair) => ({ pair, combat: beginBattles(g).find((b) => b.pair === pair)!.combat })));
    }
  });
});

describe('after the end', () => {
  it('lets the lobby finish while you watch', () => {
    const g = newGame(33, 'program');
    g.players[0].hp = 1;
    while (g.phase !== 'over') { choose(g); resolveRound(g, beginBattles(g)); }
    const place = g.players[0].place!;
    expect(place).toBeGreaterThan(1);
    keepWatching(g);
    for (let i = 0; i < 60 && (g.phase as string) !== 'over'; i++) resolveRound(g, beginBattles(g));
    expect(g.phase).toBe('over');
    expect(g.players[0].place).toBe(place);
    expect(g.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('brings beaten teams back stronger in endless mode until you fall', () => {
    const g = newGame(34, 'auto');
    const p = g.players[0];
    for (let i = 0; i < 6; i++) { p.hp = 100; choose(g); resolveRound(g, beginBattles(g)); }
    for (const q of g.players) if (q !== p) { q.hp = 0; q.place = 2; }
    p.place = 1;
    startEndless(g);
    expect(g.endless).toBe(1);
    for (let i = 0; i < 60 && (g.phase as string) !== 'over'; i++) {
      choose(g);
      const b = beginBattles(g);
      expect(b).toHaveLength(1);
      expect(b[0].pair.away).toBeGreaterThan(0);
      resolveRound(g, b);
    }
    expect(g.phase).toBe('over');
    expect(p.place).toBe(1);
    expect(g.endless).toBeGreaterThan(1);
  });
});

describe('ways to play', () => {
  it('makes the harder tiers harder', () => {
    const [a, b] = [newGame(40, 'manual'), newGame(40, 'manual', 'You', false, { push: 5 })];
    expect(b.players[1].gold).toBe(a.players[1].gold + 6);
    expect(b.players[0].hp).toBe(80);
    b.players[0].gold = 90;
    expect(income(b, b.players[0]).interest).toBe(3);
  });

  it('always seats a nemesis, once', () => {
    for (let s = 0; s < 20; s++) {
      const g = newGame(s, 'program', 'You', false, { nemesis: 'gus' });
      expect(g.players.filter((p) => p.rival === 'gus').map((p) => p.id)).toEqual([g.nemesis]);
    }
  });

  it('replays a friend, board by board, without touching the pool', () => {
    const tape = [1, 2, 3].map((n) => ({ perks: [], units: Array.from({ length: n }, (_, i) => ({ id: 'zee9', star: 3 as const, items: ['grip'], cell: i })) }));
    const g = newGame(41, 'program', 'You', false, { friend: { name: 'Sam', tape } });
    const sam = g.players.find((p) => p.tape)!;
    for (let i = 0; i < 6; i++) {
      g.players[0].hp = 100;
      choose(g);
      const battles = beginBattles(g);
      expect(boardUnits(sam)).toHaveLength(Math.min(3, i + 1));
      resolveRound(g, battles);
    }
    expect(g.pool.zee9).toBe(POOL_SIZE[5]);
  });

  it('brings a run saved by the first version up to date', () => {
    const now = newGame(42, 'program');
    const strip = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
    const old = {
      ...strip(now, ['push', 'daily', 'pay', 'next', 'assignment', 'assignmentOffer', 'market', 'nemesis', 'endless', 'spectating', 'log', 'stats', 'tape']),
      version: 1, players: now.players.map((p) => strip(p, ['rival', 'perks', 'perkOffers', 'extra', 'freeRolls'])),
    };
    const g = upgradeSave(JSON.parse(JSON.stringify(old)))!;
    expect(g.players.map((p) => p.rival)).toEqual(now.players.map((p) => p.rival));
    resolveRound(g, beginBattles(g));
    expect(g.round).toBe(2);
    const second = upgradeSave(JSON.parse(JSON.stringify({ ...strip(now, ['last', 'goal']), version: 2, players: now.players.map((p) => strip(p, ['copyOffers', 'wary'])) })))!;
    expect([second.last, second.goal, second.players[0].copyOffers]).toEqual([null, null, []]);
    choose(second);
    resolveRound(second, beginBattles(second));
    expect(second.round).toBe(2);
    expect(upgradeSave({ version: 99 })).toBeNull();
    expect(upgradeSave(null)).toBeNull();
  });
});
