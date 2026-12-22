import { describe, expect, it } from 'vitest';
import { ALL_ITEMS } from '../src/data/items';
import { ASSIGNMENTS, PAIRS } from '../src/data/choices';
import { TRAITS, traitsOf } from '../src/data/traits';
import { UNITS, WILD } from '../src/data/units';
import { hasAbility } from '../src/sim/abilities';
import { Combat, baseStats } from '../src/sim/combat';
import type { FighterSpec, Scene } from '../src/sim/combat';
import { CELLS, NEIGHBOURS, cellPos, dist, isHomeCell, rotateCell } from '../src/sim/hex';

const spec = (uid: number, id: string, cell: number, star: 1 | 2 | 3 = 1, items: string[] = []): FighterSpec => ({ uid, id, star, items, cell });

describe('hex board', () => {
  it('rotates onto itself exactly', () => {
    for (let c = 0; c < CELLS; c++) {
      const a = cellPos(c);
      const b = cellPos(rotateCell(c));
      expect(b.x).toBeCloseTo(-a.x);
      expect(b.z).toBeCloseTo(-a.z);
      expect(isHomeCell(c)).not.toBe(isHomeCell(rotateCell(c)));
    }
  });
  it('has neighbours at one pitch', () => {
    for (let c = 0; c < CELLS; c++) {
      for (const n of NEIGHBOURS[c]) {
        const a = cellPos(c);
        const b = cellPos(n);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1.55);
        expect(dist(n, c)).toBe(1);
      }
    }
  });
});

describe('data', () => {
  it('gives every camera an ability whose text placeholders all resolve', () => {
    for (const u of [...UNITS, ...WILD]) {
      expect(hasAbility(u.id), u.id).toBe(true);
      const keys = [...u.ability.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      for (const k of keys) expect(u.ability.values[k], `${u.id}.${k}`).toHaveLength(3);
      expect(Object.keys(u.ability.values).sort()).toEqual([...new Set(keys)].sort());
    }
  });
  it('makes every trait breakpoint reachable', () => {
    for (const t of Object.values(TRAITS)) {
      const have = UNITS.filter((u) => u.brand === t.id || (u.classes as string[]).includes(t.id)).length;
      expect(have, t.id).toBeGreaterThanOrEqual(t.levels.at(-1)!.need);
    }
  });
  it('counts duplicates once', () => {
    expect(traitsOf(['aewon', 'aewon']).find((t) => t.id === 'cannon')).toMatchObject({ count: 1, level: 0 });
  });
});

describe('combat', () => {
  const teamA = [spec(1, 'aewon', 11), spec(2, 'instacks', 8), spec(3, 'x100vee', 19), spec(4, 'geefx', 16)];
  const teamB = [spec(11, 'zee9', 8), spec(12, 'kay1000', 11), spec(13, 'maxx', 19), spec(14, 'fxtree', 16)];

  it('is deterministic', () => {
    const log = () => {
      const c = new Combat(teamA, teamB, 5);
      const out: string[] = [];
      while (!c.over) out.push(JSON.stringify(c.step()));
      return out.join('\n');
    };
    expect(log()).toBe(log());
  });

  it('ends every one-on-one, with each camera able to use its ability', () => {
    for (const u of UNITS) {
      const c = new Combat([spec(1, u.id, 11, 2)], [spec(2, 'tuff', 11, 3, ['cloth', 'raincover'])], 9);
      let casts = 0;
      while (!c.over) for (const e of c.step()) if (e.t === 'cast' && e.uid === 1) casts++;
      expect(casts, u.id).toBeGreaterThan(0);
      expect(c.time).toBeLessThanOrEqual(50.1);
    }
  });

  it('never stacks two living cameras on one cell or leaves health out of bounds', () => {
    const wide = (base: number) => UNITS.slice(0, 9).map((u, i) => spec(base + i, u.id, Math.floor(i / 4) * 8 + (i % 4)));
    const c = new Combat(wide(1), wide(100), 3);
    while (!c.over) {
      c.step();
      const live = c.fighters.filter((f) => f.alive);
      expect(new Set(live.map((f) => f.cell)).size).toBe(live.length);
      for (const f of live) {
        expect(f.hp).toBeGreaterThan(0);
        expect(f.hp).toBeLessThanOrEqual(f.maxHp + 1e-6);
      }
    }
  });

  it('is fair to both sides in mirror matches', () => {
    let home = 0;
    const n = 200;
    const team = [spec(1, 'aewon', 11), spec(2, 'alfa7', 16), spec(3, 'eff3', 19), spec(4, 'rxhundo', 24)];
    for (let i = 0; i < n; i++) {
      const c = new Combat(team, team.map((s) => ({ ...s, uid: s.uid + 50 })), i * 77 + 1).finish();
      if (c.winner === 0) home++;
    }
    expect(home / n).toBeGreaterThan(0.38);
    expect(home / n).toBeLessThan(0.62);
  });

  it('rangefinders leap behind the enemy', () => {
    const c = new Combat([spec(1, 'emm6', 11)], [spec(2, 'tuff', 11), spec(3, 'alfa7', 16)], 1);
    const leap = [...c.step(), ...c.step()].find((e) => e.t === 'leap');
    expect(leap).toBeDefined();
    expect(dist(c.fighters[0].cell, c.fighters[2].cell)).toBe(1);
  });

  it('GoBros with two on the team cannot be stunned', () => {
    const c = new Combat([spec(1, 'zero12', 11), spec(2, 'maxx', 19)], [spec(3, 'kay1000', 11, 3), spec(4, 'six7', 16, 3)], 2);
    while (!c.over) for (const e of c.step()) if (e.t === 'stun') expect([1, 2]).not.toContain(e.uid);
  });

  it('every kit item changes something', () => {
    const plain = new Combat([spec(1, 'alfa7', 11)], [spec(2, 'tuff', 11)], 1).fighters[0];
    for (const it of ALL_ITEMS) {
      const kitted = new Combat([spec(1, 'alfa7', 11, 1, [it.id])], [spec(2, 'tuff', 11)], 1).fighters[0];
      const pick = (f: typeof plain) => [f.maxHp, f.atk, f.speed, f.range, f.armor, f.coat, f.power, f.crit, f.mana, f.lifesteal, f.regenPerSec, f.manaPerHit, f.stunImmune];
      expect(pick(kitted), it.id).not.toEqual(pick(plain));
    }
    expect(baseStats(UNITS[0], 2, []).hp).toBe(Math.round(UNITS[0].hp * 1.8));
  });

  const play = (scene: Scene, a = teamA, b = teamB) => {
    const c = new Combat(a, b, 5, scene);
    const out: string[] = [];
    while (!c.over) out.push(JSON.stringify(c.step()));
    return { c, log: out.join() };
  };

  it('changes with every assignment', () => {
    const plain = play({}).log;
    for (const a of ASSIGNMENTS) {
      // This one is about the shop, not the battle.
      if (a.id === 'budget') expect(play({ rule: a.id }).log).toBe(plain);
      else if (a.id === 'bigfive') {
        // Only for cameras with more than one star.
        const grown = teamA.map((s) => ({ ...s, star: 2 as const }));
        expect(play({ rule: a.id }).log).toBe(plain);
        expect(play({ rule: a.id }, grown).log).not.toBe(play({}, grown).log);
      } else expect(play({ rule: a.id }).log, a.id).not.toBe(plain);
    }
  });

  it('helps both sides equally with the marks on the table', () => {
    for (const kind of ['light', 'shade', 'box'] as const) {
      const c = new Combat(teamA, teamA.map((s) => ({ ...s, uid: s.uid + 50 })), 5, { features: [{ cell: 11, kind }] });
      expect([...c.features.values()]).toEqual([kind, kind]);
      expect([...c.features.keys()].map(isHomeCell).sort()).toEqual([false, true]);
      expect(play({ features: [{ cell: 11, kind }] }).log, kind).not.toBe(play({}).log);
    }
  });

  it('knows every secret pair, and each one does something', () => {
    for (const p of PAIRS) {
      const both = new Combat([spec(1, p.a, 11), spec(2, p.b, 8)], teamB, 5);
      const alone = [p.a, p.b].map((id) => new Combat([spec(1, id, 11)], teamB, 5).fighters[0]);
      expect(both.pairs[0].map((x) => x.id)).toContain(p.id);
      const pick = (f: (typeof alone)[0]) => [f.maxHp, f.atk, f.speed, f.crit, f.mana, f.power, f.armor, f.reduce, f.spareLife, f.healBoost];
      both.fighters.slice(0, 2).forEach((f, i) => expect(pick(f), `${p.id} ${f.def.id}`).not.toEqual(pick(alone[i])));
    }
  });

  it('a monopod saves its camera once', () => {
    const c = new Combat([spec(1, 'aewon', 11, 1, ['monopod'])], [spec(2, 'zee9', 11, 3)], 4);
    const seen: string[] = [];
    while (!c.over) for (const e of c.step()) if ((e.t === 'save' || e.t === 'death') && e.uid === 1) seen.push(e.t);
    expect(seen).toEqual(['save', 'death']);
  });

  it('announces overtime once', () => {
    const wall = [spec(1, 'tuff', 11, 3, ['housing', 'sandbag', 'carbontripod'])];
    const { log } = play({}, wall, [spec(9, 'tuff', 11, 3, ['housing', 'sandbag', 'carbontripod'])]);
    expect(log.match(/overtime/g)).toHaveLength(1);
  });
});
