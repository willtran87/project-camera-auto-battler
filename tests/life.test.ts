/** Things that move by themselves: attacks, knockouts, passers-by, and the gold parts of upgraded cameras. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { SetId } from '../src/data/choices';
import { UNITS, WILD } from '../src/data/units';
import { PROPS, lensOf } from '../src/render/assets';
import { ModelBatch } from '../src/render/batch';
import type { FxLayer } from '../src/render/fx';
import { Life } from '../src/render/life';
import type { Model } from '../src/render/modelCodec';
import { ATTACKS, FALL, FALLS, FOLLOW, INSIDES, still } from '../src/render/moves';
import type { Kind, Pose } from '../src/render/moves';
import { Paint } from '../src/render/paint';
import { UnitView } from '../src/render/unitView';

const thing = (...nodes: string[]): Model => ({
  nodes: Object.fromEntries(nodes.map((n) => [n, [0, 0, 0]])),
  parts: nodes.map((node) => ({
    node, leather: false, verts: 3, indices: 3, runs: [[1, 3]], sphere: [0, 0, 0, 1], uv: () => new Float32Array(6),
    position: new Float32Array(9), normal: new Float32Array(9), paint: new Uint8Array(3), index: new Uint32Array([0, 1, 2]),
  })),
}) as Model;
const batchOf = (...ids: string[]) => {
  const b = new ModelBatch(new Paint(), { paint: { verts: 6000, indices: 6000 } }, true, 80);
  const joints = ['Kit', 'LegL', 'LegR', 'Arm', 'ArmL', 'ArmR', 'Head', 'Tail', 'WingL', 'WingR', 'LegsA', 'LegsB', 'LegsAL', 'LegsAR', 'LegsBL', 'LegsBR', 'Lamps', 'Arms', 'Trunk', 'EarL', 'EarR'];
  for (const id of ids) b.define(id, id.startsWith('move_') ? thing(...joints) : id.startsWith('star_') ? thing('Kit') : thing('Body', 'LegL', 'LegR'));
  return b;
};
const drawn = (b: ModelBatch) => (b.group.children[0] as THREE.BatchedMesh).instanceCount;
const kinds = Object.keys(ATTACKS) as Kind[];
const size = (p: Pose) => Math.max(...[p.forward, p.up, p.side, p.pitch, p.yaw, p.roll, p.tall].map(Math.abs));

describe('attacks and knockouts', () => {
  it('start from and come back to a normal stance, and look different for every kind', () => {
    const seen = new Set<string>();
    for (const k of kinds) {
      const at = (f: (p: Pose) => void) => { const p = still(); f(p); return p; };
      expect(size(at((p) => ATTACKS[k].wind(p, 0))), k).toBeLessThan(0.01);
      const end = at((p) => ATTACKS[k].go(p, 1, true));
      // A whole turn is as good as none.
      end.pitch %= Math.PI * 2;
      expect(Math.min(size(end), Math.abs(size(end) - Math.PI * 2)), k).toBeLessThan(0.03);
      expect(FOLLOW[k]).toBeLessThan(0.4);
      expect(FALL[k]).toBeLessThanOrEqual(1);
      seen.add(JSON.stringify([at((p) => ATTACKS[k].go(p, 0.3, true)), at((p) => FALLS[k](p, 0.4, 0.3))]));
      for (const id of INSIDES[k]) expect(PROPS, k).toContain(id);
    }
    expect(seen.size).toBe(kinds.length);
  });

  it('never put a camera under the table for long, and end with it gone', () => {
    const b = batchOf(...UNITS.map((u) => u.id));
    for (const { id } of UNITS) {
      const v = new UnitView(id, b, 1);
      v.attack(0.1, false);
      for (let i = 0; i < 40; i++) v.update(0.02, i * 0.02);
      expect(Math.abs(v.figure.root.position.x) + Math.abs(v.figure.root.position.z), id).toBeLessThan(0.02);
      v.die();
      for (let i = 0; i < 60 && !v.dead; i++) {
        v.update(0.02, i * 0.02);
        const { position: p, scale: s } = v.figure.root;
        expect([p.x, p.y, p.z, s.x, s.y].every(Number.isFinite), id).toBe(true);
        expect(p.y, id).toBeGreaterThan(-0.4);
      }
      expect(v.dead, id).toBe(true);
      v.dispose();
    }
  });
});

describe('gold parts', () => {
  it('come with the second and third star, and are all given back', () => {
    const b = batchOf('star_ring', 'star_boot', 'star_wing', ...UNITS.map((u) => u.id));
    const empty = drawn(b);
    for (const { id } of UNITS) {
      const v = new UnitView(id, b, 1);
      const plain = drawn(b);
      v.setStar(2);
      expect(drawn(b) - plain, id).toBe(3);
      v.setStar(3);
      expect(drawn(b) - plain, id).toBe(5);
      v.dispose();
      expect(drawn(b), id).toBe(empty);
    }
  });

  it('know where every lens is', () => {
    for (const { id } of [...UNITS, ...WILD]) {
      const [x, y, z, r] = lensOf(id);
      expect(Math.abs(x), id).toBeLessThan(0.3);
      expect(y, id).toBeGreaterThan(0.1);
      expect(z, id).toBeGreaterThan(0.1);
      expect(r, id).toBeGreaterThan(0.09);
      expect(r, id).toBeLessThan(0.4);
    }
  });
});

describe('life around the table', () => {
  const moving = PROPS.filter((id) => id.startsWith('move_'));

  it('uses everything that was modelled, stays off the paper where the game is played, and clears up', () => {
    const b = batchOf(...moving);
    const used = new Set<string>();
    const spawn = b.spawn.bind(b);
    b.spawn = (id) => { used.add(id); return spawn(id); };
    const life = new Life(b, { pop: () => {} } as unknown as FxLayer);
    for (const set of ['studio', 'street', 'beach', 'moon', 'concert', 'safari'] as SetId[]) {
      life.show(set, false);
      expect(life.count, set).toBeGreaterThan(1);
      for (let i = 0; i < 1800; i++) {
        if (i % 200 === 100) life.startle(0.8);
        life.update(0.05);
        for (const f of (life as unknown as { figures: { root: THREE.Object3D }[] }).figures) {
          const { x, y, z } = f.root.position;
          expect([x, y, z].every(Number.isFinite), set).toBe(true);
          // Nobody walks across the board. Behind it, or beside it.
          if (f.root.visible && y < 1) expect(z < -4.2 || Math.abs(x) > 7.5, `${set} ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
        }
      }
    }
    life.show(null, false);
    expect(life.count).toBe(0);
    expect(drawn(b)).toBe(0);
    expect([...used].sort()).toEqual([...moving].sort());
  });

  it('waits until its models have arrived', () => {
    const life = new Life(batchOf('move_cat'), {} as FxLayer);
    life.show('studio', true);
    expect(life.count).toBe(0);
  });
});
