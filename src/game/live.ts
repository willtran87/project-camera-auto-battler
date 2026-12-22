/**
 * A table shared by several people, each at their own screen.
 *
 * Nobody is in charge. Everyone holds the same game, shops on their own copy, and hands in their team when they are
 * done. With the same teams in hand, every screen works out the same battles, the same rivals' shopping and the same
 * next round. Whatever happened locally in between, such as new slides, leaves no trace beyond the team itself.
 */
import { ITEM_BY_ID } from '../data/items';
import { PERK_BY_ID, ASSIGNMENT_BY_ID } from '../data/choices';
import { UNIT_BY_ID } from '../data/units';
import { isHomeCell } from '../sim/hex';
import { BENCH_SIZE, MAX_LEVEL, copiesIn, refreshSizes, stock } from './state';
import { MAX_ITEMS } from '../data/items';
import type { Game, OwnedUnit, Player } from './state';

/** What a player hands in: everything about them that they decide themselves. */
export type Move = Pick<Player, 'gold' | 'xp' | 'level' | 'units' | 'shop' | 'locked' | 'kit' | 'kitOffers' | 'perks' | 'perkOffers' | 'copyOffers' | 'freeRolls'>;

/** This many rounds without a word, and a rival takes over the seat. */
export const PATIENCE = 2;

export function moveOf(p: Player): Move {
  const { gold, xp, level, units, shop, locked, kit, kitOffers, perks, perkOffers, copyOffers, freeRolls } = p;
  return { gold, xp, level, units, shop, locked, kit, kitOffers, perks, perkOffers, copyOffers, freeRolls };
}

const whole = (n: unknown, from: number, to: number): n is number => Number.isInteger(n) && (n as number) >= from && (n as number) <= to;
const listOf = (l: unknown, most: number, ok: (x: string) => boolean): l is string[] => Array.isArray(l) && l.length <= most && l.every((x) => typeof x === 'string' && ok(x));
const offers = (l: unknown, ok: (x: string) => boolean): l is string[][] => Array.isArray(l) && l.length <= 12 && l.every((o) => listOf(o, 6, ok));
const has = (map: Record<string, unknown>) => (x: string) => Object.hasOwn(map, x);

/** Read what somebody else's screen sent. Null if it can't be a team in this game. */
export function readMove(raw: unknown): Move | null {
  const m = raw as Move | null;
  if (!m || typeof m !== 'object') return null;
  const ok = whole(m.gold, 0, 999) && whole(m.xp, 0, 999) && whole(m.level, 1, MAX_LEVEL) && whole(m.freeRolls, 0, 99) && typeof m.locked === 'boolean'
    && Array.isArray(m.shop) && m.shop.length <= 8 && m.shop.every((x) => x === null || (typeof x === 'string' && has(UNIT_BY_ID)(x)))
    && listOf(m.kit, 60, has(ITEM_BY_ID)) && offers(m.kitOffers, has(ITEM_BY_ID))
    && listOf(m.perks, 12, has(PERK_BY_ID)) && offers(m.perkOffers, has(PERK_BY_ID)) && offers(m.copyOffers, has(UNIT_BY_ID))
    && Array.isArray(m.units) && m.units.length <= BENCH_SIZE + 24;
  if (!ok) return null;
  const spots = new Set<string>();
  const units: OwnedUnit[] = [];
  for (const u of m.units) {
    const spot = u.cell === null ? `b${u.bench}` : `c${u.cell}`;
    const fine = typeof u.id === 'string' && has(UNIT_BY_ID)(u.id) && UNIT_BY_ID[u.id].brand !== null && whole(u.star, 1, 3) && listOf(u.items, MAX_ITEMS, has(ITEM_BY_ID)) && !spots.has(spot)
      && (u.cell === null ? whole(u.bench, 0, BENCH_SIZE - 1) : u.bench === null && whole(u.cell, 0, 99) && isHomeCell(u.cell));
    if (!fine) return null;
    spots.add(spot);
    units.push({ uid: 0, id: u.id, star: u.star, items: [...u.items], cell: u.cell, bench: u.bench });
  }
  const { gold, xp, level, shop, locked, kit, kitOffers, perks, perkOffers, copyOffers, freeRolls } = m;
  return { gold, xp, level, units, shop: [...shop], locked, kit: [...kit], kitOffers: kitOffers.map((o) => [...o]), perks: [...perks], perkOffers: perkOffers.map((o) => [...o]), copyOffers: copyOffers.map((o) => [...o]), freeRolls };
}

const mix = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) | 0;
};

/** Keep what I have now, in case my own team never reaches the others. */
export function markStart(g: Game) {
  if (!g.live) return;
  const me = g.players.find((p) => p.human);
  g.live.base = me ? JSON.stringify(moveOf(me)) : null;
  // Whatever I buy gets a number that nobody else uses.
  g.nextUid = 1e6;
}

/** Put everyone's teams on the table, and forget all that only happened on this screen. `moves` goes by seat. */
export function takeMoves(g: Game, moves: readonly unknown[]) {
  const live = g.live!;
  for (let seat = 0; seat < live.seats; seat++) {
    const p = g.players[seat];
    if (p.place !== null || !(p.human || p.guest)) continue;
    const m = readMove(moves[seat]);
    if (m) {
      Object.assign(p, m);
      live.missed[seat] = 0;
      continue;
    }
    // The others never saw what I did, so for this round it didn't happen.
    if (p.human && live.base) Object.assign(p, JSON.parse(live.base));
    live.missed[seat]++;
    if (live.missed[seat] < PATIENCE) continue;
    p.guest = false;
    // On all the other screens a rival has my seat now.
    if (p.human) live.lost = true;
  }
  // A perk that somebody chose at their own screen can make room for one more.
  refreshSizes(g);
  g.rng = mix(g.seed, g.round);
  g.pool = stock(g.seed, g.twist);
  let uid = 0;
  for (const p of g.players) {
    if (p.place !== null) continue;
    for (const id of p.shop) if (id) g.pool[id]--;
    for (const u of p.units) {
      g.pool[u.id] -= copiesIn(u.star);
      u.uid = ++uid;
    }
  }
  // Two people can have taken the last one at the same moment.
  for (const id of Object.keys(g.pool)) g.pool[id] = Math.max(0, g.pool[id]);
  g.nextUid = uid + 1;
}

/** A number that is the same on every screen, as long as everyone is looking at the same game. */
export function fingerprint(g: Game): number {
  const seen = JSON.stringify([g.round, g.assignment && ASSIGNMENT_BY_ID[g.assignment] ? g.assignment : null, g.route, g.players.map((p) => [p.hp, p.place, p.streak, p.level, p.gold, p.units.map((u) => [u.id, u.star, u.items, u.cell, u.bench]), p.perks, p.extra])]);
  let h = 2166136261;
  for (let i = 0; i < seen.length; i++) h = Math.imul(h ^ seen.charCodeAt(i), 16777619);
  return h >>> 0;
}
