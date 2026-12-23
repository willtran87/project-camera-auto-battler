import { TWISTS } from '../src/data/twists';
import { ASSIGNMENTS, PERK_BY_ID, perkBase } from '../src/data/choices';
import { ALL_ITEMS } from '../src/data/items';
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
        // Sets and the opening get room of their own when they are first shown.
        if (!/^(set|title|open)_/.test(id)) {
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
    expect(size(/^(?!set_|rival_|air_|rare_|lose_|open_)/)).toBeLessThan(4.8e6);
    expect(size(/^(rival|air|rare|lose)_/)).toBeLessThan(0.55e6);
    expect(size(/^set_/)).toBeLessThan(1e6);
    expect(size(/^open_/)).toBeLessThan(0.4e6);
  });

  it('refuses a model it could not restore exactly', () => {
    const glb = sources.get('aewon')!;
    const bent: Glb = { ...glb, primitives: glb.primitives.map((p, i) => (i ? p : { ...p, uv: p.uv.map((v) => v + 0.001) })) };
    expect(() => encodeModel(bent, palette)).toThrow(/texture coordinates/);
  });
});

it('turns what is printed on a label along with the label', () => {
  const off: string[] = [];
  let [camera, pairs] = ['', 0];
  let labels: { on: string; turn: number }[] = [];
  for (const line of readFileSync('blender/backs.py', 'utf8').split(/\r?\n/)) {
    const begins = /^@back\('([^']+)'/.exec(line);
    if (begins) [camera, labels] = [begins[1], []];
    const call = /^\s+(\w+)\.(panel|text)\((.*)\)\s*$/.exec(line);
    if (!call) continue;
    const all = call[3].split(/,(?![^(]*\))/).map((s) => s.trim());
    const place = all.filter((s) => !/^\w+=/.test(s));
    const on = [call[1], place[0], place[1]].join();
    const turn = Number(all.find((s) => s.startsWith('turn='))?.slice(5) ?? place[call[2] === 'panel' ? 7 : 8] ?? 0);
    if (call[2] === 'panel') labels.push({ on, turn });
    else for (const l of labels.filter((x) => x.on === on && (x.turn || turn))) {
      pairs++;
      if (l.turn !== turn) off.push(`${camera}: ${place[2]} is turned by ${turn} on a label turned by ${l.turn}`);
    }
  }
  expect(off).toEqual([]);
  expect(pairs).toBeGreaterThanOrEqual(6);
});

it('saves no camera and no piece of kit with lettering that hangs over an edge or sinks in', () => {
  // The measuring itself needs Blender: check_words in blender/lib.py stops the build. Here: nothing gets around it.
  for (const [file, after] of [['build_cameras', 'lib.export_glb('], ['build_items', 'lib.frame_and_render(']]) {
    const code = readFileSync(`blender/${file}.py`, 'utf8');
    const checked = code.indexOf('lib.check_words(k');
    expect(checked, file).toBeGreaterThan(0);
    expect(code.indexOf('sys.exit(', checked), file).toBeLessThan(code.indexOf(after));
    expect(code.indexOf(after), file).toBeGreaterThan(checked);
  }
  // Flat words on a round barrel hang in the air at both ends: only engrave() follows the curve.
  const flat: string[] = [];
  for (const file of ['build_cameras', 'build_items']) {
    let barrel = false;
    for (const line of readFileSync(`blender/${file}.py`, 'utf8').split(/\r?\n/)) {
      if (line.startsWith('def ')) barrel = false;
      if (line.includes('k.lens(')) barrel = true;
      if (barrel && /k\.text\(.*'top'/.test(line) && /mmm|ZOOO|1:\d|MEGA|FOCUSS|MACRO/.test(line)) flat.push(`${file}: ${line.trim()}`);
    }
  }
  expect(flat).toEqual([]);
});

it('has a picture for everything that shows one, and none that nothing uses: every player would download it', () => {
  const there = (folder: string) => readdirSync(`public/${folder}`).map((f) => f.replace(/\.webp$/, '')).sort();
  const once = (ids: string[]) => [...new Set(ids)].sort();
  const code = readdirSync('src/ui').filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`src/ui/${f}`, 'utf8')).join('\n');
  const pages = [...code.matchAll(/'(page_\w+)'/g)].map((m) => m[1]);
  // The improved version of a perk shares its picture.
  const perks = Object.keys(PERK_BY_ID).map((id) => `perk_${perkBase(id)}`);
  expect(there('cards')).toEqual(once([...pages, ...perks, ...ASSIGNMENTS.map((a) => `job_${a.id}`), ...TWISTS.map((w) => `twist_${w.id}`)]));
  expect(there('portraits')).toEqual(once([...UNITS, ...WILD].map((u) => u.id)));
  expect(there('items')).toEqual(once(ALL_ITEMS.map((i) => i.id)));
  expect(there('sets')).toEqual(once(ASSIGNMENTS.map((a) => a.set).filter((s) => s !== 'studio').map((s) => `${s}-around`)));
});
