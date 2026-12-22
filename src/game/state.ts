/**
 * Rules for a run: gold, shop, bench, levels, kit and the eight-player lobby. Everything in Game is
 * plain JSON so a run can be saved between rounds.
 */
import { CONVERSIONS, ITEMS, ITEM_BY_ID, MAX_ITEMS, PRO_ITEMS, recipe } from '../data/items';
import { ASSIGNMENTS, PERKS, PERK_BY_ID, improved, perkBase, perkRank } from '../data/choices';
import { RIVALS, RIVAL_BY_ID } from '../data/rivals';
import type { Star } from '../data/types';
import { UNITS, unitDef } from '../data/units';
import { TRAITS, traitIds, traitsOf } from '../data/traits';
import type { FighterSpec, Scene, Side } from '../sim/combat';
import { Combat } from '../sim/combat';
import { cellOf, isHomeCell } from '../sim/hex';
import { Rng } from '../sim/rng';
import { featuresFor, isBoss, isFork, marketAfter, newPaper, pace, planOf, waysOn, wildRound } from './schedule';
import type { Stop, Wild } from './schedule';

export const BENCH_SIZE = 9;
export const SHOP_SIZE = 5;
export const MAX_LEVEL = 9;
export const START_LEVEL = 3;
export const START_GOLD = 10;
export const REROLL_COST = 2;
export const XP_COST = 4;
export const XP_GAIN = 4;
export const START_HP = 100;

/** XP needed to go from this level to the next. */
export const XP_TO_NEXT: Record<number, number> = { 3: 6, 4: 10, 5: 20, 6: 32, 7: 48, 8: 66 };
/** Copies of each camera in the shared pool, by cost. */
export const POOL_SIZE: Record<number, number> = { 1: 22, 2: 18, 3: 15, 4: 11, 5: 9 };
/** Percent chance of each cost, by player level. */
export const SHOP_ODDS: Record<number, [number, number, number, number, number]> = {
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [42, 33, 22, 3, 0],
  6: [29, 36, 27, 8, 0],
  7: [19, 30, 34, 15, 2],
  8: [14, 22, 33, 24, 7],
  9: [10, 16, 26, 32, 16],
};
export type Mode = 'auto' | 'program' | 'manual';
/** 'test' is the test table, which only looks like a run. */
export type Phase = 'shop' | 'battle' | 'over' | 'test' | 'puzzle' | 'watch';

export interface OwnedUnit {
  uid: number;
  id: string;
  star: Star;
  items: string[];
  /** Board cell (0-47, home half) or null when on the bench. */
  cell: number | null;
  bench: number | null;
}

export interface Player {
  id: number;
  name: string;
  human: boolean;
  /** Camera used as the player's picture. */
  avatar: string;
  /** Which of the regulars this is, if any. */
  rival: string | null;
  hp: number;
  gold: number;
  xp: number;
  level: number;
  /** Positive for wins in a row, negative for losses. */
  streak: number;
  units: OwnedUnit[];
  shop: (string | null)[];
  locked: boolean;
  kit: string[];
  kitOffers: string[][];
  perks: string[];
  perkOffers: string[][];
  /** Cameras to pick a copy of, after beating your own double. */
  copyOffers: string[][];
  /** How a rival changed their team because of yours, if they meet you next. */
  wary: Wary | null;
  /** Cameras allowed on the table beyond the level. */
  extra: number;
  freeRolls: number;
  place: number | null;
  lastFoe: number | null;
  /** A friend's recorded run, played back one board a round. */
  tape?: Board[];
  /** Somebody at another screen. */
  guest?: boolean;
}

/** What a rival does about your team. */
export type Wary = 'leap' | 'splash' | 'reach';

/** A team as it stood in one battle. */
export interface Board {
  units: { id: string; star: Star; items: string[]; cell: number }[];
  perks: string[];
}

export interface MarketItem {
  id: string;
  kit: string | null;
  /** Who took it. */
  by: number | null;
}
/** Everyone picks one camera from the same table, starting with whoever is closest to losing. */
export interface Market {
  items: MarketItem[];
  order: number[];
}

export interface RoundResult {
  round: number;
  playerId: number;
  /** -1 in special rounds, where nobody is on the other side. */
  foeId: number;
  won: boolean | null;
  hpLost: number;
}

/** What the end-of-run summary and the album want to know. */
export interface RunStats {
  damage: Record<string, number>;
  kills: Record<string, number>;
  best: { id: string; n: number } | null;
  closest: { round: number; foe: string; left: number } | null;
  /** The longest run of wins. */
  streak: number;
  lost: number;
  bosses: number;
  /** Which ones. Older saves don't have this. */
  giants?: string[];
  pairs: string[];
  rare: string[];
  threeStars: string[];
  pro: string[];
  brands: string[];
}

export interface RoundLog {
  round: number;
  foe: string;
  won: boolean | null;
  /** Everyone's health afterwards, by player id. */
  hp: number[];
}

export interface Game {
  version: 3;
  seed: number;
  rng: number;
  mode: Mode;
  /** Harder tiers switched on, 0 to 5. */
  push: number;
  /** The date, in a daily shoot. */
  daily: string | null;
  /** About half as long, with everything coming sooner. */
  quick: boolean;
  /** The rule that is different in this run, if any. */
  twist: string | null;
  /** The way taken at each fork, by round, and the fork that is waiting for an answer. */
  route: Record<number, Stop>;
  fork: { round: number; ways: Stop[] } | null;
  round: number;
  phase: Phase;
  nextUid: number;
  pool: Record<string, number>;
  players: Player[];
  lastResults: RoundResult[];
  /** What the human was paid after the last round, and the gold they had before it. */
  pay: (Income & { win: number; before: number }) | null;
  /** Who meets whom next, settled as soon as the last round ends. */
  next: Pairing[];
  assignment: string | null;
  assignmentOffer: string[] | null;
  market: Market | null;
  /** The rival you most want to beat. */
  nemesis: number | null;
  /** Waves into endless mode, or 0. */
  endless: number;
  /** You are out, and watching the rest. */
  spectating: boolean;
  log: RoundLog[];
  stats: RunStats;
  /** Your board each round, for sharing with a friend. */
  tape: Board[];
  /** Everything needed to fight your last battle again, blow for blow. */
  last: Fight | null;
  /** The suggested team you are building towards. */
  goal: string | null;
  /** Several people at one table: how many, how many rounds in a row nothing came from each, and my own team as this round began. */
  live?: { seats: number; missed: number[]; base: string | null; lost?: boolean };
}

/** What a battle starts from. The same Fight always plays out the same way. */
export interface Fight {
  a: FighterSpec[];
  b: FighterSpec[];
  seed: number;
  scene: Scene;
  round: number;
  foe: string;
  /** Whose battle it was, when somebody sent it. */
  you?: string;
  /** Seen from the side of the second team. */
  flip?: boolean;
}

export interface Pairing {
  home: number;
  away: number;
  /** The away side is a copy of that player's team, used when an odd number are left. */
  ghost: boolean;
  seed: number;
  /** You are the second of the two, at a shared table where everyone has to work out the very same battle. */
  flip?: boolean;
  /** Not a rival at all, but something loose on the set. The away id is then -1. */
  wild?: Wild;
}

export const WILD_NAMES: Record<Wild, string> = {
  treasure: 'Loose rolls', sinnar: 'The Sinnar 8x10', obscura: 'The Obscura', durzt: 'The Durzt 138', panopticam: 'The Panopticam', double: 'Your double', paparazzi: 'The paparazzi',
};
export const foeName = (g: Game, id: number, round = g.round) => g.players[id]?.name ?? WILD_NAMES[wildRound(g, round) ?? 'treasure'];

function withRng<T>(g: Game, fn: (r: Rng) => T): T {
  const r = new Rng(g.rng);
  const out = fn(r);
  g.rng = r.state;
  return out;
}

export interface RunOptions {
  push?: number;
  daily?: string;
  /** Id of the regular who has beaten you most. They always turn up. */
  nemesis?: string;
  quick?: boolean;
  twist?: string;
  /** A friend's run to play against. */
  friend?: { name: string; tape: Board[] };
  /** Everyone at a shared table, and which of them is at this screen. */
  live?: { names: string[]; me: number };
}

export const freshStats = (): RunStats => ({
  damage: {}, kills: {}, best: null, closest: null, streak: 0, lost: 0, bosses: 0, pairs: [], rare: [], threeStars: [], pro: [], brands: [],
});

/** Every camera that turns up in this run, and how many of each. */
export function stock(seed: number, twist: string | null): Record<string, number> {
  let more = 1;
  let has = (_: (typeof UNITS)[number]) => true;
  if (twist === 'toybox') {
    has = (u) => u.cost <= 2;
    more = 2;
  } else if (twist === 'sponsors') {
    const brands = new Rng((seed ^ 0x7f4a7c15) | 0).shuffle([...new Set(UNITS.map((u) => u.brand))]).slice(0, 7);
    has = (u) => brands.includes(u.brand);
    more = 1.6;
  }
  return Object.fromEntries(UNITS.map((u) => [u.id, has(u) ? Math.round(POOL_SIZE[u.cost] * more) : 0]));
}

export function newGame(seed: number, mode: Mode, humanName = 'You', allRivals = false, options: RunOptions = {}): Game {
  const g: Game = {
    version: 3,
    seed,
    rng: seed | 0,
    mode,
    push: options.push ?? 0,
    daily: options.daily ?? null,
    quick: options.quick ?? false,
    twist: options.twist ?? null,
    route: {},
    fork: null,
    round: 1,
    phase: 'shop',
    nextUid: 1,
    pool: stock(seed, options.twist ?? null),
    players: [],
    lastResults: [],
    pay: null,
    next: [],
    assignment: null,
    assignmentOffer: null,
    market: null,
    nemesis: null,
    endless: 0,
    spectating: false,
    log: [],
    stats: freshStats(),
    tape: [],
    last: null,
    goal: null,
  };
  const { live } = options;
  if (live) g.live = { seats: live.names.length, missed: live.names.map(() => 0), base: null };
  const rivals = withRng(g, (r) => r.shuffle(RIVALS)).slice(0, allRivals ? 8 : 8 - (live?.names.length ?? 1));
  const nemesis = options.nemesis ? RIVAL_BY_ID[options.nemesis] : undefined;
  if (nemesis && !rivals.includes(nemesis)) rivals[rivals.length - 1] = nemesis;
  const make = (id: number, name: string, avatar: string, rival: string | null): Player => ({
    id, name, human: rival === null && !allRivals && id === 0, avatar, rival, hp: START_HP, gold: g.twist === 'oldmoney' ? 45 : START_GOLD + (g.quick ? 6 : 0), xp: 0, level: START_LEVEL + Number(g.quick), streak: 0,
    units: [], shop: [], locked: false, kit: [], kitOffers: [], perks: [], perkOffers: [], copyOffers: [], wary: null, extra: 0, freeRolls: 0, place: null, lastFoe: null,
  });
  if (live) live.names.forEach((name, i) => g.players.push({ ...make(i, name, FACES[i], null), human: i === live.me, guest: i !== live.me }));
  else if (!allRivals) {
    g.players.push(make(0, humanName, 'rxhundo', null));
    if (g.push >= 2) g.players[0].hp = 80;
  }
  for (const r of rivals) {
    const p = make(g.players.length, r.name, r.avatar, r.id);
    if (g.push >= 1) p.gold += 6;
    if (r === nemesis) g.nemesis = p.id;
    g.players.push(p);
  }
  if (options.friend) {
    // The friend takes the seat of the last regular who isn't a nemesis.
    const seat = g.players.findLast((p) => !p.human && p.id !== g.nemesis)!;
    const { name, tape } = options.friend;
    Object.assign(seat, { name, rival: null, tape, avatar: tape.at(-1)?.units[0]?.id ?? seat.avatar });
  }
  refreshSizes(g);
  for (const p of g.players) fillShop(g, p);
  g.next = pairings(g);
  return g;
}

/** Bring a run saved by an older version up to date, or give up on it. */
export function upgradeSave(raw: unknown): Game | null {
  const g = raw as Game | (Omit<Game, 'version'> & { version: 1 | 2 }) | null;
  const later = { quick: false, twist: null, route: {}, fork: null };
  /** Special rounds have come and gone from one version to the next. */
  const settled = (up: Game) => {
    const wild = up.endless ? null : wildRound(up, up.round);
    if (up.phase === 'shop' && up.next.some((n) => (n.wild ?? null) !== wild)) up.next = pairings(up);
    // Cameras that weren't around when this run began.
    for (const u of UNITS) up.pool[u.id] ??= 0;
    return up;
  };
  if (g?.version === 3) return g.route ? g : settled({ ...g, ...later });
  if (g?.version === 2) return settled({ ...g, ...later, version: 3, last: null, goal: null, players: g.players.map((p) => ({ ...p, copyOffers: [], wary: null })) });
  if (g?.version !== 1) return null;
  const up: Game = {
    ...g, ...later, version: 3, last: null, goal: null, pay: null, push: 0, daily: null, next: [], assignment: null, assignmentOffer: null, market: null, nemesis: null,
    endless: 0, spectating: false, log: [], stats: freshStats(), tape: [],
  };
  up.players = g.players.map((p) => ({
    ...p, rival: RIVALS.find((r) => r.name === p.name)?.id ?? null, perks: [], perkOffers: [], copyOffers: [], wary: null, extra: 0, freeRolls: 0,
  }));
  up.next = pairings(up);
  return settled(up);
}

/** The pictures of the people at a shared table, by seat. */
export const FACES = ['rxhundo', 'aewon', 'eff3', 'tripp35', 'instacks', 'queue2', 'zero12', 'brownee'];
/** Somebody shopping for themselves, here or at another screen. */
export const isPerson = (p: Player) => p.human || p.guest === true;
export const alivePlayers = (g: Game) => g.players.filter((p) => p.place === null);
export const boardUnits = (p: Player) => p.units.filter((u) => u.cell !== null);
export const benchUnits = (p: Player) => p.units.filter((u) => u.bench !== null);
export const playerTraits = (p: Player) => traitsOf(boardUnits(p), p.perks);
/** Cameras a player may have on the table. */
export const teamSize = (p: Player) => p.level + p.extra;
export const shopSize = (p: Player) => SHOP_SIZE + Math.min(1, perkRank(p.perks, 'bulk'));
export const copiesIn = (star: Star) => 3 ** (star - 1);

export function sellValue(u: OwnedUnit): number {
  const cost = unitDef(u.id).cost;
  const full = cost * copiesIn(u.star);
  return u.star > 1 && cost > 1 ? full - 1 : full;
}

// ------------------------------------------------------------------ shop

function rollOne(g: Game, r: Rng, level: number): string | null {
  const odds = SHOP_ODDS[level];
  let roll = r.next() * 100;
  let cost = 1;
  for (let i = 0; i < 5; i++) {
    if (roll < odds[i]) { cost = i + 1; break; }
    roll -= odds[i];
  }
  // Fall back to cheaper cameras if that shelf has sold out.
  for (let c = cost; c >= 1; c--) {
    const shelf = UNITS.filter((u) => u.cost === c && g.pool[u.id] > 0);
    const total = shelf.reduce((n, u) => n + g.pool[u.id], 0);
    if (!total) continue;
    let pick = r.next() * total;
    for (const u of shelf) {
      pick -= g.pool[u.id];
      if (pick < 0) return u.id;
    }
  }
  return null;
}

/** Put the current shop back in the pool and deal a fresh one. */
export function fillShop(g: Game, p: Player) {
  for (const id of p.shop) if (id) g.pool[id]++;
  p.shop = withRng(g, (r) =>
    Array.from({ length: shopSize(p) }, () => {
      const id = rollOne(g, r, p.level);
      if (id) g.pool[id]--;
      return id;
    }),
  );
}

export const rerollCost = (g: Game, p: Player) => (p.freeRolls > 0 ? 0 : g.assignment === 'budget' ? 1 : REROLL_COST);

export function reroll(g: Game, p: Player): boolean {
  const cost = rerollCost(g, p);
  if (p.gold < cost) return false;
  p.gold -= cost;
  if (p.freeRolls) p.freeRolls--;
  p.locked = false;
  fillShop(g, p);
  return true;
}

export function freeBench(p: Player): number | null {
  const used = new Set(p.units.map((u) => u.bench));
  for (let i = 0; i < BENCH_SIZE; i++) if (!used.has(i)) return i;
  return null;
}

export type BuyResult = 'ok' | 'gold' | 'bench' | 'empty';

export function canBuy(p: Player, slot: number): BuyResult {
  const id = p.shop[slot];
  if (!id) return 'empty';
  if (p.gold < unitDef(id).cost) return 'gold';
  const completes = p.units.filter((u) => u.id === id && u.star === 1).length >= 2;
  if (freeBench(p) === null && !completes) return 'bench';
  return 'ok';
}

/** Buys from the shop. Returns the unit that was starred up, if the purchase completed a set. */
export function buy(g: Game, p: Player, slot: number): { result: BuyResult; upgraded: OwnedUnit | null } {
  const result = canBuy(p, slot);
  if (result !== 'ok') return { result, upgraded: null };
  const id = p.shop[slot]!;
  p.gold -= unitDef(id).cost;
  p.shop[slot] = null;
  p.units.push({ uid: g.nextUid++, id, star: 1, items: [], cell: null, bench: freeBench(p) });
  let upgraded = combine(p, id);
  if (g.twist === 'twins' && g.pool[id] > 0 && freeBench(p) !== null) {
    g.pool[id]--;
    p.units.push({ uid: g.nextUid++, id, star: 1, items: [], cell: null, bench: freeBench(p) });
    upgraded = combine(p, id) ?? upgraded;
  }
  return { result, upgraded };
}

/** Three matching cameras become one with an extra star, repeating if that completes another set. */
export function combine(p: Player, id: string): OwnedUnit | null {
  let upgraded: OwnedUnit | null = null;
  for (const star of [1, 2] as Star[]) {
    const set = p.units.filter((u) => u.id === id && u.star === star);
    if (set.length < 3) continue;
    // Keep the copy that is on the board, then the one with the most kit.
    set.sort((a, b) => Number(b.cell !== null) - Number(a.cell !== null) || b.items.length - a.items.length || a.uid - b.uid);
    const [keep, ...rest] = set.slice(0, 3);
    keep.star = (star + 1) as Star;
    for (const r of rest) {
      for (const it of r.items) if (!fit(keep.items, it)) p.kit.push(it);
    }
    p.units = p.units.filter((u) => !rest.includes(u));
    if (keep.cell === null && keep.bench === null) keep.bench = freeBench(p);
    upgraded = keep;
  }
  return upgraded;
}

export function sell(g: Game, p: Player, uid: number): number {
  const u = p.units.find((x) => x.uid === uid);
  if (!u) return 0;
  const value = sellValue(u);
  p.gold += value;
  p.kit.push(...u.items);
  p.units = p.units.filter((x) => x !== u);
  g.pool[u.id] += copiesIn(u.star);
  return value;
}

export function addXp(p: Player, amount: number): number {
  const before = p.level;
  if (p.level >= MAX_LEVEL) return 0;
  p.xp += amount;
  while (p.level < MAX_LEVEL && p.xp >= XP_TO_NEXT[p.level]) {
    p.xp -= XP_TO_NEXT[p.level];
    p.level++;
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
  return p.level - before;
}

export function buyXp(p: Player): boolean {
  if (p.gold < XP_COST || p.level >= MAX_LEVEL) return false;
  p.gold -= XP_COST;
  addXp(p, XP_GAIN);
  return true;
}

// ------------------------------------------------------------------ placement

export type Spot = { cell: number } | { bench: number };
export type MoveResult = 'ok' | 'full' | 'invalid';

/** Move a unit, swapping with whatever is already there. */
export function moveUnit(p: Player, uid: number, to: Spot): MoveResult {
  const u = p.units.find((x) => x.uid === uid);
  if (!u) return 'invalid';
  if ('cell' in to) {
    if (!isHomeCell(to.cell)) return 'invalid';
    const other = p.units.find((x) => x.cell === to.cell && x !== u);
    if (!other && u.cell === null && boardUnits(p).length >= teamSize(p)) return 'full';
    if (other) { other.cell = u.cell; other.bench = u.bench; }
    u.cell = to.cell;
    u.bench = null;
  } else {
    if (to.bench < 0 || to.bench >= BENCH_SIZE) return 'invalid';
    const other = p.units.find((x) => x.bench === to.bench && x !== u);
    if (other) { other.cell = u.cell; other.bench = u.bench; }
    u.bench = to.bench;
    u.cell = null;
  }
  return 'ok';
}

const FRONT = [2, 3, 1, 4, 0, 5];

/** A sensible free cell: short range at the front, long range at the back. */
export function suggestCell(p: Player, id: string): number | null {
  const taken = new Set(p.units.map((u) => u.cell));
  const range = unitDef(id).range;
  const cols = range <= 1 ? [3, 2, 1, 0] : range <= 3 ? [1, 2, 0, 3] : [0, 1, 2, 3];
  for (const col of cols) {
    for (const row of FRONT) {
      const cell = row * 8 + col;
      if (!taken.has(cell)) return cell;
    }
  }
  return null;
}

/** Fill empty team slots from the bench, strongest first. */
export function autoFill(p: Player): number {
  let placed = 0;
  const bench = benchUnits(p).sort((a, b) => sellValue(b) - sellValue(a));
  // New cameras first because they add traits, then duplicates rather than leaving a gap.
  for (const allowRepeat of [false, true]) {
    for (const u of bench) {
      if (boardUnits(p).length >= teamSize(p)) return placed;
      if (u.cell !== null || (!allowRepeat && boardUnits(p).some((x) => x.id === u.id))) continue;
      const cell = suggestCell(p, u.id);
      if (cell === null) return placed;
      u.cell = cell;
      u.bench = null;
      placed++;
    }
  }
  return placed;
}

/** What a new piece would turn into on a camera that carries these, if anything. */
export function combo(items: readonly string[], item: string): { with: number; makes: string } | null {
  for (let i = 0; i < items.length; i++) {
    const makes = recipe(items[i], item);
    if (makes) return { with: i, makes };
  }
  return null;
}

/** Add a piece, joining it to one already there if they belong together. */
export function fit(items: string[], item: string): boolean {
  if (ITEM_BY_ID[item]?.gives && items.includes(item)) return false;
  const c = combo(items, item);
  if (c) items[c.with] = c.makes;
  else if (items.length < MAX_ITEMS) items.push(item);
  else return false;
  return true;
}

/** Why a piece of kit can't go on a camera, or null if it can. */
export function kitTrouble(p: Player, u: OwnedUnit, item: string): 'full' | 'already' | null {
  const { gives } = ITEM_BY_ID[item];
  if (gives && traitIds(u.id, p.perks, u.items).includes(gives)) return 'already';
  return fit([...u.items], item) ? null : 'full';
}

export function equip(p: Player, kitIndex: number, uid: number): boolean {
  const u = p.units.find((x) => x.uid === uid);
  const item = p.kit[kitIndex];
  if (!u || !item || kitTrouble(p, u, item) || !fit(u.items, item)) return false;
  p.kit.splice(kitIndex, 1);
  return true;
}

export function takeKit(p: Player, choice: number): string | null {
  const offer = p.kitOffers.shift();
  const item = offer?.[choice] ?? null;
  if (item) p.kit.push(item);
  return item;
}

/** Hand someone a camera outside the shop. With nowhere to put it, they get its price instead. */
export function giveUnit(g: Game, p: Player, id: string, items: string[]): OwnedUnit | null {
  const bench = freeBench(p);
  if (bench === null && p.units.filter((u) => u.id === id && u.star === 1).length < 2) {
    p.gold += unitDef(id).cost;
    p.kit.push(...items);
    g.pool[id]++;
    return null;
  }
  const u: OwnedUnit = { uid: g.nextUid++, id, star: 1, items: [...items], cell: null, bench };
  p.units.push(u);
  return combine(p, id) ?? u;
}

export function takePerk(g: Game, p: Player, choice: number): string | null {
  const id = p.perkOffers.shift()?.[choice] ?? null;
  if (!id) return null;
  const base = perkBase(id);
  // An improved perk takes the place of the one you had.
  if (base !== id) p.perks = p.perks.filter((x) => x !== base);
  p.perks.push(id);
  if (id === 'kitbag') p.kit.push(...withRng(g, (r) => [r.pick(ITEMS).id, r.pick(ITEMS).id]));
  if (id === improved('kitbag')) p.kit.push(withRng(g, (r) => r.pick(PRO_ITEMS).id));
  if (base === 'freeroll') p.freeRolls += 2;
  if (id === 'bulk' && p.shop.length < shopSize(p)) p.shop.push(withRng(g, (r) => deal(g, r, p.level)));
  refreshSizes(g);
  return id;
}

/** Give up a perk you have, to pick two from the offer on the table instead of one. Once per offer. */
export function tradePerk(g: Game, p: Player, id: string): boolean {
  const offer = p.perkOffers[0];
  if (!canTrade(p) || !p.perks.includes(id)) return false;
  p.perks = p.perks.filter((x) => x !== id);
  // Improving what you just gave up is no longer possible.
  const left = offer.filter((x) => x !== improved(id));
  p.perkOffers[0] = left;
  p.perkOffers.splice(1, 0, [...left]);
  refreshSizes(g);
  if (p.shop.length > shopSize(p)) for (const x of p.shop.splice(shopSize(p))) if (x) g.pool[x]++;
  return true;
}
/** Only with a perk to give up, and only if this offer hasn't been doubled already. */
export const canTrade = (p: Player) => p.perks.length > 0 && p.perkOffers.length === 1;

/** Take a copy of one of your cameras, after beating your double. */
export function takeCopy(g: Game, p: Player, choice: number): OwnedUnit | null {
  const offer = p.copyOffers.shift() ?? [];
  const id = offer[choice];
  // They were set aside when they were offered.
  for (const x of offer) if (x !== id) g.pool[x]++;
  return id ? giveUnit(g, p, id, []) : null;
}

/** Copies of a camera that can still turn up in your shop, counting the ones in it now. */
export const copiesLeft = (g: Game, p: Player, id: string) => g.pool[id] + p.shop.filter((x) => x === id).length;

const deal = (g: Game, r: Rng, level: number) => {
  const id = rollOne(g, r, level);
  if (id) g.pool[id]--;
  return id;
};

export function takeAssignment(g: Game, choice: number): string | null {
  const id = g.assignmentOffer?.[choice] ?? null;
  if (!id) return null;
  g.assignment = id;
  g.assignmentOffer = null;
  refreshSizes(g);
  return id;
}

/** Work out who may field extra cameras. */
export function refreshSizes(g: Game) {
  for (const p of g.players) p.extra = perkRank(p.perks, 'wide') + Number(g.assignment === 'wedding') + (g.twist === 'crowd' ? 2 : 0);
}

/** Take back the last sale, or anything else that only touched one player and the pool. */
export interface Undo {
  player: string;
  pool: Record<string, number>;
}
export const remember = (g: Game, p: Player): Undo => ({ player: JSON.stringify(p), pool: { ...g.pool } });
export function undo(g: Game, p: Player, u: Undo) {
  Object.assign(p, JSON.parse(u.player));
  g.pool = { ...u.pool };
}

// ------------------------------------------------------------------ rounds

/** On Auto a person loses only this share of the health they otherwise would. */
export const AUTO_MERCY = 0.5;

export const interest = (gold: number, cap = 5, every = 10) => Math.min(cap, Math.floor(gold / every));
/** How much gold earns 1 interest, and the most interest a player can get. */
export function saving(g: Game, p: Player): { every: number; cap: number } {
  const rank = perkRank(p.perks, 'savings');
  const { every, cap } = [{ every: 10, cap: 5 }, { every: 5, cap: 8 }, { every: 4, cap: 12 }][rank];
  if (g.twist === 'oldmoney') return { every, cap: 0 };
  return { every, cap: p.human && g.push >= 3 ? cap - 2 : cap };
}

export function streakGold(streak: number): number {
  const n = Math.abs(streak);
  return n >= 5 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0;
}

export interface Income {
  base: number;
  interest: number;
  streak: number;
  /** From perks, less what the assignment takes. */
  extra: number;
  total: number;
}

/** What a player earns at the end of the round if nothing changes. */
export function income(g: Game, p: Player): Income {
  const { every, cap } = saving(g, p);
  const work = perkRank(p.perks, 'agency');
  const agency = Math.ceil((playerTraits(p).filter((t) => t.level).length * work) / 2);
  const bulk = [0, 2, 5][perkRank(p.perks, 'bulk')];
  const i = { base: g.quick ? 8 : 5, interest: interest(p.gold, cap, every), streak: streakGold(p.streak), extra: agency + bulk - Number(g.assignment === 'budget') };
  return { ...i, total: i.base + i.interest + i.streak + i.extra };
}

/** Health lost when beaten this late in the run, before counting the winner's survivors. */
export function baseDamage(g: Pick<Game, 'seed' | 'quick'>, round: number): number {
  const steps = [6, 9, 11, 12, 13, 14, 16, 18, 22, 28];
  return Math.round(steps[Math.min(steps.length - 1, Math.floor((pace(g, round) - 1) / 3))] * (g.quick ? 1.6 : 1));
}

export function specsOf(p: Player): FighterSpec[] {
  return boardUnits(p).map((u) => ({ uid: u.uid, id: u.id, star: u.star, items: [...u.items], cell: u.cell! }));
}

export const boardOf = (p: Player): Board => ({
  units: boardUnits(p).map((u) => ({ id: u.id, star: u.star, items: [...u.items], cell: u.cell! })), perks: [...p.perks],
});

export function pairings(g: Game): Pairing[] {
  return withRng(g, (r) => {
    const alive = alivePlayers(g);
    const wild = g.endless ? null : wildRound(g, g.round);
    if (wild) return alive.map((p) => ({ home: p.id, away: -1, ghost: false, seed: r.int(2 ** 31), wild }));
    if (g.endless) {
      const me = g.players.find((p) => p.human)!;
      const foes = g.players.filter((p) => !p.human && p.units.some((u) => u.cell !== null) && p.id !== me.lastFoe);
      return [{ home: me.id, away: r.pick(foes).id, ghost: true, seed: r.int(2 ** 31) }];
    }
    // Try a few shuffles and keep the one with the fewest repeat match-ups.
    let best = r.shuffle(alive);
    let bestRepeats = Infinity;
    for (let i = 0; i < 12; i++) {
      const order = r.shuffle(alive);
      let repeats = 0;
      for (let j = 0; j + 1 < order.length; j += 2) if (order[j].lastFoe === order[j + 1].id) repeats++;
      if (repeats < bestRepeats) { best = order; bestRepeats = repeats; }
    }
    const out: Pairing[] = [];
    for (let j = 0; j < best.length; j += 2) {
      let [home, away] = [best[j], best[j + 1]];
      const ghost = !away;
      if (ghost) away = r.pick(best.filter((p) => p !== home));
      else if (away.human) [home, away] = [away, home];
      out.push({ home: home.id, away: away.id, ghost, seed: r.int(2 ** 31), ...(g.live && !ghost && home === best[j + 1] ? { flip: true } : {}) });
    }
    return out;
  });
}

/** How tough the things in special rounds are, to suit how far along everyone is. */
const WILD_SCALE: Record<Wild, [at: number, scale: number][]> = {
  treasure: [[7, 2.4], [10, 2.2], [16, 2.1]], double: [[13, 0.95]], paparazzi: [[10, 0.8], [16, 1.05]],
  sinnar: [[10, 2.2], [16, 2.2], [20, 2.6]], obscura: [[10, 2.2], [16, 2.2], [20, 2.6]], durzt: [[10, 2.2], [16, 2.2], [20, 2.6]], panopticam: [[10, 2.2], [16, 2.2], [20, 2.6]],
};
/** Read between the rounds of a full run that it was tuned for. */
export function wildScale(g: Pick<Game, 'seed' | 'quick'>, kind: Wild, round: number): number {
  const at = pace(g, round);
  // A shorter run leaves less time to get ready for them.
  const list = WILD_SCALE[kind].map(([r, s]) => [r, g.quick && kind !== 'double' ? s * 0.84 : s] as const);
  const after = list.findIndex(([r]) => r >= at);
  if (after === 0) return list[0][1];
  if (after < 0) return list.at(-1)![1];
  const [[a, from], [b, to]] = [list[after - 1], list[after]];
  return from + ((to - from) * (at - a)) / (b - a);
}

/** What is loose on the set in a special round, this far along in a full run. */
export function wildTeam(kind: Wild, round: number): FighterSpec[] {
  const late = round > 12;
  const roll = (i: number, star: Star, col: number, row: number): FighterSpec => ({ uid: -10 - i, id: 'rolly', star, items: [], cell: cellOf(col, row) });
  if (kind === 'paparazzi') {
    // Compact, fast, and everywhere at once.
    const mob: [string, number, number][] = [['rxhundo', 2, 0], ['rxhundo', 2, 5], ['tripp35', 1, 1], ['tripp35', 1, 4], ['coolpicks', 0, 2], ['coolpicks', 0, 3], ['queue2', 3, 2], ['queue2', 3, 3], ['miny4', 2, 2]];
    return mob.slice(0, late ? 9 : 6).map(([id, col, row], i) => ({ uid: -10 - i, id, star: 2, items: [], cell: cellOf(col, row) }));
  }
  if (kind === 'obscura') {
    const helpers = (late ? [[3, 1], [3, 4], [2, 0], [2, 5]] : [[3, 1], [3, 4]]).map(([c, row], i) => roll(i, late ? 3 : 2, c, row));
    return [{ uid: -1, id: 'obscura', star: late ? 2 : 1, items: [], cell: cellOf(1, 2) }, ...helpers];
  }
  if (kind === 'durzt') {
    // It needs something to enlarge, so it brings more of them.
    const helpers = (late ? [[3, 1], [3, 2], [3, 4], [2, 0], [2, 5]] : [[3, 1], [3, 3], [2, 5]]).map(([c, row], i) => roll(i, late ? 2 : 1, c, row));
    return [{ uid: -1, id: 'durzt', star: late ? 2 : 1, items: [], cell: cellOf(1, 2) }, ...helpers];
  }
  if (kind === 'panopticam') {
    const helpers = (late ? [[3, 1], [3, 4], [2, 1], [2, 4]] : [[3, 1], [3, 4]]).map(([c, row], i) => roll(i, late ? 3 : 2, c, row));
    return [{ uid: -1, id: 'panopticam', star: late ? 2 : 1, items: [], cell: cellOf(0, 3) }, ...helpers];
  }
  if (kind === 'sinnar') {
    const helpers = (late ? [[3, 0], [3, 5], [2, 1], [2, 4]] : [[3, 1], [3, 4]]).map(([c, row], i) => roll(i, late ? 3 : 2, c, row));
    return [{ uid: -1, id: 'sinnar', star: late ? 2 : 1, items: [], cell: cellOf(2, 2) }, ...helpers];
  }
  const spots = [[3, 1], [3, 2], [3, 3], [3, 4], [2, 1], [2, 3], [2, 5], [1, 2]].slice(0, late ? 8 : 6);
  return spots.map(([c, row], i) => roll(i, late ? 3 : 1, c, row));
}

/** Endless mode: every wave the old teams come back a little stronger. */
export const waveScale = (wave: number) => 1 + 0.14 * wave;

export function fightOf(g: Game, pair: Pairing): Fight {
  const base = { rule: g.assignment, features: featuresFor(g, g.round), harm: g.twist === 'fragile' ? 1.8 : 1 };
  const home = g.players[pair.home];
  const make = (b: FighterSpec[], sides: [Side, Side]): Fight => ({ a: specsOf(home), b, seed: pair.seed, scene: { ...base, sides }, round: g.round, foe: foeName(g, pair.away) });
  if (pair.wild) {
    const scale = wildScale(g, pair.wild, g.round);
    // The double wears what you wear. Its ids are the same as yours, turned negative.
    const foes = pair.wild === 'double' ? specsOf(home).map((u) => ({ ...u, uid: -100 - u.uid })) : wildTeam(pair.wild, pace(g, g.round));
    return make(foes, [{ perks: [...home.perks] }, { scale }]);
  }
  const away = g.players[pair.away];
  const side = (p: Player): Side => ({ perks: [...p.perks], scale: p.human ? 1 : (g.push >= 4 ? 1.08 : 1) * (g.endless ? waveScale(g.endless) : 1) });
  // Copies can share uids with nobody, because a player never fights their own copy. A friend's cameras have ids of their own.
  if (pair.flip) return { ...make([], [side(away), side(home)]), a: specsOf(away), b: specsOf(home), flip: true };
  return make(specsOf(away), [side(home), side(away)]);
}
export const combatOf = (f: Fight) => new Combat(f.a, f.b, f.seed, f.scene, f.flip);
export const startCombat = (g: Game, pair: Pairing) => combatOf(fightOf(g, pair));

export function survivorDamage(g: Game, combat: Combat, winner: 0 | 1): number {
  let n = baseDamage(g, g.round);
  for (const f of combat.fighters) if (f.alive && f.team === winner) n += f.star + (f.def.cost >= 4 ? 1 : 0);
  return n;
}

/** Remember what the human did, for the summary and the album. */
function keepStats(g: Game, p: Player, combat: Combat, foe: string, won: boolean | null) {
  const s = g.stats;
  const mine = combat.fighters.filter((f) => f.team === 0);
  for (const f of mine) {
    s.damage[f.def.id] = (s.damage[f.def.id] ?? 0) + Math.round(f.dealt);
    s.kills[f.def.id] = (s.kills[f.def.id] ?? 0) + f.kills;
    if (f.best > (s.best?.n ?? 0)) s.best = { id: f.def.id, n: Math.round(f.best) };
  }
  const add = (list: string[], ids: string[]) => { for (const id of ids) if (!list.includes(id)) list.push(id); };
  add(s.pairs, combat.pairs[0].map((x) => x.id));
  add(s.rare, playerTraits(p).filter((t) => TRAITS[t.id].levels[t.level - 1]?.rare).map((t) => t.id));
  add(s.threeStars, p.units.filter((u) => u.star === 3).map((u) => u.id));
  add(s.pro, p.units.flatMap((u) => u.items).filter((i) => PRO_ITEMS.some((x) => x.id === i)));
  add(s.brands, mine.map((f) => f.def.brand!).filter(Boolean));
  if (won) {
    s.streak = Math.max(s.streak, p.streak);
    const left = mine.filter((f) => f.alive).reduce((n, f) => n + f.hp / f.maxHp, 0);
    if (!s.closest || left < s.closest.left) s.closest = { round: g.round, foe, left: +left.toFixed(2) };
  }
}

/** Apply every battle's outcome and knock players out. */
export function settleRound(g: Game, battles: { pair: Pairing; combat: Combat }[]) {
  const results: RoundResult[] = [];
  const purse = g.players.find((p) => p.human)?.gold ?? 0;
  const settle = (p: Player, foe: number, won: boolean | null, hurt: number) => {
    const hpLost = Math.ceil(hurt * [1, 0.75, 0.5][perkRank(p.perks, 'insured')] * (p.human && g.mode === 'auto' ? AUTO_MERCY : 1));
    p.lastFoe = foe;
    p.hp = Math.max(0, p.hp - hpLost);
    if (won === true) p.streak = p.streak > 0 ? p.streak + 1 : 1;
    else if (won === false) p.streak = p.streak < 0 ? p.streak - 1 : -1;
    else p.streak = 0;
    if (won) {
      const leeka = playerTraits(p).find((t) => t.id === 'leeka')?.level ?? 0;
      p.gold += 1 + leeka + (p.human && foe === g.nemesis ? 3 : 0);
    }
    results.push({ round: g.round, playerId: p.id, foeId: foe, won, hpLost });
  };
  for (const { pair, combat } of battles) {
    const home = g.players[pair.home];
    const { winner } = combat;
    if (pair.wild) {
      const won = winner === 0;
      const rolls = combat.fighters.filter((f) => f.team === 1 && !f.alive && f.def.id === 'rolly').length;
      settle(home, -1, won, won ? 0 : Math.ceil(survivorDamage(g, combat, 1) / 2));
      loot(g, home, pair.wild, won, rolls);
      if (won && isBoss(pair.wild) && home.human) {
        g.stats.bosses++;
        (g.stats.giants ??= []).push(pair.wild);
      }
    } else {
      const hurt = winner === null ? baseDamage(g, g.round) : survivorDamage(g, combat, winner);
      const loss = (team: 0 | 1) => (winner === team ? 0 : hurt);
      settle(home, pair.away, winner === null ? null : winner === 0, loss(0));
      if (!pair.ghost) settle(g.players[pair.away], pair.home, winner === null ? null : winner === 1, loss(1));
    }
    if (home.human) keepStats(g, home, combat, foeName(g, pair.away), winner === null ? null : winner === 0);
  }
  g.lastResults = results;
  const human = g.players.find((p) => p.human);
  g.pay = human ? { base: 0, interest: 0, streak: 0, extra: 0, total: 0, win: human.gold - purse, before: purse } : null;
  if (human) g.stats.lost += results.find((r) => r.playerId === human.id)?.hpLost ?? 0;
  const mine = results.find((r) => r.playerId === human?.id);
  g.log.push({ round: g.round, foe: mine ? foeName(g, mine.foeId) : '', won: mine?.won ?? null, hp: g.players.map((p) => p.hp) });

  if (g.endless) {
    if (human!.hp > 0) return;
    human!.place = 1;
    g.phase = 'over';
    return;
  }

  // Knockouts, best remaining health placing higher among players who fall together.
  const before = alivePlayers(g);
  const out = before.filter((p) => p.hp <= 0);
  const lost = (p: Player) => results.find((r) => r.playerId === p.id)?.hpLost ?? 0;
  out.sort((a, b) => lost(a) - lost(b));
  out.forEach((p, i) => {
    p.place = before.length - out.length + i + 1;
    for (const id of p.shop) if (id) g.pool[id]++;
    // A friend's cameras came from their own run, not from this pool.
    if (!p.tape) for (const u of p.units) g.pool[u.id] += copiesIn(u.star);
    p.shop = [];
  });
  const left = alivePlayers(g);
  if (left.length === 1) left[0].place = 1;
  if (left.length <= 1 || (human && human.place !== null && !g.spectating)) g.phase = 'over';
}

/** Spoils of a special round: gold for every roll caught, and something better for winning. */
function loot(g: Game, p: Player, kind: Wild, won: boolean, rolls: number) {
  const boss = isBoss(kind);
  p.gold += Math.ceil(rolls / 2) + (won ? (boss ? 4 : kind === 'paparazzi' ? 8 : 0) : 0);
  if (!won) return;
  if (kind === 'double') {
    const ids = [...new Set(boardUnits(p).filter((u) => u.star < 3 && g.pool[u.id] > 0).map((u) => u.id))];
    const offer = withRng(g, (r) => r.shuffle(ids).slice(0, 3));
    for (const id of offer) g.pool[id]--;
    if (offer.length) p.copyOffers.push(offer);
    else p.gold += 5;
  } else if (g.twist === 'barehands') p.gold += boss ? 12 : 6;
  else if (kind !== 'paparazzi') p.kitOffers.push(withRng(g, (r) => r.shuffle(boss ? PRO_ITEMS : ITEMS).slice(0, 3).map((i) => i.id)));
}

/** Whether everyone gets to choose a perk once this round is over. */
export function perkAfter(g: Pick<Game, 'seed' | 'quick' | 'twist'>, round: number): boolean {
  const { perks } = planOf(g);
  if (perks.includes(round)) return true;
  if (g.twist === 'barehands') return round === 1;
  // Halfway between the usual ones, and once more after the last.
  return g.twist === 'perky' && perks.some((r, i) => round === Math.round((r + (perks[i + 1] ?? r * 2 - perks[i - 1])) / 2));
}

/** Choose what to do in the round after this one. */
export function takeWay(g: Game, choice: number): Stop | null {
  const way = g.fork?.ways[choice] ?? null;
  if (!way) return null;
  g.route[g.fork!.round] = way;
  g.fork = null;
  return way;
}

/** Hand out what the last round earned and lay the table for the next. */
export function nextShop(g: Game) {
  const left = alivePlayers(g);
  const human = left.find((p) => p.human);
  const plan = planOf(g);
  const nth = plan.kit.indexOf(g.round);
  if (g.twist !== 'barehands' && (g.endless ? g.endless % 3 === 0 : nth >= 0)) {
    for (const p of left) {
      const n = p.human && g.push >= 5 ? 2 : 3;
      p.kitOffers.push(withRng(g, (r) => {
        const offer = r.shuffle(ITEMS).slice(0, n).map((i) => i.id);
        // Every other time, one of them turns a camera into something else.
        if (nth > 0 && nth % 2 === 0) offer[n - 1] = r.pick(CONVERSIONS).id;
        return offer;
      }));
    }
  }
  if (perkAfter(g, g.round) && !g.endless) {
    for (const p of left) {
      p.perkOffers.push(withRng(g, (r) => {
        const fresh = r.shuffle(PERKS.filter((x) => !perkRank(p.perks, x.id) && !(x.id === 'kitbag' && g.twist === 'barehands'))).slice(0, 3).map((x) => x.id);
        // From the second time on, one of your own can be improved instead.
        const mine = p.perks.filter((x) => PERK_BY_ID[improved(x)]);
        return mine.length ? [...fresh, improved(r.pick(mine))] : fresh;
      }));
    }
  }
  const market = marketAfter(g, g.round) && !g.endless;
  for (const p of left) {
    const i = income(g, p);
    p.gold += i.total;
    if (p.human && g.pay) Object.assign(g.pay, i);
  }
  g.round++;
  if (g.endless) g.endless++;
  g.phase = 'shop';
  if (!g.endless && isFork(g, g.round + 1)) {
    g.fork = { round: g.round + 1, ways: waysOn(g, g.round + 1) };
    // At a shared table nobody waits for one person to choose, so the dice do.
    if (g.live) takeWay(g, withRng(g, (r) => r.int(3)));
    else if (!human) takeWay(g, 0);
  }
  if (newPaper(g, g.round)) {
    const offer = withRng(g, (r) => r.shuffle(ASSIGNMENTS.filter((a) => a.id !== g.assignment)).slice(0, 3).map((a) => a.id));
    g.assignment = null;
    g.assignmentOffer = offer;
    // With no human left to ask, the first one will do.
    if (g.live) takeAssignment(g, withRng(g, (r) => r.int(offer.length)));
    else if (!human) takeAssignment(g, 0);
    refreshSizes(g);
    left.forEach(trimTeam);
  }
  for (const p of left) {
    addXp(p, g.quick ? 5 : 2);
    p.freeRolls = 2 * perkRank(p.perks, 'freeroll');
    if (p.locked) {
      p.locked = false;
      while (p.shop.length < shopSize(p)) p.shop.push(withRng(g, (r) => deal(g, r, p.level)));
    } else fillShop(g, p);
  }
  g.next = pairings(g);
  return { market };
}

/** Cameras on the table beyond the team size, cheapest first. */
export const surplus = (p: Player) => boardUnits(p).sort((a, b) => sellValue(a) - sellValue(b)).slice(0, Math.max(0, boardUnits(p).length - teamSize(p)));

/** Put cameras beyond the team size back in the case. False if there is no room for them. */
export function trimTeam(p: Player): boolean {
  const over = surplus(p);
  for (const u of over) {
    const bench = freeBench(p);
    if (bench === null) return false;
    u.bench = bench;
    u.cell = null;
  }
  return true;
}
