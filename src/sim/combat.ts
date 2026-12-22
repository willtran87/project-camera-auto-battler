/**
 * Deterministic battle simulation. It knows nothing about rendering: the view calls step() in real
 * time and plays back the events, while rival-vs-rival battles run the same code to completion.
 */
import type { DamageKind } from './events';
import type { CombatEvent } from './events';
import type { Star, TraitId, UnitDef } from '../data/types';
import { unitDef } from '../data/units';
import { traitIds, traitsOf } from '../data/traits';
import type { ActiveTrait } from '../data/traits';
import { PERK_BY_ID, pairsIn, perkBase } from '../data/choices';
import type { PairDef } from '../data/choices';
import { CELLS, COLS, NEIGHBOURS, cellPos, colOf, dist, PITCH, rotateCell } from './hex';
import { Rng } from './rng';
import { castAbility } from './abilities';

export const DT = 0.05;
const START_DELAY = 0.5;
const MOVE_TIME = 0.42;
const OVERTIME_AT = 25;
const HARD_CAP = 50;
const MAX_SPEED = 4;
type Spot = ReturnType<typeof cellPos>;
/** Unlike Math.hypot, a square root is the same to the last digit in every browser. Shared tables depend on that. */
const away = (a: Spot, b: Spot) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
/** Overall lethality; raises or lowers how long battles last. */
const PACE = 1.6;
const HP_STAR = [1, 1.8, 3.24];
const ATK_STAR = [1, 1.5, 2.25];

export type Team = 0 | 1;

export interface FighterSpec {
  uid: number;
  id: string;
  star: Star;
  items: string[];
  /** Cell in the owner's own frame, always on the home half. */
  cell: number;
}

/** Marks on the table that help whoever stands on them. */
export type FeatureKind = 'light' | 'shade' | 'box';
export interface Feature {
  /** Cell on the home half. The other half has the same thing in the mirrored place. */
  cell: number;
  kind: FeatureKind;
}

/** Everything about one side besides its cameras. */
export interface Side {
  perks?: readonly string[];
  /** Multiplies health and attack. */
  scale?: number;
}

/** The conditions a battle is fought in. */
export interface Scene {
  /** The assignment everyone is shooting. */
  rule?: string | null;
  features?: readonly Feature[];
  sides?: readonly [Side, Side];
  /** Multiplies every hit. */
  harm?: number;
}

export interface Stats {
  hp: number;
  atk: number;
  speed: number;
  range: number;
  armor: number;
  coat: number;
  power: number;
  crit: number;
  critDmg: number;
  mana: number;
  startMana: number;
}

export interface Buff {
  until: number;
  haste?: number;
  reduce?: number;
  armor?: number;
  coat?: number;
  sureCrit?: boolean;
  bonusFlash?: number;
  healOnHit?: number;
  dodge?: number;
  /** Extra damage taken, from anyone. */
  mark?: number;
  /** Misses whatever it attacks. */
  blind?: boolean;
}

/** Stats from the camera, its stars and its kit, before any traits. */
export function baseStats(def: UnitDef, star: Star, items: readonly string[]): Stats {
  const s: Stats = {
    hp: Math.round(def.hp * HP_STAR[star - 1]),
    atk: Math.round(def.atk * ATK_STAR[star - 1]),
    speed: def.speed,
    range: def.range,
    armor: def.armor,
    coat: def.coat,
    power: 1,
    crit: 0.15,
    critDmg: 1.5,
    mana: def.mana,
    startMana: def.startMana,
  };
  let haste = 1;
  let atk = 1;
  for (const it of items) {
    if (it === 'speedlight') { s.power += 0.25; s.startMana += 15; }
    else if (it === 'grip') haste += 0.3;
    else if (it === 'tripod') s.hp += 250;
    else if (it === 'tele') { s.range += 2; atk += 0.12; }
    else if (it === 'uvfilter') { s.coat += 45; s.hp += 150; }
    else if (it === 'raincover') { s.armor += 45; s.hp += 150; }
    else if (it === 'sdcard') s.startMana += 25;
    else if (it === 'nifty') { atk += 0.2; s.crit += 0.25; }
    else if (it === 'strap') atk += 0.12;
    else if (it === 'ringflash') { s.power += 0.45; s.startMana += 40; }
    else if (it === 'beautydish') { s.power += 0.5; s.range += 2; }
    else if (it === 'motorwinder') { haste += 0.45; atk += 0.2; s.crit += 0.25; }
    else if (it === 'dualslot') { haste += 0.45; s.startMana += 25; }
    else if (it === 'carbontripod') { s.hp += 500; s.armor += 55; }
    else if (it === 'sandbag') s.hp += 500;
    else if (it === 'housing') { s.armor += 75; s.coat += 75; s.hp += 350; }
    else if (it === 'polariser') { s.coat += 55; s.hp += 200; s.power += 0.3; }
    else if (it === 'cineprime') { s.range += 2; atk += 0.4; s.crit += 0.3; s.critDmg += 0.4; }
    else if (it === 'luckystrap') { atk += 0.35; s.crit += 0.3; }
    else if (it === 'monopod') { s.hp += 350; atk += 0.2; }
    else if (it === 'backupdrive') { s.startMana += 30; s.hp += 200; }
    else if (it === 'mirrorbox') s.hp += 200;
    else if (it === 'digiback') atk += 0.15;
    else if (it === 'helmet') { s.armor += 25; s.coat += 25; }
    else if (it === 'propellers') haste += 0.15;
    else if (it === 'cinecage') s.power += 0.15;
    else if (it === 'instantback') s.hp += 150;
    else if (it === 'reddot') atk += 0.1;
    else if (it === 'leakytape') s.crit += 0.1;
  }
  s.speed *= haste;
  s.atk = Math.round(s.atk * atk);
  return s;
}

const countOf = (items: readonly string[], id: string) => items.filter((i) => i === id).length;

export class Fighter {
  readonly uid: number;
  readonly def: UnitDef;
  readonly star: Star;
  readonly team: Team;
  readonly items: readonly string[];
  readonly traits: readonly TraitId[];
  cell: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  range: number;
  armor: number;
  coat: number;
  power: number;
  crit: number;
  critDmg: number;
  mana: number;
  maxMana: number;

  // from traits and kit
  dodge = 0;
  reduce = 0;
  pierce = 0;
  splash = 0;
  trackPerHit = 0;
  damageAmp = 1;
  reflect = 0;
  brick = 0;
  stunImmune = false;
  lifesteal = 0;
  regenPerSec = 0;
  manaPerSec = 0;
  manaPerHit = 10;
  leaps = false;
  trackCap = 10;
  /** Share of the target's coating that abilities ignore. */
  abilityPierce = 0;
  /** Exposure handed back after an ability. */
  refund = 0;
  /** Share of max health the whole team heals when this one uses its ability. */
  castHeal = 0;
  /** Exposure the rest of the team gains when this one uses its ability. */
  gift = 0;
  reflectFlash = 0;
  /** Share of max health to come back with after a first knockout. */
  spareLife = 0;
  lastStand = false;
  everyThird = false;
  /** Less damage from short-range attackers. */
  meleeGuard = 0;
  lightLeak = 0;
  drain = 0;
  mark = 0;
  healBoost = 1;
  /** How fast exposure builds up. */
  charge = 1;

  // live state
  alive = true;
  target: Fighter | null = null;
  busyUntil = START_DELAY;
  nextAttack = START_DELAY;
  stunUntil = 0;
  manaLockUntil = 0;
  trackStacks = 0;
  private swings = 0;
  buffs: Buff[] = [];
  shields: { amount: number; until: number }[] = [];

  // battle report
  dealt = 0;
  taken = 0;
  healed = 0;
  kills = 0;
  /** The hardest single hit it landed. */
  best = 0;
  tookFlash = 0;
  /** Times it used its ability. */
  casts = 0;
  /** When it was knocked out. */
  fell: number | null = null;
  /** Gains no exposure because someone saw to that. */
  mutedUntil = 0;

  constructor(spec: FighterSpec, team: Team, perks: readonly string[] = []) {
    this.uid = spec.uid;
    this.def = unitDef(spec.id);
    this.star = spec.star;
    this.team = team;
    this.items = spec.items;
    this.traits = traitIds(spec.id, perks, spec.items);
    this.cell = team === 0 ? spec.cell : rotateCell(spec.cell);
    const s = baseStats(this.def, spec.star, spec.items);
    this.hp = this.maxHp = s.hp;
    this.atk = s.atk;
    this.speed = s.speed;
    this.range = s.range;
    this.armor = s.armor;
    this.coat = s.coat;
    this.power = s.power;
    this.crit = s.crit;
    this.critDmg = s.critDmg;
    this.mana = s.startMana;
    this.maxMana = s.mana;
    const n = (id: string) => countOf(spec.items, id);
    this.stunImmune = n('tripod') + n('carbontripod') + n('sandbag') > 0 || (this.def.big ?? 1) > 1.5;
    this.lifesteal = 0.2 * n('strap') + 0.35 * n('luckystrap');
    this.regenPerSec = 0.025 * n('cloth') + 0.03 * n('sandbag');
    this.lastStand = n('sandbag') > 0;
    this.manaPerHit += 5 * n('sdcard') + 10 * n('dualslot');
    this.refund = 25 * n('ringflash');
    this.abilityPierce = n('beautydish') ? 0.5 : 0;
    this.everyThird = n('motorwinder') > 0;
    this.reflectFlash = Math.min(0.7, 0.35 * n('polariser'));
    this.spareLife = n('monopod') ? 0.35 : 0;
    this.castHeal = 0.07 * n('backupdrive');
    this.leaps = this.has('rangefinder');
  }

  has(trait: TraitId): boolean {
    return this.traits.includes(trait);
  }

  /** Change health and attack together, before the battle starts. */
  grow(hp: number, atk = hp) {
    this.maxHp *= hp;
    this.hp = this.maxHp;
    this.atk *= atk;
  }

  /** Count an attack. True for every third one of a camera that hits twice then. */
  swing(): boolean {
    return ++this.swings % 3 === 0 && this.everyThird;
  }

  /** Ability number for the current star level. */
  val(key: string): number {
    return this.def.ability.values[key][this.star - 1];
  }

  /** Ability number scaled by ability power. */
  pow(key: string): number {
    return this.val(key) * this.power;
  }

  buffSum(key: 'haste' | 'reduce' | 'armor' | 'coat' | 'bonusFlash' | 'healOnHit' | 'dodge' | 'mark'): number {
    let sum = 0;
    for (const b of this.buffs) sum += b[key] ?? 0;
    return sum;
  }

  get shield(): number {
    let sum = 0;
    for (const s of this.shields) sum += s.amount;
    return sum;
  }

  get attackSpeed(): number {
    const haste = 1 + this.buffSum('haste') + this.trackStacks * this.trackPerHit;
    return Math.min(MAX_SPEED, this.speed * Math.max(0.2, haste));
  }
}

interface Scheduled {
  at: number;
  seq: number;
  run: () => void;
  casting?: number;
}

export class Combat {
  time = 0;
  over = false;
  winner: Team | null = null;
  /** How the battle went: the health each side had left every half second, and who fell when. */
  readonly course: { at: number; left: [number, number] }[] = [];
  readonly falls: { at: number; uid: number; by: number }[] = [];
  private steps = 0;
  readonly fighters: Fighter[] = [];
  readonly rng: Rng;
  private readonly grid: (Fighter | null)[] = new Array(CELLS).fill(null);
  private queue: Scheduled[] = [];
  private events: CombatEvent[] = [];
  private seq = 0;
  /** Whose ability is running, so that whatever it shows can be told apart. */
  private casting: number | undefined;
  private readonly healAmp: [number, number] = [1, 1];
  /** Attack speed a team gains whenever one of its Kodakks is knocked out. */
  private readonly filmPop: [number, number] = [0, 0];
  private overtimeAt = OVERTIME_AT;
  private takeAmp = 1;
  private abilityAmp = 1;
  private attackAmp = 1;
  /** Who has yet to get back up after a first knockout, in an encore. */
  private readonly encore: [boolean, boolean] = [false, false];
  readonly rule: string | null;
  readonly features = new Map<number, FeatureKind>();
  readonly traits: [ActiveTrait[], ActiveTrait[]] = [[], []];
  readonly pairs: [PairDef[], PairDef[]] = [[], []];

  /**
   * `flip` shows the same battle from the other side of the table: the first team is number 1 and stands on the right.
   * Blow for blow nothing else is different, so that two people can each see their own team on the left.
   */
  constructor(a: readonly FighterSpec[], b: readonly FighterSpec[], seed: number, scene: Scene = {}, flip = false) {
    this.rng = new Rng(seed);
    this.rule = scene.rule ?? null;
    this.takeAmp = scene.harm ?? 1;
    for (const { cell, kind } of scene.features ?? []) {
      this.features.set(cell, kind);
      this.features.set(rotateCell(cell), kind);
    }
    const teams: readonly Team[] = flip ? [1, 0] : [0, 1];
    for (const [i, specs] of [a, b].entries()) {
      for (const spec of specs) {
        const f = new Fighter(spec, teams[i], scene.sides?.[i].perks);
        if (this.grid[f.cell]) throw new Error(`Two cameras share cell ${f.cell}`);
        this.grid[f.cell] = f;
        this.fighters.push(f);
      }
    }
    for (const [i, team] of teams.entries()) {
      const side = scene.sides?.[i] ?? {};
      this.applyTraits(team, side.perks ?? []);
      this.applyPerks(team, side);
      this.applyPairs(team);
    }
    this.applyRule();
    for (const f of this.fighters) f.mana = Math.min(f.mana, f.maxMana);
    this.after(DT, () => this.leapAll());
    for (const f of this.fighters) {
      if (f.items.includes('carbontripod')) this.after(DT, () => this.shield(f, f, f.maxHp * 0.25, 8));
    }
  }

  // ------------------------------------------------------------ setup

  private applyTraits(team: Team, perks: readonly string[]) {
    const mine = this.fighters.filter((f) => f.team === team);
    this.traits[team] = traitsOf(mine.map((f) => ({ id: f.def.id, items: f.items })), perks);
    for (const { id, level } of this.traits[team]) {
      if (!level) continue;
      const at = <T>(...v: T[]) => v[Math.min(level, v.length) - 1];
      const own = mine.filter((f) => f.has(id));
      switch (id) {
        case 'cannon': own.forEach((f) => (f.splash = at(0.4, 1, 1.7))); break;
        case 'nikkon': own.forEach((f) => { f.pierce = at(0.35, 0.75, 1); if (level > 2) f.damageAmp *= 1.4; }); break;
        case 'sonny': own.forEach((f) => { f.trackPerHit = at(0.05, 0.13, 0.32); f.trackCap = at(10, 10, 99); }); break;
        case 'fudgifilm': own.forEach((f) => (f.power += at(0.25, 0.9, 2))); break;
        case 'leeka': own.forEach((f) => (f.damageAmp *= at(1.3, 1.75))); break;
        case 'hassleblad': own.forEach((f) => (f.mana += at(45, 999))); break;
        case 'polaroyd': this.healAmp[team] += at(0.4, 0.9); break;
        case 'gobro': own.forEach((f) => { f.reflect = at(0.2, 0.35); f.stunImmune = true; }); break;
        case 'redd': own.forEach((f) => { f.maxHp += 300; f.hp = f.maxHp; f.power += 0.3; }); break;
        case 'pentacks': own.forEach((f) => (f.brick = at(0.5, 1.2))); break;
        case 'olympuss':
          mine.forEach((f) => { const n = f.has('olympuss') ? at(40, 90) : at(15, 30); f.armor += n; f.coat += n; });
          break;
        case 'slr': own.forEach((f) => { f.grow(1 + at(0.25, 0.65, 1.7), 1); if (level > 2) f.stunImmune = true; }); break;
        case 'mirrorless': own.forEach((f) => (f.speed *= 1 + at(0.4, 0.75, 1.25))); break;
        case 'compact': own.forEach((f) => (f.dodge = at(0.3, 0.5, 0.7))); break;
        case 'rangefinder':
          own.forEach((f) => { f.crit += at(0.3, 0.5, 0.7); f.critDmg += at(0, 0.4, 0.9); });
          break;
        case 'medium':
          own.forEach((f) => { f.atk *= 1 + at(0.25, 0.6, 1.1); f.power += at(0.25, 0.6, 1.1); });
          break;
        case 'instant': {
          const share = at(0.02, 0.04, 0.08);
          const pulse = () => {
            for (const f of mine) if (f.alive) this.heal(f, f, f.maxHp * share);
            this.after(2, pulse);
          };
          this.after(2, pulse);
          break;
        }
        case 'action': own.forEach((f) => (f.reduce = at(0.15, 0.3, 0.42))); break;
        case 'cinema': own.forEach((f) => (f.manaPerSec = at(7, 15, 21))); break;
        case 'kodakk': this.filmPop[team] = at(0.18, 0.32); break;
        case 'djeye': own.forEach((f) => (f.mark = at(0.12, 0.28))); break;
        case 'loggitek': own.forEach((f) => (f.drain = at(8, 20))); break;
        case 'drone': own.forEach((f) => { f.meleeGuard = at(0.2, 0.4, 0.7); f.speed *= at(1, 1.2, 1.5); }); break;
        case 'toy': own.forEach((f) => (f.lightLeak = at(0.2, 0.4, 0.65))); break;
        case 'webcam': own.forEach((f) => (f.gift = at(8, 14, 22))); break;
      }
    }
  }

  private applyPerks(team: Team, side: Side) {
    const mine = this.fighters.filter((f) => f.team === team);
    if (side.scale && side.scale !== 1) mine.forEach((f) => f.grow(side.scale!));
    for (const id of side.perks ?? []) {
      const base = perkBase(id);
      const two = base !== id;
      if (base === 'preroll') mine.forEach((f) => (f.mana += two ? 45 : 20));
      else if (base === 'wide') mine.forEach((f) => f.grow(two ? 0.88 : 0.92));
      else if (base === 'vintage') mine.forEach((f) => f.def.cost <= 2 && f.grow(two ? 1.4 : 1.2));
      else if (base === 'darkroom') mine.forEach((f) => (f.regenPerSec += two ? 0.035 : 0.015));
      else if (base === 'contact') {
        const on = this.traits[team].filter((t) => t.level).length;
        mine.forEach((f) => (f.speed *= 1 + (two ? 0.08 : 0.04) * on));
      } else if (base === 'hero') {
        [...mine].sort((a, b) => b.def.cost * 3 ** b.star - a.def.cost * 3 ** a.star || a.uid - b.uid)[0]?.grow(two ? 1.8 : 1.4);
      } else if (two && base === 'party') mine.forEach((f) => (f.has('toy') || f.has('webcam')) && f.grow(1.2));
      else if (PERK_BY_ID[id].grow) mine.forEach((f) => f.has(PERK_BY_ID[id].also![0]) && f.grow(1 + PERK_BY_ID[id].grow![Number(two)]));
    }
  }

  private applyPairs(team: Team) {
    const mine = this.fighters.filter((f) => f.team === team);
    this.pairs[team] = pairsIn(mine.map((f) => f.def.id));
    for (const p of this.pairs[team]) {
      for (const f of mine) {
        if (f.def.id !== p.a && f.def.id !== p.b) continue;
        switch (p.id) {
          case 'rivals': f.speed *= 1.3; break;
          case 'legends': f.crit += 0.3; break;
          case 'moonwalk': f.mana += 40; break;
          case 'party': f.healBoost *= 1.5; break;
          case 'disposable': f.spareLife = Math.max(f.spareLife, 0.3); break;
          case 'airsea': f.reduce = 1 - (1 - f.reduce) * 0.8; break;
          case 'filmcrew': f.power += 0.3; break;
          case 'callfromhome': f.grow(1.35, 1); break;
          case 'grandparents': f.grow(1.25); break;
          case 'heavy': f.armor += 60; f.coat += 60; break;
        }
      }
    }
  }

  private applyRule() {
    const all = this.fighters;
    switch (this.rule) {
      case 'golden': all.forEach((f) => (f.charge = 1.5)); this.takeAmp *= 1.15; break;
      case 'rain': all.forEach((f) => { f.armor += 40; f.grow(1.1, 1); }); break;
      case 'battery': all.forEach((f) => { f.speed *= 0.7; f.atk *= 1.45; }); break;
      case 'carpet': all.forEach((f) => f.def.cost >= 4 && f.grow(1.2)); break;
      case 'streetday': all.forEach((f) => (f.dodge += 0.15)); break;
      case 'wedding': this.healAmp[0] *= 1.5; this.healAmp[1] *= 1.5; break;
      case 'sports': all.forEach((f) => (f.speed *= 1.3)); break;
      case 'museum': this.abilityAmp = 0.65; this.attackAmp = 1.2; break;
      case 'exposure': this.abilityAmp = 1.3; this.overtimeAt = 14; break;
      case 'lowgrav': all.forEach((f) => (f.leaps = true)); break;
      case 'encore': this.encore.fill(true); break;
      case 'soundcheck': {
        const drop = () => {
          this.emit({ t: 'beat' });
          for (const f of this.fighters) if (f.alive) f.buffs.push({ until: this.time + 2, haste: 0.7 });
          this.after(6, drop);
        };
        this.after(6, drop);
        break;
      }
      case 'bigfive': all.forEach((f) => f.star > 1 && f.grow(1.2)); break;
      case 'waterhole': all.forEach((f) => (f.regenPerSec += 0.02)); break;
      case 'schoolrun': all.forEach((f) => f.star === 1 && f.grow(1.35)); break;
    }
  }

  private leapAll() {
    for (const f of this.fighters) {
      if (!f.alive || !f.leaps) continue;
      // Land beside whichever enemy stands deepest in their own half.
      const enemies = this.enemiesOf(f);
      const depth = (e: Fighter) => (e.team === 0 ? COLS - colOf(e.cell) : colOf(e.cell));
      enemies.sort((p, q) => depth(q) - depth(p) || dist(q.cell, f.cell) - dist(p.cell, f.cell));
      for (const e of enemies) {
        const spots = NEIGHBOURS[e.cell].filter((c) => !this.grid[c]);
        if (f.team === 1) spots.reverse();
        if (!spots.length) continue;
        spots.sort((p, q) => dist(q, f.cell) - dist(p, f.cell));
        const from = f.cell;
        this.relocate(f, spots[0]);
        f.target = e;
        f.busyUntil = this.time + 0.7;
        this.emit({ t: 'leap', uid: f.uid, from, to: f.cell, dur: 0.6 });
        break;
      }
    }
  }

  /** Give cameras each other's places, all at once. */
  shuffle(list: readonly Fighter[], order: readonly Fighter[], dur: number) {
    const cells = order.map((f) => f.cell);
    for (const f of list) this.grid[f.cell] = null;
    list.forEach((f, i) => {
      const from = f.cell;
      f.cell = cells[i];
      this.grid[f.cell] = f;
      f.target = null;
      f.busyUntil = Math.max(f.busyUntil, this.time + dur);
      if (from !== f.cell) this.emit({ t: 'leap', uid: f.uid, from, to: f.cell, dur });
    });
  }

  /** Jump to the free cell beside a target that is nearest to where it came from. False if there is none. */
  jump(f: Fighter, target: Fighter, dur: number): boolean {
    const spots = NEIGHBOURS[target.cell].filter((c) => !this.grid[c] || c === f.cell);
    if (f.team === 1) spots.reverse();
    const to = spots.sort((p, q) => dist(p, f.cell) - dist(q, f.cell))[0];
    if (to === undefined) return false;
    const from = f.cell;
    if (to !== from) {
      this.relocate(f, to);
      this.emit({ t: 'leap', uid: f.uid, from, to, dur });
    }
    f.target = target;
    f.busyUntil = this.time + dur + 0.1;
    return true;
  }

  /** Enlarge a camera in the middle of a battle. */
  enlarge(f: Fighter, by: number) {
    f.grow(by);
    this.emit({ t: 'grow', uid: f.uid, by });
  }

  // ------------------------------------------------------------ queries used by abilities

  emit(e: CombatEvent) {
    this.events.push(e.t === 'fx' && this.casting !== undefined ? { ...e, by: this.casting } : e);
  }

  after(delay: number, run: () => void) {
    this.queue.push({ at: this.time + delay, seq: this.seq++, run, casting: this.casting });
  }

  enemiesOf(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.alive && o.team !== f.team);
  }

  alliesOf(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.alive && o.team === f.team);
  }

  enemiesNear(f: Fighter, cell: number, radius: number): Fighter[] {
    return this.enemiesOf(f).filter((e) => dist(cell, e.cell) <= radius);
  }

  /** The cell that catches the most enemies within radius, preferring ones a camera stands on. */
  busiestCell(f: Fighter, radius: number): number {
    const enemies = this.enemiesOf(f);
    let best = enemies[0]?.cell ?? f.cell;
    let bestScore = -1;
    for (const e of enemies) {
      const score = enemies.reduce((n, o) => n + (dist(e.cell, o.cell) <= radius ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        best = e.cell;
      }
    }
    return best;
  }

  /** Enemies standing close to the ray from f through a cell. */
  enemiesInLine(f: Fighter, through: number, length = 20): Fighter[] {
    const o = cellPos(f.cell);
    const p = cellPos(through);
    const len = away(p, o) || 1;
    const dx = (p.x - o.x) / len;
    const dz = (p.z - o.z) / len;
    return this.enemiesOf(f).filter((e) => {
      const q = cellPos(e.cell);
      const along = (q.x - o.x) * dx + (q.z - o.z) * dz;
      const off = Math.abs((q.x - o.x) * dz - (q.z - o.z) * dx);
      return along > 0 && along <= length && off < PITCH * 0.62;
    });
  }

  // ------------------------------------------------------------ effects

  damage(src: Fighter, dst: Fighter, amount: number, kind: DamageKind,
    opts: { crit?: boolean; source?: 'attack' | 'ability' | 'other' } = {}): boolean {
    if (!dst.alive || this.over) return false;
    const source = opts.source ?? 'other';
    let n = amount * src.damageAmp * PACE * this.takeAmp * (1 + dst.buffSum('mark'));
    if (source === 'ability') n *= this.abilityAmp;
    else if (source === 'attack') n *= this.attackAmp;
    if (this.time > this.overtimeAt) n *= 1 + (this.time - this.overtimeAt) * 0.2;
    if (this.features.get(src.cell) === 'box' && source !== 'other') n *= 1.2;
    if (this.features.get(dst.cell) === 'shade') n *= 0.8;
    if (dst.meleeGuard && src.range <= 1) n *= 1 - dst.meleeGuard;
    if (kind !== 'true') {
      const guard = kind === 'shot' ? dst.armor + dst.buffSum('armor') : dst.coat + dst.buffSum('coat');
      const through = Math.max(src.pierce, kind === 'flash' && source === 'ability' ? src.abilityPierce : 0);
      n *= 100 / (100 + Math.max(0, guard) * (1 - through));
    }
    n *= (1 - dst.reduce) * (1 - Math.min(0.6, dst.buffSum('reduce')));

    let left = n;
    for (const s of dst.shields) {
      const used = Math.min(s.amount, left);
      s.amount -= used;
      left -= used;
      if (left <= 0) break;
    }
    dst.shields = dst.shields.filter((s) => s.amount > 0.01);
    dst.hp -= left;
    const counted = Math.min(n, n - left + Math.max(0, left + Math.min(0, dst.hp)));
    src.dealt += counted;
    dst.taken += counted;
    if (kind === 'flash') dst.tookFlash += counted;
    src.best = Math.max(src.best, n);
    this.emit({ t: 'damage', uid: dst.uid, src: src.uid, amount: n, kind, crit: !!opts.crit, source });

    if (src.lifesteal && src.alive && source !== 'other') this.heal(src, src, n * src.lifesteal, true);
    this.gainMana(dst, Math.min(20, (n / dst.maxHp) * 70));

    if (dst.hp <= 0 && dst.spareLife) {
      dst.hp = dst.maxHp * dst.spareLife;
      dst.spareLife = 0;
      this.emit({ t: 'save', uid: dst.uid });
      return false;
    }
    if (dst.hp <= 0 && this.encore[dst.team]) {
      this.encore[dst.team] = false;
      dst.hp = dst.maxHp * 0.6;
      this.emit({ t: 'save', uid: dst.uid });
      return false;
    }
    if (dst.hp <= 0) {
      this.kill(dst, src);
      return true;
    }
    if (dst.brick && dst.hp < dst.maxHp * 0.4) {
      const size = dst.maxHp * dst.brick;
      dst.brick = 0;
      this.shield(dst, dst, size, 6);
    }
    const back = dst.reflect + (kind === 'flash' ? dst.reflectFlash : 0);
    if (src.mark && source !== 'other' && src.team !== dst.team) this.brand(dst, src.mark, 3);
    if (back && source !== 'other') this.damage(dst, src, n * back, 'flash');
    return false;
  }

  /** Make a camera take more damage from everyone. Only the strongest mark counts. */
  brand(dst: Fighter, share: number, seconds: number) {
    const now = dst.buffs.find((b) => b.mark !== undefined);
    if (now && now.mark! > share) return;
    dst.buffs = dst.buffs.filter((b) => b !== now);
    dst.buffs.push({ until: this.time + seconds, mark: share });
  }

  heal(src: Fighter, dst: Fighter, amount: number, quiet = false) {
    if (!dst.alive) return;
    const n = Math.min(amount * this.healAmp[dst.team] * src.healBoost, dst.maxHp - dst.hp);
    if (n <= 0) return;
    dst.hp += n;
    src.healed += n;
    if (!quiet && n >= 1) this.emit({ t: 'heal', uid: dst.uid, amount: n });
  }

  shield(src: Fighter, dst: Fighter, amount: number, seconds: number) {
    if (!dst.alive) return;
    const n = amount * this.healAmp[dst.team] * src.healBoost;
    dst.shields.push({ amount: n, until: this.time + seconds });
    src.healed += n;
    this.emit({ t: 'shield', uid: dst.uid, amount: n, dur: seconds });
  }

  stun(dst: Fighter, seconds: number, floating = false) {
    if (!dst.alive || dst.stunImmune) return;
    dst.stunUntil = Math.max(dst.stunUntil, this.time + seconds);
    this.emit({ t: 'stun', uid: dst.uid, dur: seconds, floating });
  }

  gainMana(f: Fighter, amount: number) {
    if (f.alive && this.time >= f.manaLockUntil) f.mana = Math.min(f.maxMana, f.mana + amount * f.charge);
  }

  private kill(f: Fighter, by: Fighter) {
    f.alive = false;
    f.fell = this.time;
    f.hp = 0;
    f.shields = [];
    this.grid[f.cell] = null;
    if (by.team !== f.team) by.kills++;
    this.emit({ t: 'death', uid: f.uid, src: by.uid });
    this.falls.push({ at: this.time, uid: f.uid, by: by.uid });
    const pop = this.filmPop[f.team];
    if (pop && f.has('kodakk')) for (const a of this.fighters) if (a.alive && a.team === f.team) a.speed *= 1 + pop;
  }

  private relocate(f: Fighter, cell: number) {
    this.grid[f.cell] = null;
    f.cell = cell;
    this.grid[cell] = f;
  }

  // ------------------------------------------------------------ main loop

  /** Advance one tick and return what happened. The array is only valid until the next call. */
  step(): CombatEvent[] {
    this.events = [];
    if (this.over) return this.events;
    if (this.steps++ % 10 === 0) this.note();
    const before = this.time;
    this.time += DT;
    if (before <= this.overtimeAt && this.time > this.overtimeAt) this.emit({ t: 'overtime' });

    const due = this.queue.filter((q) => q.at <= this.time + 1e-9);
    if (due.length) {
      this.queue = this.queue.filter((q) => q.at > this.time + 1e-9);
      due.sort((a, b) => a.at - b.at || a.seq - b.seq);
      for (const q of due) {
        this.casting = q.casting;
        q.run();
      }
      this.casting = undefined;
    }

    // Toss a coin for who acts first so neither side gets an edge.
    const n = this.fighters.length;
    const forwards = this.rng.next() < 0.5;
    for (let i = 0; i < n; i++) {
      const f = this.fighters[forwards ? i : n - 1 - i];
      if (f.alive) this.act(f);
    }
    this.checkEnd();
    return this.events;
  }

  /** Run to the end without a view. */
  private note() {
    const left: [number, number] = [0, 0];
    for (const f of this.fighters) if (f.alive) left[f.team] += f.hp + f.shield;
    this.course.push({ at: this.time, left });
  }

  finish(): this {
    while (!this.over) this.step();
    return this;
  }

  private act(f: Fighter) {
    if (f.buffs.length) f.buffs = f.buffs.filter((b) => b.until > this.time);
    if (f.shields.length) f.shields = f.shields.filter((s) => s.until > this.time);
    if (f.regenPerSec) this.heal(f, f, f.maxHp * f.regenPerSec * DT * (f.lastStand && f.hp < f.maxHp / 2 ? 2 : 1), true);
    if (this.time > START_DELAY && this.features.get(f.cell) === 'light') this.gainMana(f, 7 * DT);
    if (f.manaPerSec && this.time > START_DELAY) this.gainMana(f, f.manaPerSec * DT);
    if (this.time < f.stunUntil || this.time < f.busyUntil) return;

    if (!f.target?.alive || dist(f.cell, f.target.cell) > f.range) f.target = this.nearestEnemy(f);
    const target = f.target;
    if (!target) return;

    if (f.mana >= f.maxMana && dist(f.cell, target.cell) <= Math.max(f.range, 2)) {
      f.mana = 0;
      f.casts++;
      f.busyUntil = this.time + 0.4;
      this.emit({ t: 'cast', uid: f.uid, target: target.uid });
      this.casting = f.uid;
      castAbility(this, f, target);
      this.casting = undefined;
      if (f.refund) f.mana = Math.min(f.maxMana, f.refund);
      if (f.castHeal) for (const a of this.alliesOf(f)) this.heal(f, a, a.maxHp * f.castHeal);
      if (f.gift) for (const a of this.alliesOf(f)) if (a !== f) this.gainMana(a, f.gift);
      return;
    }
    if (dist(f.cell, target.cell) <= f.range) {
      if (this.time >= f.nextAttack) this.attack(f, target);
      return;
    }
    this.walk(f, target);
  }

  private nearestEnemy(f: Fighter): Fighter | null {
    let best: Fighter | null = null;
    let bestKey = Infinity;
    for (const e of this.fighters) {
      if (!e.alive || e.team === f.team) continue;
      const a = cellPos(f.cell);
      const b = cellPos(e.cell);
      const key = dist(f.cell, e.cell) * 100 + away(a, b);
      if (key < bestKey) {
        bestKey = key;
        best = e;
      }
    }
    return best;
  }

  private attack(f: Fighter, target: Fighter) {
    const period = 1 / f.attackSpeed;
    f.nextAttack = this.time + period;
    const gap = dist(f.cell, target.cell);
    const ranged = f.range > 1;
    const windup = Math.min(0.16, period * 0.4);
    const travel = ranged ? 0.05 + gap * 0.045 : 0;
    this.emit({ t: 'attack', uid: f.uid, target: target.uid, ranged, windup, travel });
    this.gainMana(f, f.manaPerHit);
    if (f.trackPerHit) f.trackStacks = Math.min(f.trackCap, f.trackStacks + 1);
    this.after(windup + travel, () => this.land(f, target));
    if (f.swing()) this.after(windup + travel + 0.1, () => this.land(f, target));
  }

  private land(f: Fighter, target: Fighter) {
    if (!target.alive || (!f.alive && f.range <= 1)) return;
    const dodge = Math.min(0.8, target.dodge + target.buffSum('dodge'));
    if (f.buffs.some((b) => b.blind) || (dodge && this.rng.next() < dodge)) {
      this.emit({ t: 'dodge', uid: target.uid });
      return;
    }
    const crit = f.buffs.some((b) => b.sureCrit) || this.rng.next() < f.crit;
    const leak = f.lightLeak && this.rng.next() < f.lightLeak ? 2.5 : 1;
    const amount = f.atk * (crit ? f.critDmg : 1) * leak;
    if (f.drain) target.mana = Math.max(0, target.mana - f.drain);
    const bonus = f.buffSum('bonusFlash');
    const mend = f.buffSum('healOnHit');
    this.damage(f, target, amount, 'shot', { crit: crit || leak > 1, source: 'attack' });
    if (bonus) this.damage(f, target, bonus, 'flash', { source: 'attack' });
    if (mend) this.heal(f, f, mend);
    if (f.splash) {
      this.emit({ t: 'fx', kind: 'splash', cell: target.cell, radius: 1 });
      for (const e of this.enemiesNear(f, target.cell, 1)) {
        if (e !== target) this.damage(f, e, amount * f.splash, 'shot');
      }
    }
  }

  /** One hex along the shortest free path to somewhere the target is in range. */
  private walk(f: Fighter, target: Fighter) {
    const next = this.pathStep(f, target.cell);
    if (next < 0) {
      f.busyUntil = this.time + 0.15;
      return;
    }
    const from = f.cell;
    this.relocate(f, next);
    f.busyUntil = this.time + MOVE_TIME;
    this.emit({ t: 'move', uid: f.uid, from, to: next, dur: MOVE_TIME });
  }

  private pathStep(f: Fighter, goal: number): number {
    const first = new Int16Array(CELLS).fill(-1);
    first[f.cell] = f.cell;
    // Each side scans in its own mirrored order, otherwise ties would favour one team.
    const around = (c: number) => (f.team === 0 ? NEIGHBOURS[c] : [...NEIGHBOURS[c]].reverse());
    let frontier = [f.cell];
    while (frontier.length) {
      const nextFrontier: number[] = [];
      for (const c of frontier) {
        for (const n of around(c)) {
          if (first[n] >= 0 || this.grid[n]) continue;
          first[n] = c === f.cell ? n : first[c];
          if (dist(n, goal) <= f.range) return first[n];
          nextFrontier.push(n);
        }
      }
      // Prefer cells that head towards the goal so paths look purposeful.
      nextFrontier.sort((a, b) => dist(a, goal) - dist(b, goal));
      frontier = nextFrontier;
    }
    const open = around(f.cell).filter((c) => !this.grid[c] && dist(c, goal) < dist(f.cell, goal));
    return open.length ? open[0] : -1;
  }

  private checkEnd() {
    const alive: [number, number] = [0, 0];
    const share: [number, number] = [0, 0];
    for (const f of this.fighters) {
      if (!f.alive) continue;
      alive[f.team]++;
      share[f.team] += f.hp / f.maxHp;
    }
    if (alive[0] && alive[1] && this.time < HARD_CAP) return;
    this.over = true;
    if (!alive[0] && !alive[1]) this.winner = null;
    else if (!alive[0]) this.winner = 1;
    else if (!alive[1]) this.winner = 0;
    else this.winner = share[0] === share[1] ? null : share[0] > share[1] ? 0 : 1;
    this.note();
    this.emit({ t: 'end', winner: this.winner });
  }
}
