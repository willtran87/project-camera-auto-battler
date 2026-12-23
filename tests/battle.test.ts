/** What you see of a battle: props, plates, signs and the note afterwards. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNITS, WILD, unitDef } from '../src/data/units';
import { PROPS } from '../src/render/assets';
import { ModelBatch } from '../src/render/batch';
import type { Model } from '../src/render/modelCodec';
import { Paint } from '../src/render/paint';
import { LOOKS, Shows } from '../src/render/shows';
import type { Moment } from '../src/render/shows';
import { UnitView } from '../src/render/unitView';
import { blocked } from '../src/render/xray';
import { hasAbility } from '../src/sim/abilities';
import { Combat } from '../src/sim/combat';
import type { FighterSpec } from '../src/sim/combat';
import { STATUS } from '../src/ui/icons';
import { spread } from '../src/ui/overlay';
import type { Box } from '../src/ui/overlay';
import { statusOf } from '../src/ui/status';
import { whyLost } from '../src/ui/why';

const casters = [...UNITS, ...WILD].map((u) => u.id).filter(hasAbility);
const thing = (...nodes: string[]): Model => ({
  nodes: Object.fromEntries(nodes.map((n) => [n, [0, 0, 0]])),
  parts: nodes.map((node) => ({
    node, leather: false, verts: 3, indices: 3, runs: [[1, 3]], sphere: [0, 0, 0, 1], uv: () => new Float32Array(6),
    position: new Float32Array(9), normal: new Float32Array(9), paint: new Uint8Array(3), index: new Uint32Array([0, 1, 2]),
  })),
}) as Model;
const table = () => {
  const b = new ModelBatch(new Paint(), { paint: { verts: 3000, indices: 3000 } }, true, 80);
  for (const id of casters) {
    b.define(id, thing('Body', 'LegL', 'LegR'));
    b.define(`fx_${id}`, thing('Kit', 'Arm', 'Hand', 'Fish', 'Slide1', 'Slide2', 'Slide3'));
  }
  return b;
};
const drawn = (b: ModelBatch) => (b.group.children[0] as THREE.BatchedMesh).instanceCount;
const spec = (id: string, cell: number, uid: number, more: Partial<FighterSpec> = {}): FighterSpec => ({ uid, id, star: 1, items: [], cell, ...more });

describe('ability props', () => {
  it('has a model and a way to use it for every ability', () => {
    expect(casters.length).toBeGreaterThan(40);
    for (const id of casters) {
      expect(PROPS, id).toContain(`fx_${id}`);
      const { light, ...does } = LOOKS[id];
      expect(light, id).toMatch(/^#[0-9a-f]{6}$/);
      expect(Object.values(does).some((x) => typeof x === 'function'), id).toBe(true);
    }
  });

  it('moves every prop sensibly from start to finish and gives its place back', () => {
    const b = table();
    const shows = new Shows(b);
    for (const id of casters) {
      const [me, them] = [new UnitView(id, b, 1), new UnitView('tuff', b, 1)];
      them.put(new THREE.Vector3(3, 0, 1));
      const before = drawn(b);
      const m: Moment = { me, them, play: (life, size, step, stays) => shows.play(`fx_${id}`, life, size, (o, t, nodes) => {
        const k = step(o, t, nodes);
        expect([...o.position.toArray(), ...o.quaternion.toArray(), k ?? 1].every(Number.isFinite), `${id} at ${t}`).toBe(true);
        return k;
      }, stays) };
      const l = LOOKS[id];
      const at = new THREE.Vector3(2, 0, 0);
      l.cast?.(m);
      l.thrown?.(m, them, 0.3);
      l.aim?.(m, at, 0.5);
      l.ring?.(m, me);
      l.line?.(m, at, new THREE.Vector3(1, 0, 0), 0.5);
      l.hit?.(m, them);
      l.fence?.(m, them, 2);
      expect(shows.count, id).toBeGreaterThan(0);
      for (let i = 0; i < 140; i++) shows.update(0.05);
      expect(shows.count, id).toBe(0);
      expect(drawn(b), id).toBe(before);
      me.dispose();
      them.dispose();
    }
  });

  it('takes a prop away early when its camera is knocked out', () => {
    const b = table();
    const shows = new Shows(b);
    const v = new UnitView('eozarr5', b, 1);
    LOOKS.eozarr5.cast!({ me: v, them: v, play: (l, s, f, w) => shows.play('fx_eozarr5', l, s, f, w) });
    for (let i = 0; i < 20; i++) shows.update(0.05);
    expect(shows.count).toBe(1);
    v.die();
    for (let i = 0; i < 5; i++) shows.update(0.05);
    expect(shows.count).toBe(0);
  });

  it('says whose ability each effect belongs to, and nobody else\'s', () => {
    for (const id of casters) {
      const c = new Combat([spec(id, 18, 1, { star: 3 })], [spec('tuff', 19, 2, { star: 3 }), spec('tuff', 26, 3, { star: 3 })], 4);
      for (const f of c.fighters.slice(1)) Object.assign(f, { maxMana: Infinity, atk: 1 });
      const seen = new Set<number | undefined>();
      while (!c.over) for (const e of c.step()) if (e.t === 'fx' && e.kind !== 'splash') seen.add(e.by);
      expect([...seen].every((x) => x === 1), id).toBe(true);
    }
  });
});

describe('plates', () => {
  const box = (x: number, y: number, w = 80, h = 30): Box => ({ x, y, w, h, dx: 0, dy: 0 });
  const clash = (a: Box, b: Box) => Math.min((a.w + b.w) / 2 - Math.abs(a.x + a.dx - b.x - b.dx), (a.h + b.h) / 2 - Math.abs(a.y - a.h / 2 + a.dy - (b.y - b.h / 2 + b.dy)));

  it('moves plates apart, but leaves the ones with room alone', () => {
    const all = [box(100, 100), box(120, 110), box(400, 100)];
    spread(all, 40);
    expect(clash(all[0], all[1])).toBeLessThan(0.5);
    expect([all[2].dx, all[2].dy]).toEqual([0, 0]);
  });

  it('separates plates in exactly the same place, and never carries one far off', () => {
    const all = Array.from({ length: 6 }, () => box(200, 200));
    spread(all, 40);
    expect(new Set(all.map((b) => `${b.dx.toFixed(2)},${b.dy.toFixed(2)}`)).size).toBeGreaterThan(1);
    for (const b of all) expect(Math.max(Math.abs(b.dx), Math.abs(b.dy))).toBeLessThanOrEqual(40);
  });

  it('keeps plates off every lens, without covering the camera below or moving a plate with room', () => {
    // The plate of the one in front, across the lens of the one behind it.
    const eye = { x: 100, y: 96, w: 24, h: 24 };
    const all = [box(110, 110), box(300, 100)];
    spread(all, 40, 1, [eye]);
    expect(clash(all[0], { ...box(eye.x, eye.y + eye.h / 2, eye.w, eye.h) })).toBeLessThan(0.5);
    expect(all[0].dy).toBeLessThanOrEqual(0);
    expect([all[1].dx, all[1].dy]).toEqual([0, 0]);
    // A lens that cannot be seen is in nobody's way.
    const free = [box(110, 110)];
    spread(free, 40, 1, [{ ...eye, w: 0, h: 0 }]);
    expect([free[0].dx, free[0].dy]).toEqual([0, 0]);
  });

  it('does not make a plate jump about when the lens behind it bobs', () => {
    const all = [box(100, 100)];
    const at: number[] = [];
    for (let i = 0; i < 40; i++) {
      spread(all, 40, 1, [{ x: 100 + Math.sin(i) * 3, y: 85 + Math.sin(i * 1.7) * 4, w: 24, h: 24 }]);
      at.push(all[0].dx, all[0].dy);
    }
    const [x, y] = [0, 1].map((k) => at.filter((_, i) => i % 2 === k)).map((v) => Math.max(...v) - Math.min(...v));
    expect(Math.max(x, y)).toBeLessThan(10);
  });

  it('shows what is happening to a camera, and has a sign for each', () => {
    const c = new Combat([spec('aewon', 18, 1)], [spec('tuff', 19, 2)], 1);
    const [f, foe] = c.fighters;
    expect(statusOf(f, 0, false)).toEqual([]);
    c.stun(f, 2);
    c.shield(f, f, 100, 3);
    c.brand(f, 0.2, 3);
    f.buffs.push({ until: 9, haste: -0.3 });
    foe.buffs.push({ until: 9, haste: 0.5, armor: 40 });
    expect(statusOf(f, 1, true)).toEqual(['stun', 'mark', 'slow', 'shield', 'heal']);
    expect(statusOf(foe, 1, false)).toEqual(['haste', 'guard']);
    for (const s of [...statusOf(f, 1, true), ...statusOf(foe, 1, false)]) expect(STATUS[s].name).toBeTruthy();
  });
});

describe('hidden cameras', () => {
  it('finds the one standing behind another, not the one in front', () => {
    const b = table();
    const at = (id: string, x: number, z: number) => {
      const v = new UnitView(id, b, 1);
      v.put(new THREE.Vector3(x, 0, z));
      return { view: v, color: '#fff' };
    };
    const camera = new THREE.PerspectiveCamera(30, 1.6);
    camera.position.set(0, 6, 15);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const [front, back, aside] = [at('geefx', 0, 1), at('rxhundo', 0, -0.6), at('aewon', 5, 0)];
    expect(blocked([front, back, aside], camera)).toEqual([back]);
  });
});

describe('why you lost', () => {
  const fight = (a: FighterSpec[], b: FighterSpec[]) => new Combat(a, b, 3).finish();
  const spots = [18, 10, 26, 2, 34, 9];
  const team = (ids: string[], uid: number, more: Partial<FighterSpec> = {}) => ids.map((id, i) => spec(id, spots[i], uid + i, more));

  it('names what stands out', () => {
    const six = ['kay1000', 'aewon', 'tuff', 'zero12', 'rxhundo', 'brownee'];
    expect(whyLost(fight(team(six.slice(0, 2), 1), team(six, 20)))).toMatch(/They had 6 cameras on the table, you had 2/);
    expect(whyLost(fight(team(six, 1), team(six, 20, { star: 2 })))).toMatch(/6 of theirs had two stars or more, and none of yours did/);
    const c = fight(team(six, 1), team(six, 20, { star: 2 }));
    expect(c.winner).toBe(1);
  });

  it('always has something to say, in plain numbers', () => {
    for (let s = 0; s < 40; s++) {
      const ids = Array.from({ length: 5 }, (_, i) => UNITS[(s * 7 + i * 11) % UNITS.length].id);
      const foes = Array.from({ length: 5 }, (_, i) => UNITS[(s * 5 + i * 13 + 3) % UNITS.length].id);
      const c = new Combat(team(ids, 1), team(foes, 20), s).finish();
      const why = whyLost(c, c.winner === 0 ? 1 : 0);
      expect(why.length).toBeGreaterThan(20);
      expect(why).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(unitDef('tuff').name).toBeTruthy();
  });
});
