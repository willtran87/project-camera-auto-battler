/** The writing half of src/render/modelCodec.ts. Pure functions, so the tests can run them too. */
import { boxUv } from '../src/render/modelCodec';
import type { ModelHeader, PartHeader } from '../src/render/modelCodec';

export interface GlbMaterial {
  name: string;
  color: [number, number, number];
  emissive: [number, number, number];
  roughness: number;
  metalness: number;
  leather: boolean;
}

export interface GlbPrimitive {
  node: string;
  material: string;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

export interface Glb {
  nodes: Record<string, [number, number, number]>;
  materials: GlbMaterial[];
  primitives: GlbPrimitive[];
  /** The leather normal map, when the file has one. */
  image: Uint8Array | null;
}

interface GltfJson {
  nodes: { name: string; mesh?: number; translation?: [number, number, number]; rotation?: number[]; scale?: number[]; children?: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
  images?: { bufferView: number }[];
  materials: {
    name: string;
    normalTexture?: unknown;
    emissiveFactor?: [number, number, number];
    extensions?: { KHR_materials_emissive_strength?: { emissiveStrength: number } };
    pbrMetallicRoughness?: { baseColorFactor?: number[]; metallicFactor?: number; roughnessFactor?: number };
  }[];
}

/** Just enough of a GLB reader for the files our own Blender scripts write. */
export function readGlb(file: Uint8Array): Glb {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const size = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + size))) as GltfJson;
  const bin = 28 + size;
  const slice = (id: number, width: number) => {
    const a = json.accessors[id];
    const from = file.byteOffset + bin + (json.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
    return file.buffer.slice(from, from + a.count * width) as ArrayBuffer;
  };
  const nodes: Glb['nodes'] = {};
  const primitives: GlbPrimitive[] = [];
  for (const n of json.nodes) {
    if (n.rotation || n.scale || n.children) throw new Error(`${n.name}: only plain, moved nodes are supported. Apply the transform in Blender.`);
    nodes[n.name] = n.translation ?? [0, 0, 0];
    if (n.mesh === undefined) continue;
    for (const p of json.meshes[n.mesh].primitives) {
      const wide = json.accessors[p.indices].componentType === 5125;
      primitives.push({
        node: n.name,
        material: json.materials[p.material].name,
        position: new Float32Array(slice(p.attributes.POSITION, 12)),
        normal: new Float32Array(slice(p.attributes.NORMAL, 12)),
        uv: new Float32Array(slice(p.attributes.TEXCOORD_0, 8)),
        index: wide ? new Uint32Array(slice(p.indices, 4)) : Uint32Array.from(new Uint16Array(slice(p.indices, 2))),
      });
    }
  }
  const materials = json.materials.map((m): GlbMaterial => {
    const pbr = m.pbrMetallicRoughness ?? {};
    const glow = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    return {
      name: m.name,
      color: (pbr.baseColorFactor ?? [1, 1, 1]).slice(0, 3) as [number, number, number],
      emissive: (m.emissiveFactor ?? [0, 0, 0]).map((c) => c * glow) as [number, number, number],
      roughness: pbr.roughnessFactor ?? 1,
      metalness: pbr.metallicFactor ?? 1,
      leather: m.normalTexture !== undefined,
    };
  });
  const img = json.images?.[0];
  const v = img && json.bufferViews[img.bufferView];
  return { nodes, materials, primitives, image: v ? file.slice(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + v.byteLength) : null };
}

const bitsOf = (a: Float32Array) => new Uint32Array(a.buffer, a.byteOffset, a.length);

/** Which side a vertex was projected from. Refuses anything it could not restore exactly. */
function sideOf(p: GlbPrimitive, i: number): number {
  const at = p.position.subarray(i * 3, i * 3 + 3);
  const want = bitsOf(p.uv.slice(i * 2, i * 2 + 2));
  for (let side = 0; side < 3; side++) {
    const got = bitsOf(new Float32Array(boxUv(side, at[0], at[1], at[2])));
    if (got[0] === want[0] && got[1] === want[1]) return side;
  }
  throw new Error(`${p.node}/${p.material}: texture coordinates are not the box projection from blender/lib.py, so they can't be packed losslessly.`);
}

/** Centre of the bounding box and the farthest vertex from it, as Three.js does it. */
function sphereOf(prims: GlbPrimitive[]): PartHeader['sphere'] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) p.position.forEach((v, i) => ((lo[i % 3] = Math.min(lo[i % 3], v)), (hi[i % 3] = Math.max(hi[i % 3], v))));
  const c = lo.map((l, i) => (l + hi[i]) / 2);
  let far = 0;
  for (const p of prims) for (let i = 0; i < p.position.length; i += 3) far = Math.max(far, Math.hypot(p.position[i] - c[0], p.position[i + 1] - c[1], p.position[i + 2] - c[2]));
  return [c[0], c[1], c[2], far * 1.0001];
}

const zigzag = (step: number) => (step << 1) ^ (step >> 31);

/**
 * Three streams: the distinct numbers, sorted, as steps; the distinct vectors in order of appearance, as steps from
 * number to number; and for every vertex 0 for the next new vector, or how many others were used since it last was.
 */
function vectorStream(a: Float32Array, verts: number): { values: number; vectors: number; bytes: Uint8Array[] } {
  const bits = bitsOf(a);
  const distinct = Uint32Array.from(new Set(bits)).sort();
  if (distinct.length > 65536) throw new Error(`${distinct.length} distinct coordinates in one model; the packed format holds 65,536.`);
  const place = new Map<number, number>();
  distinct.forEach((v, i) => place.set(v, i));
  const steps = distinct.map((v, i) => (i ? v - distinct[i - 1] : v));

  const known = new Map<number, number>();
  const list: number[][] = [];
  const recent: number[] = [];
  const ages = Uint32Array.from({ length: verts }, (_, i) => {
    const v = [0, 1, 2].map((c) => place.get(bits[i * 3 + c])!);
    const key = (v[0] * 65536 + v[1]) * 65536 + v[2];
    const id = known.get(key);
    if (id === undefined) {
      known.set(key, list.length);
      recent.push(list.length);
      list.push(v);
      return 0;
    }
    const at = recent.lastIndexOf(id);
    const age = recent.length - at;
    recent.splice(at, 1);
    recent.push(id);
    return age;
  });
  if (list.length > 65535) throw new Error(`${list.length} distinct vectors in one model; the packed format holds 65,535.`);
  // A step can be as wide as the list of numbers, so it wraps round at 16 bits.
  const table = Uint32Array.from([0, 1, 2].flatMap((c) => list.map((v, i) => zigzag(((v[c] - (i ? list[i - 1][c] : 0)) << 16) >> 16) & 0xffff)));
  return { values: distinct.length, vectors: list.length, bytes: [split(steps, 4), split(table, 2), split(ages, 2)] };
}

function split(a: Uint32Array, width: number): Uint8Array {
  const out = new Uint8Array(a.length * width);
  for (let b = 0; b < width; b++) for (let i = 0; i < a.length; i++) out[b * a.length + i] = a[i] >>> (b * 8);
  return out;
}

const join = <T extends Float32Array | Uint8Array>(make: new (n: number) => T, list: T[]): T => {
  const out = new make(list.reduce((s, x) => s + x.length, 0));
  let at = 0;
  for (const x of list) {
    out.set(x, at);
    at += x.length;
  }
  return out;
};

/** Merge a model's primitives into one part per node and shader, and pack it (before gzip). */
export function encodeModel(glb: Glb, palette: GlbMaterial[]): { bytes: Uint8Array; header: ModelHeader } {
  const entry = new Map(palette.map((m, i) => [m.name, i]));
  const isLeather = new Set(palette.filter((m) => m.leather).map((m) => m.name));
  const parts: PartHeader[] = [];
  const order: GlbPrimitive[] = [];
  const index: number[] = [];
  for (const node of Object.keys(glb.nodes)) {
    for (const leather of [false, true]) {
      const prims = glb.primitives.filter((p) => p.node === node && isLeather.has(p.material) === leather);
      if (!prims.length) continue;
      let base = 0;
      let last = 0;
      const from = index.length;
      for (const p of prims) {
        for (const i of p.index) {
          const z = zigzag(base + i - last);
          if (z > 65535) throw new Error(`${node}: one part has too many vertices for the packed format.`);
          index.push(z);
          last = base + i;
        }
        base += p.position.length / 3;
      }
      order.push(...prims);
      parts.push({ node, leather, verts: base, indices: index.length - from, runs: prims.map((p) => [entry.get(p.material)!, p.position.length / 3]), sphere: sphereOf(prims) });
    }
  }
  const verts = parts.reduce((s, p) => s + p.verts, 0);
  const pos = vectorStream(join(Float32Array, order.map((p) => p.position)), verts);
  const nrm = vectorStream(join(Float32Array, order.map((p) => p.normal)), verts);
  const side = join(Uint8Array, order.map((p) => Uint8Array.from({ length: p.position.length / 3 }, (_, i) => sideOf(p, i))));
  const header: ModelHeader = { nodes: glb.nodes, parts, position: [pos.values, pos.vectors], normal: [nrm.values, nrm.vectors] };
  const text = new TextEncoder().encode(JSON.stringify(header));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, text.length, true);
  return { header, bytes: join(Uint8Array, [size, text, ...pos.bytes, ...nrm.bytes, side, split(Uint32Array.from(index), 2)]) };
}

/** One palette for every model. The scripts give a material the same look wherever its name appears. */
export function paletteOf(files: Glb[]): GlbMaterial[] {
  const all = new Map<string, GlbMaterial>();
  for (const f of files) {
    for (const m of f.materials) {
      const kept = all.get(m.name);
      if (kept && JSON.stringify(kept) !== JSON.stringify(m)) throw new Error(`Material "${m.name}" differs between models. Rebuild them all with npm run models.`);
      all.set(m.name, m);
    }
  }
  const list = [...all.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
  if (list.length > 256) throw new Error('The palette holds 256 materials.');
  return list;
}
