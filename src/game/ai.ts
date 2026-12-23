/** Rival photographers. They play by exactly the same rules as the human, through the same functions. */
import { TRAITS, traitIds, traitsOf } from '../data/traits';
import { PERK_BY_ID, perkBase, perkRank } from '../data/choices';
import { RIVAL_BY_ID } from '../data/rivals';
import type { TraitId } from '../data/types';
import { UNITS, unitDef } from '../data/units';
import { ITEMS, ITEM_BY_ID, MAX_ITEMS } from '../data/items';
import { CELLS, cellOf, colOf, dist, isHomeCell, rowOf } from '../sim/hex';
import { Rng } from '../sim/rng';
import { featuresFor, pace } from './schedule';
import {
  BENCH_SIZE, XP_COST, alivePlayers, benchUnits, boardUnits, buy, buyXp, canBuy, combo, equip, freeBench, giveUnit, kitTrouble, reroll, rerollCost, sell,
  suggestCell, takeCopy, takeKit, takePerk, teamSize, isPerson } from './state';
import type { Game, Mode, OwnedUnit, Player, Wary } from './state';

interface Skill {
  /** Random wobble added to buying decisions. */
  noise: number;
  /** Rolls allowed per round when things are going fine. */
  rolls: number;
  /** Rounds behind the ideal levelling curve. */
  lag: number;
  /** Extra gold every third round. */
  allowance: number;
  /**
   * How well each seat plays, so that a lobby has people to beat early and people to fear late. Regulars are
   * dealt to seats at random, and the last seat is where a nemesis sits.
   */
  form: number[];
}

export const SKILL: Record<Mode, Skill> = {
  auto: { noise: 16, rolls: 0, lag: 8, allowance: 0, form: [0, -4, -3, -3, -2, -2, -1, 0] },
  program: { noise: 4, rolls: 1, lag: 2, allowance: 0, form: [0, -4, -3, -2, -1, 0, 1, 2] },
  manual: { noise: 0, rolls: 2, lag: 0, allowance: 3, form: [0, -3, -2, -1, 0, 0, 1, 1] },
};

/** What one step of form is worth: rounds behind the levelling curve, and random wobble. */
const STEP = { lag: 2, noise: 4 };
export const formOf = (g: Game, p: Player) => (p.human || p.tape ? 0 : SKILL[g.mode].form[p.id] ?? 0);

const LEVEL_BY_ROUND: [number, number][] = [[1, 3], [2, 4], [5, 5], [7, 6], [10, 7], [14, 8], [18, 9]];

const targetLevel = (round: number) => {
  let level = 3;
  for (const [r, l] of LEVEL_BY_ROUND) if (round >= r) level = l;
  return level;
};

const unitPower = (u: OwnedUnit) => {
  const cost = unitDef(u.id).cost;
  return (2.2 + cost * 1.1) * [1, 1.9, 3.8][u.star - 1] * (1 + u.items.length * 0.18);
};

function traitPower(ids: (string | OwnedUnit)[], liked: Set<TraitId>, perks: readonly string[]): number {
  let n = 0;
  for (const t of traitsOf(ids, perks)) {
    if (!t.level) continue;
    const need = TRAITS[t.id].levels[t.level - 1].need;
    n += need * 1.35 + (t.level > 1 ? 2 : 0) + (liked.has(t.id) ? 1.2 : 0);
  }
  return n;
}

const likes = (p: Player): Set<TraitId> => {
  return new Set<TraitId>(p.rival ? RIVAL_BY_ID[p.rival].likes : traitIds(p.avatar));
};

/** Pick the strongest team that fits, by greedy choice followed by swaps. */
function chooseTeam(p: Player): OwnedUnit[] {
  const liked = likes(p);
  const byPower = [...p.units].sort((a, b) => unitPower(b) - unitPower(a));
  const pool: OwnedUnit[] = [];
  for (const u of byPower) if (!pool.some((x) => x.id === u.id)) pool.push(u);
  const score = (team: OwnedUnit[]) => team.reduce((n, u) => n + unitPower(u), 0) + traitPower(team, liked, p.perks);

  const team: OwnedUnit[] = [];
  while (team.length < teamSize(p) && team.length < pool.length) {
    let best: OwnedUnit | null = null;
    let bestScore = -Infinity;
    for (const u of pool) {
      if (team.includes(u)) continue;
      const s = score([...team, u]);
      if (s > bestScore) { bestScore = s; best = u; }
    }
    team.push(best!);
  }
  for (let improved = true, guard = 0; improved && guard < 6; guard++) {
    improved = false;
    let current = score(team);
    for (let i = 0; i < team.length; i++) {
      for (const u of pool) {
        if (team.includes(u)) continue;
        const swap = [...team];
        swap[i] = u;
        const s = score(swap);
        if (s > current + 0.01) { team[i] = u; current = s; improved = true; }
      }
    }
  }
  return team;
}

function wantScore(p: Player, id: string, noise: number, jitter: number): number {
  const def = unitDef(id);
  const copies = p.units.filter((u) => u.id === id && u.star < 3).reduce((n, u) => n + (u.star === 1 ? 1 : 0.6), 0);
  const ids = boardUnits(p).map((u) => u.id);
  const liked = likes(p);
  let s = def.cost * 0.9;
  if (copies >= 2) s += 9;
  else if (copies >= 1) s += 4;
  if (!ids.includes(id)) s += (traitPower([...ids, id], liked, p.perks) - traitPower(ids, liked, p.perks)) * 0.9;
  if (liked.has(def.brand!)) s += 1.5;
  if (def.classes.some((c) => liked.has(c))) s += 1.2;
  if (p.units.length < p.level + 1) s += 5;
  return s + (jitter - 0.5) * noise * 2;
}

function clearBench(g: Game, p: Player) {
  const worth = (u: OwnedUnit) => {
    const copies = p.units.filter((x) => x.id === u.id && x.star === u.star).length;
    return unitPower(u) + (copies >= 2 ? 6 : 0) + (likes(p).has(unitDef(u.id).brand!) ? 1 : 0);
  };
  const bench = benchUnits(p).sort((a, b) => worth(a) - worth(b));
  if (bench.length) sell(g, p, bench[0].uid);
}

function goShopping(g: Game, p: Player, skill: Skill, jitter: () => number) {
  const order = p.shop.map((id, slot) => ({ id, slot, s: id ? wantScore(p, id, skill.noise, jitter()) : -1 })).sort((a, b) => b.s - a.s);
  for (const { id, slot } of order) {
    if (!id || wantScore(p, id, skill.noise, jitter()) < 5) continue;
    if (canBuy(p, slot) === 'bench') clearBench(g, p);
    buy(g, p, slot);
  }
  // However odd their taste, nobody turns up without a camera.
  for (const { id, slot } of order) if (id && !p.units.length) buy(g, p, slot);
}

/** Shuffle a camera or two onto the marks that suit them. */
function useMarks(g: Game, p: Player) {
  for (const { cell, kind } of featuresFor(g, g.round)) {
    const near = boardUnits(p).filter((u) => Math.abs(colOf(u.cell!) - colOf(cell)) <= 1);
    const worth = (u: OwnedUnit) => {
      const d = unitDef(u.id);
      return unitPower(u) + (kind === 'shade' ? (d.range <= 1 ? 6 : 0) : kind === 'light' ? (d.range > 1 ? 4 : 0) : d.atk / 12);
    };
    const best = near.sort((a, b) => worth(b) - worth(a))[0];
    if (!best || best.cell === cell) continue;
    const there = p.units.find((u) => u.cell === cell);
    if (there) there.cell = best.cell;
    best.cell = cell;
  }
}

function place(p: Player) {
  const team = chooseTeam(p);
  for (const u of p.units) { u.cell = null; u.bench = null; }
  // Melee first so the front row fills from the middle.
  for (const u of [...team].sort((a, b) => unitDef(a.id).range - unitDef(b.id).range)) u.cell = suggestCell(p, u.id);
  for (const u of p.units) if (u.cell === null) u.bench = freeBench(p);
}

// ------------------------------------------------------------------ keeping an eye on you

/** Cameras whose ability hits an area. */
const AREA = new Set(['six45', 'nikkonoss', 'wundx', 'karousel', 'mewtwo', 'komoodo', 'six7', 'eoz5dee', 'fxtree', 'maxx', 'geefx', 'seeem500', 'eyetoi', 'karmah', 'xpann', 'inspyre', 'twentybye', 'x2dee']);

/** What stands out about a team to someone who has to face it next. */
export function readTeam(units: readonly { id: string }[]): Wary | null {
  if (units.length < 3) return null;
  const ids = [...new Set(units.map((u) => u.id))];
  const share = (f: (id: string) => boolean) => ids.filter(f).length;
  if (share((id) => unitDef(id).classes.includes('rangefinder')) >= 2) return 'leap';
  if (share((id) => AREA.has(id)) >= 3) return 'splash';
  if (share((id) => unitDef(id).range >= 4) >= Math.max(3, ids.length / 2)) return 'reach';
  return null;
}

/** Rearrange a team that is already on the table against what is coming. */
export function brace(p: Player, wary: Wary) {
  const team = boardUnits(p);
  const at = new Map(team.map((u) => [u.cell!, u]));
  const move = (u: OwnedUnit, cell: number) => { at.delete(u.cell!); u.cell = cell; at.set(cell, u); };
  const free = Array.from({ length: CELLS }, (_, c) => c).filter(isHomeCell);
  if (wary === 'leap') {
    // One sturdy camera stays home, beside the most valuable one at the back.
    const near = team.filter((u) => unitDef(u.id).range <= 1).sort((a, b) => unitPower(b) - unitPower(a));
    const prize = team.filter((u) => unitDef(u.id).range > 1).sort((a, b) => unitPower(b) - unitPower(a))[0];
    if (near.length < 2 || !prize) return;
    const spot = free.filter((c) => !at.has(c) && colOf(c) <= 1).sort((a, b) => dist(a, prize.cell!) - dist(b, prize.cell!) || a - b)[0];
    if (spot !== undefined) move(near[1], spot);
  } else if (wary === 'splash') {
    // Stand apart, each as close to where it was as possible.
    for (const u of [...team].sort((a, b) => unitPower(b) - unitPower(a))) {
      const crowd = (c: number) => [...at].filter(([o, v]) => v !== u && dist(o, c) === 1).length;
      const cost = (c: number) => crowd(c) * 1.6 + dist(c, u.cell!) * 0.5 + Math.abs(colOf(c) - colOf(u.cell!)) * 1.2;
      const best = free.filter((c) => !at.has(c) || c === u.cell).sort((a, b) => cost(a) - cost(b) || a - b)[0];
      if (best !== u.cell) move(u, best);
    }
  } else {
    // Get there sooner.
    for (const u of [...team].sort((a, b) => colOf(b.cell!) - colOf(a.cell!))) {
      const ahead = cellOf(colOf(u.cell!) + 1, rowOf(u.cell!));
      if (colOf(u.cell!) < 3 && !at.has(ahead)) move(u, ahead);
    }
  }
}

/** Whoever meets a human next takes a look at their team first. */
export function lookAround(g: Game) {
  for (const p of g.players) p.wary = null;
  if (g.mode === 'auto' || g.endless) return;
  for (const { home, away, ghost } of g.next) {
    if (ghost) continue;
    // At a shared table either side can be a person.
    for (const [a, b] of [[home, away], [away, home]]) {
      const [me, foe] = [g.players[a], g.players[b]];
      if (me && foe && isPerson(me) && !isPerson(foe) && !foe.tape) foe.wary = readTeam(boardUnits(me));
    }
  }
}

/** Who would do most for the team with a piece that makes it something else, and how much. */
function bestFor(p: Player, item: string): { u: OwnedUnit; gain: number } | null {
  const team = boardUnits(p);
  const liked = likes(p);
  const now = traitPower(team, liked, p.perks);
  return team.filter((u) => !kitTrouble(p, u, item))
    .map((u) => ({ u, gain: traitPower(team.map((x) => (x === u ? { ...u, items: [...u.items, item] } : x)), liked, p.perks) - now }))
    .sort((a, b) => b.gain - a.gain || unitPower(b.u) - unitPower(a.u))[0] ?? null;
}

const TANKY = new Set(['mirrorbox', 'helmet', 'instantback', 'raincover', 'uvfilter', 'tripod', 'cloth', 'carbontripod', 'sandbag', 'housing', 'polariser', 'monopod']);

function useKit(p: Player) {
  while (p.kitOffers.length) {
    const offer = p.kitOffers[0];
    const tanky = p.kit.filter((k) => TANKY.has(k)).length;
    const turns = offer.findIndex((id) => ITEM_BY_ID[id].gives && (bestFor(p, id)?.gain ?? 0) > 2);
    const pick = offer.findIndex((id) => !ITEM_BY_ID[id].gives && TANKY.has(id) === tanky < 1);
    takeKit(p, turns >= 0 ? turns : Math.max(0, pick));
  }
  for (let i = p.kit.length - 1; i >= 0; i--) {
    if (ITEM_BY_ID[p.kit[i]].gives) {
      const best = bestFor(p, p.kit[i]);
      if (best) equip(p, i, best.u.uid);
      continue;
    }
    const wantsMelee = TANKY.has(p.kit[i]);
    const target = boardUnits(p)
      .filter((u) => u.items.length < MAX_ITEMS || combo(u.items, p.kit[i]))
      .sort((a, b) => {
        const fit = (u: OwnedUnit) => unitPower(u) + (unitDef(u.id).range <= 1 === wantsMelee ? 4 : 0) + (combo(u.items, p.kit[i]) ? 5 : 0);
        return fit(b) - fit(a);
      })[0];
    if (target) equip(p, i, target.uid);
  }
}

/** Settle everything a rival has been offered between rounds. */
export function chooseFor(g: Game, p: Player) {
  while (p.perkOffers.length) {
    const count = new Map(traitsOf(p.units.map((u) => u.id)).map((t) => [t.id, t.count]));
    const worth = (id: string, i: number) => {
      const also = PERK_BY_ID[id].also;
      const two = perkBase(id) !== id ? 1.5 : 0;
      if (also) return (count.get(also[0]) ?? 0) * 2 - 1 - two;
      return (perkBase(id) === 'wide' ? 6 : 3) + two + ((g.seed >>> (i + p.id)) & 1);
    };
    const offer = p.perkOffers[0];
    const best = offer.map((id, i) => [worth(id, i), i]).sort((a, b) => b[0] - a[0])[0][1];
    takePerk(g, p, best);
  }
  while (p.copyOffers.length) takeCopy(g, p, 0);
  useKit(p);
}

// ------------------------------------------------------------------ the flea market

/** Lay out one camera more than there are players, each wearing a piece of kit. */
export function openMarket(g: Game) {
  const alive = alivePlayers(g);
  const r = new Rng(g.rng);
  const top = Math.min(5, 2 + Math.floor(pace(g, g.round) / 5));
  const there = r.shuffle(UNITS.filter((u) => g.pool[u.id] > 0));
  const right = there.filter((u) => u.cost <= top && u.cost >= top - 2);
  // Some runs don't have enough cameras at that price.
  const shelf = [...right, ...there.filter((u) => !right.includes(u))].slice(0, alive.length + 1);
  g.market = {
    items: shelf.map((u) => { g.pool[u.id]--; return { id: u.id, kit: g.twist === 'barehands' ? null : r.pick(ITEMS).id, by: null }; }),
    order: [...alive].sort((a, b) => a.hp - b.hp || a.id - b.id).map((p) => p.id),
  };
  g.rng = r.state;
  if (g.live) {
    // Rivals go first, and then everybody has what is left to themselves: two people may walk off with the same one.
    const people = alive.filter(isPerson);
    g.market.order = g.market.order.filter((id) => !people.some((p) => p.id === id));
    g.market.order.push(...people.filter((p) => p.human).map((p) => p.id));
  }
  browse(g);
}

/** Let rivals pick until it is the human's turn, or until everyone has. */
function browse(g: Game) {
  const m = g.market!;
  while (m.order.length) {
    const p = g.players[m.order[0]];
    if (p.human) return;
    m.order.shift();
    if (p.tape) continue;
    const free = m.items.filter((x) => x.by === null);
    const best = free.sort((a, b) => wantScore(p, b.id, 0, 0.5) - wantScore(p, a.id, 0, 0.5))[0];
    if (best) take(g, p, m.items.indexOf(best));
  }
  for (const x of m.items) if (x.by === null) g.pool[x.id]++;
  // Someone is still looking at it if there is a human; they put it away themselves.
  if (!g.players.some((p) => p.human && p.place === null)) g.market = null;
}

function take(g: Game, p: Player, i: number) {
  const x = g.market!.items[i];
  x.by = p.id;
  return giveUnit(g, p, x.id, x.kit ? [x.kit] : []);
}

/** The human picks, then the rest do. */
export function pickMarket(g: Game, p: Player, i: number): OwnedUnit | null {
  const m = g.market;
  if (!m || m.order[0] !== p.id || m.items[i]?.by !== null) return null;
  m.order.shift();
  const u = take(g, p, i);
  browse(g);
  return u;
}

/** Set out a friend's recorded team for this round. */
function playTape(g: Game, p: Player) {
  const board = p.tape![Math.min(g.round, p.tape!.length) - 1];
  p.perks = board?.perks ?? [];
  p.units = (board?.units ?? []).map((u) => ({ uid: g.nextUid++, id: u.id, star: u.star, items: [...u.items], cell: u.cell, bench: null }));
  p.level = Math.max(p.level, p.units.length);
}

export function playShop(g: Game, p: Player) {
  if (p.tape) return playTape(g, p);
  const skill = { ...SKILL[g.mode] };
  const style = p.rival ? RIVAL_BY_ID[p.rival].style : 'steady';
  const form = formOf(g, p);
  skill.lag -= form * STEP.lag;
  skill.noise = Math.max(0, skill.noise - form * STEP.noise);
  skill.rolls += Math.max(form, 0);
  /** Where a full run would be by now. */
  const now = pace(g, g.round);
  if (style === 'fast') skill.lag -= 1;
  // Hunting for three stars means staying where cheap cameras are common.
  if (style === 'reroll' && now >= 5 && now <= 12) { skill.rolls += 2; skill.lag += 1; }
  // Cheap deterministic jitter that doesn't disturb the shared generator.
  let h = (g.seed ^ (p.id * 7919) ^ (g.round * 104729)) >>> 0;
  const jitter = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  if (skill.allowance && g.round % 3 === 0) p.gold += skill.allowance;

  const danger = p.hp < 40;
  goShopping(g, p, skill, jitter);
  place(p);

  const goal = targetLevel(Math.max(1, now - skill.lag));
  const reserve = danger || now < 5 || g.twist === 'oldmoney' ? 0 : Math.min([0, 40, 48][perkRank(p.perks, 'savings')] || (style === 'greedy' ? 50 : style === 'fast' ? 10 : 30), (now - 4) * 10);
  while (p.level < goal && p.gold - XP_COST >= (p.level < goal - 1 ? 0 : reserve) && buyXp(p));

  let rolls = danger ? 8 : skill.rolls;
  while (rerollCost(g, p) === 0 || (rolls > 0 && p.gold - rerollCost(g, p) >= reserve + 4) || p.gold >= 54) {
    const free = rerollCost(g, p) === 0;
    if (!reroll(g, p)) break;
    goShopping(g, p, skill, jitter);
    if (!free) rolls--;
  }
  place(p);
  useMarks(g, p);
  if (p.wary) brace(p, p.wary);
  useKit(p);
  if (benchUnits(p).length >= BENCH_SIZE - 1) clearBench(g, p);
}
