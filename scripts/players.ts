/**
 * People to test the balance against. Each plays by the player's own rules, through the same functions
 * as the interface, and only with what a player can see.
 */
import { PERK_BY_ID, perkBase } from '../src/data/choices';
import { TEAMS, TEAM_BY_ID } from '../src/data/teams';
import { unitDef } from '../src/data/units';
import { chooseFor, pickMarket, playShop } from '../src/game/ai';
import {
  XP_COST, benchUnits, boardUnits, buy, buyXp, canBuy, combo, equip, freeBench, reroll, rerollCost, sell, suggestCell, takeAssignment, takeCopy, takeKit, takePerk, takeWay, teamSize,
} from '../src/game/state';
import type { Game, OwnedUnit, Player } from '../src/game/state';

export interface Style {
  name: string;
  /** Suggested team to follow. */
  team?: string;
  /** Gold to keep back for interest once the run is under way. */
  keep: number;
  /** Goes for a new lot of slides while gold allows. */
  rolls: number;
  /** Rounds behind the usual levels. */
  lag: number;
  /** Buys whatever looks nice, and leaves cameras wherever they land. */
  careless?: boolean;
  /** Plays exactly as a rival would. */
  rival?: boolean;
}

export const PLAYERS: Style[] = [
  { name: 'first time', keep: 0, rolls: 0, lag: 3, careless: true },
  { name: 'casual', keep: 0, rolls: 1, lag: 1 },
  { name: 'saver', keep: 50, rolls: 0, lag: 0 },
  { name: 'like a rival', keep: 0, rolls: 0, lag: 0, rival: true },
  ...TEAMS.map((t) => ({ name: `team ${t.id}`, team: t.id, keep: 30, rolls: 2, lag: 0 })),
];

const LEVELS: [number, number][] = [[1, 3], [2, 4], [5, 5], [7, 6], [10, 7], [14, 8], [18, 9]];
const levelBy = (round: number) => LEVELS.filter(([r]) => round >= r).at(-1)![1];
const strength = (u: OwnedUnit) => unitDef(u.id).cost * [1, 2.2, 5][u.star - 1] + u.items.length;

export function takeTurn(g: Game, p: Player, s: Style) {
  if (g.assignmentOffer) takeAssignment(g, 0);
  if (g.fork) takeWay(g, (g.seed + g.round) % g.fork.ways.length);
  while (g.market?.order.length) {
    const free = g.market.items.map((x, i) => ({ ...x, i })).filter((x) => x.by === null);
    const want = free.sort((a, b) => wish(p, s, b.id) - wish(p, s, a.id))[0];
    pickMarket(g, p, want.i);
  }
  g.market = null;
  if (s.rival) {
    chooseFor(g, p);
    return playShop(g, p);
  }
  while (p.kitOffers.length) takeKit(p, 0);
  while (p.copyOffers.length) takeCopy(g, p, 0);
  while (p.perkOffers.length) {
    // A trait perk is only any good with cameras to use it, which anyone can see.
    const some = (id: string) => { const also = PERK_BY_ID[id].also; return !also || p.units.filter((u) => unitDef(u.id).classes.includes(also[0] as never)).length > 1; };
    const offer = p.perkOffers[0];
    const i = offer.findIndex((id) => perkBase(id) !== id || some(id));
    takePerk(g, p, Math.max(0, i));
  }

  shopFor(g, p, s);
  const goal = levelBy(Math.max(1, g.round - s.lag));
  const keep = p.hp < 35 || g.round < 5 ? 0 : Math.min(s.keep, (g.round - 4) * 10);
  while (p.level < goal && p.gold - XP_COST >= keep && buyXp(p));
  for (let n = p.hp < 35 ? 6 : s.rolls; rerollCost(g, p) === 0 || (n > 0 && p.gold - rerollCost(g, p) >= keep + 2); n--) {
    if (!reroll(g, p)) break;
    shopFor(g, p, s);
  }
  setOut(p, s);
  while (p.kit.length) {
    const to = boardUnits(p).filter((u) => u.items.length < 3 || combo(u.items, p.kit[0])).sort((a, b) => strength(b) - strength(a))[0];
    if (to && equip(p, 0, to.uid)) continue;
    // The strongest already is that kind of camera, or is full.
    if (!boardUnits(p).some((u) => equip(p, 0, u.uid))) break;
  }
}

/** How much this player wants a camera. */
function wish(p: Player, s: Style, id: string): number {
  const copies = p.units.filter((u) => u.id === id && u.star < 3).length;
  if (s.careless) return unitDef(id).cost + copies * 0.5;
  const team = s.team && TEAM_BY_ID[s.team].units;
  const short = p.units.length < p.level ? 3 : 0;
  if (team) return (team.includes(id) ? 6 : 0) + copies * 2 + short + unitDef(id).cost * 0.2;
  // Everyone else goes by copies and shared traits.
  const mine = new Set(p.units.flatMap((u) => { const d = unitDef(u.id); return [d.brand, ...d.classes]; }));
  const d = unitDef(id);
  return copies * 3 + [d.brand, ...d.classes].filter((t) => mine.has(t)).length * 1.5 + short + d.cost * 0.3;
}

function shopFor(g: Game, p: Player, s: Style) {
  const order = p.shop.map((id, slot) => ({ id, slot })).filter((x) => x.id).sort((a, b) => wish(p, s, b.id!) - wish(p, s, a.id!));
  for (const { id, slot } of order) {
    if (wish(p, s, id!) < 3) continue;
    if (canBuy(p, slot) === 'bench') {
      const worst = benchUnits(p).sort((a, b) => wish(p, s, a.id) + strength(a) - wish(p, s, b.id) - strength(b))[0];
      if (!worst || s.careless || wish(p, s, worst.id) >= wish(p, s, id!)) continue;
      sell(g, p, worst.uid);
    }
    buy(g, p, slot);
  }
}

function setOut(p: Player, s: Style) {
  if (s.careless) {
    // Only fills gaps, wherever there is room.
    for (const u of benchUnits(p)) {
      if (boardUnits(p).length >= teamSize(p)) break;
      const cell = [19, 10, 26, 2, 33, 17, 8, 25, 34, 1, 0, 9].find((c) => !p.units.some((x) => x.cell === c));
      if (cell === undefined) break;
      Object.assign(u, { cell, bench: null });
    }
    return;
  }
  const team = s.team ? TEAM_BY_ID[s.team].units : [];
  const worth = (u: OwnedUnit) => strength(u) + (team.includes(u.id) ? 4 : 0);
  const best: OwnedUnit[] = [];
  for (const u of [...p.units].sort((a, b) => worth(b) - worth(a))) if (best.length < teamSize(p) && !best.some((x) => x.id === u.id)) best.push(u);
  for (const u of p.units) Object.assign(u, { cell: null, bench: null });
  for (const u of best.sort((a, b) => unitDef(a.id).range - unitDef(b.id).range)) u.cell = suggestCell(p, u.id);
  for (const u of p.units) if (u.cell === null) u.bench = freeBench(p);
}
