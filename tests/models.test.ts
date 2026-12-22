import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { encodeModel, paletteOf, readGlb } from '../scripts/modelEncoder';
import type { Glb } from '../scripts/modelEncoder';
import { UNITS, WILD } from '../src/data/units';
import { LATE, PROPS } from '../src/render/assets';
import { decodeModel, unzip } from '../src/render/modelCodec';
import manifest from '../src/render/models.json';

const all = <T,>(folder: string, kind: string, read: (bytes: Uint8Array) => T) =>
  new Map(readdirSync(folder).filter((f) => f.endsWith(kind)).map((f) => [f.slice(0, -kind.length), read(new Uint8Array(readFileSync(`${folder}/${f}`)))]));

const sources = all('blender/models', '.glb', readGlb);
const packed = all('public/models', '.bin', (b) => b);
const palette = paletteOf([...sources.values()]);

const bits = (a: Float32Array) => new Uint32Array(a.slice().buffer);
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
const open = async (id: string) => decodeModel(await unzip(new Blob([packed.get(id)! as BlobPart]).stream()));

describe('packed models', () => {
  it('has one for every Blender file, camera, prop and set', () => {
    expect([...packed.keys()].sort()).toEqual([...sources.keys()].sort());
    for (const id of [...[...UNITS, ...WILD].map((u) => u.id), ...PROPS, ...LATE, 'arena', 'set_street', 'set_beach', 'set_moon', 'set_concert', 'set_safari']) expect(packed.has(id), id).toBe(true);
    expect(manifest.palette).toEqual(palette);
  });

  it('gives back every position, normal, texture coordinate and triangle bit for bit', async () => {
    for (const [id, glb] of sources) {
      const model = await open(id);
      expect(model.nodes).toEqual(glb.nodes);
      let checked = 0;
      // One part can have the same colour more than once, such as the panels of a ball. They keep their order.
      const left = [...glb.primitives];
      for (const part of model.parts) {
        const uv = part.uv();
        let v = 0;
        let i = 0;
        for (const [entry, count] of part.runs) {
          const [p] = left.splice(left.findIndex((q) => q.node === part.node && q.material === palette[entry].name), 1);
          expect(count).toBe(p.position.length / 3);
          expect(same(bits(part.position.subarray(v * 3, (v + count) * 3)), bits(p.position)), `${id} ${p.material} position`).toBe(true);
          expect(same(bits(part.normal.subarray(v * 3, (v + count) * 3)), bits(p.normal)), `${id} ${p.material} normal`).toBe(true);
          expect(same(bits(uv.subarray(v * 2, (v + count) * 2)), bits(p.uv)), `${id} ${p.material} uv`).toBe(true);
          expect(same(part.index.subarray(i, i + p.index.length), p.index.map((n) => n + v)), `${id} ${p.material} triangles`).toBe(true);
          expect(part.paint.subarray(v, v + count).every((n) => n === entry)).toBe(true);
          v += count;
          i += p.index.length;
          checked++;
        }
      }
      expect(checked).toBe(glb.primitives.length);
    }
  }, 30_000);

  it('is up to date with Blender', async () => {
    // Compressing is the slow part, so compare before that.
    for (const [id, glb] of sources) {
      const now = encodeModel(glb, palette).bytes;
      const shipped = await unzip(new Blob([packed.get(id)! as BlobPart]).stream());
      expect(same(now, shipped), `${id} changed in Blender: run npm run pack`).toBe(true);
    }
  }, 30_000);

  it('merges to one indexed part per node and shader, within the room set aside', async () => {
    const empty = () => ({ paint: { verts: 0, indices: 0 }, leather: { verts: 0, indices: 0 } });
    const [used, around, air] = [empty(), empty(), empty()];
    for (const id of sources.keys()) {
      const { parts } = await open(id);
      expect(new Set(parts.map((p) => `${p.node} ${p.leather}`)).size).toBe(parts.length);
      for (const p of parts) {
        // Sets get room of their own when they are first shown.
        if (!/^(set|title)_/.test(id)) {
          const u = (/^(move|rival)_/.test(id) ? around : id.startsWith('air_') ? air : used)[p.leather ? 'leather' : 'paint'];
          u.verts += p.verts;
          u.indices += p.indices;
        }
        // Shared corners: a file without an index would have three vertices per triangle. Flat boxes have exactly two.
        // What floats in the air is loose triangles, with nothing to share.
        if (!id.startsWith('air_')) expect(p.verts / (p.indices / 3), id).toBeLessThanOrEqual(2);
      }
    }
    expect(used).toEqual(manifest.room);
    expect(around).toEqual(manifest.around);
    expect(air).toEqual(manifest.air);
  });

  it('has no missing normals', async () => {
    let short = 0;
    for (const id of sources.keys()) for (const { normal: n } of (await open(id)).parts) for (let i = 0; i < n.length; i += 3) if (Math.hypot(n[i], n[i + 1], n[i + 2]) < 0.99) short++;
    expect(short).toBe(0);
  });

  it('stays small', () => {
    const size = (kind: RegExp) => [...packed].reduce((s, [id, b]) => s + (kind.test(id) ? b.length : 0), 0);
    // What a run waits for, what follows by itself, and what is only fetched on the way to a place.
    expect(size(/^(?!set_|rival_|air_|rare_|lose_)/)).toBeLessThan(5.2e6);
    expect(size(/^(rival|air|rare|lose)_/)).toBeLessThan(0.75e6);
    expect(size(/^set_/)).toBeLessThan(1.4e6);
  });

  it('refuses a model it could not restore exactly', () => {
    const glb = sources.get('aewon')!;
    const bent: Glb = { ...glb, primitives: glb.primitives.map((p, i) => (i ? p : { ...p, uv: p.uv.map((v) => v + 0.001) })) };
    expect(() => encodeModel(bent, palette)).toThrow(/texture coordinates/);
  });
});
