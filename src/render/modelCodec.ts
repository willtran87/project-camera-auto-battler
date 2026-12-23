/**
 * Reads the packed models that scripts/pack-models.mjs makes from Blender's GLB files.
 *
 * The format is lossless: every position, normal and texture coordinate comes back bit for bit.
 * It is small because the numbers are arranged so gzip can find the repeats:
 *   - floats are looked up in a sorted list of the distinct values, instead of written out each time;
 *   - so are whole points and directions, many of which several vertices share;
 *   - bytes of equal significance sit next to each other;
 *   - indices are stored as the step from the previous one;
 *   - texture coordinates are box-projected in Blender (lib.py, _box_uv), so only the chosen side is
 *     stored and the numbers are worked out again from the position.
 */

/** Triangles that share a scene node and a shader. */
export interface PartHeader {
  node: string;
  /** Leather parts use the normal map; everything else is plain paint. */
  leather: boolean;
  verts: number;
  indices: number;
  /** Runs of vertices that share a palette entry: [entry, vertex count]. */
  runs: [number, number][];
  /** Bounding sphere: x, y, z, radius. */
  sphere: [number, number, number, number];
}

export interface ModelHeader {
  /** Where each node sits, in metres. */
  nodes: Record<string, [number, number, number]>;
  parts: PartHeader[];
  /** How many different numbers there are, and how many different vectors made of them. */
  position: [number, number];
  normal: [number, number];
}

export interface ModelPart extends PartHeader {
  position: Float32Array;
  normal: Float32Array;
  /** Palette entry of each vertex. */
  paint: Uint8Array;
  /** Counted from the start of the part. */
  index: Uint32Array;
  /** Worked out on request, because only leather is textured. */
  uv(): Float32Array;
}

export interface Model {
  nodes: ModelHeader['nodes'];
  parts: ModelPart[];
}

/** Texture repeats per metre, as in Blender's _box_uv. */
const UV_SCALE = Math.fround(3.4);

/** Box projection from one of the three sides, in single precision exactly like the exporter. */
export function boxUv(side: number, x: number, y: number, z: number): [number, number] {
  const a = side === 0 ? x : side === 1 ? -z : x;
  const b = side === 2 ? -z : y;
  return [Math.fround(a * UV_SCALE), Math.fround(1 - Math.fround(b * UV_SCALE))];
}

/** Undo the byte-plane split of `count` numbers that are `width` bytes wide. */
function planes(src: Uint8Array, at: number, count: number, width: number): Uint32Array {
  const out = new Uint32Array(count);
  for (let b = 0; b < width; b++) {
    const shift = b * 8;
    for (let i = 0, p = at + b * count; i < count; i++, p++) out[i] |= src[p] << shift;
  }
  return out;
}

const unzigzag = (z: number) => (z >>> 1) ^ -(z & 1);

export function decodeModel(bytes: Uint8Array): Model {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))) as ModelHeader;
  const verts = header.parts.reduce((s, p) => s + p.verts, 0);
  const indices = header.parts.reduce((s, p) => s + p.indices, 0);
  let at = 4 + size;
  const take = (count: number, width: number) => {
    const v = planes(bytes, at, count, width);
    at += count * width;
    return v;
  };

  const vectors = ([values, count]: [number, number]) => {
    const bits = take(values, 4);
    for (let i = 1; i < values; i++) bits[i] += bits[i - 1];
    const value = new Float32Array(bits.buffer);
    // x of every distinct vector, then every y, then every z.
    const which = take(count * 3, 2);
    const list = new Float32Array(count * 3);
    for (let c = 0, p = 0; c < 3; c++) {
      let at = 0;
      for (let i = 0; i < count; i++) list[i * 3 + c] = value[(at = (at + unzigzag(which[p++])) & 0xffff)];
    }
    // A vertex has a new one, or one that was used so many vectors ago.
    const ages = take(verts, 2);
    const recent = new Uint16Array(count);
    const out = new Float32Array(verts * 3);
    let known = 0;
    for (let i = 0, o = 0; i < verts; i++, o += 3) {
      const age = ages[i];
      let id = known;
      if (age) {
        const at = known - age;
        id = recent[at];
        // Most were used a moment ago, and then a call costs more than moving a few numbers.
        if (age > 40) recent.copyWithin(at, at + 1, known);
        else for (let j = at + 1; j < known; j++) recent[j - 1] = recent[j];
      } else known++;
      recent[known - 1] = id;
      out[o] = list[id * 3];
      out[o + 1] = list[id * 3 + 1];
      out[o + 2] = list[id * 3 + 2];
    }
    return out;
  };
  const position = vectors(header.position);
  const normal = vectors(header.normal);
  const side = bytes.subarray(at, at + verts);
  at += verts;
  const index = take(indices, 2);

  const parts: ModelPart[] = [];
  let v0 = 0;
  let i0 = 0;
  for (const p of header.parts) {
    let last = 0;
    for (let i = i0; i < i0 + p.indices; i++) index[i] = last += unzigzag(index[i]);
    const paint = new Uint8Array(p.verts);
    let v = 0;
    for (const [entry, count] of p.runs) paint.fill(entry, v, (v += count));
    const pos = position.subarray(v0 * 3, (v0 + p.verts) * 3);
    const sides = side.subarray(v0, v0 + p.verts);
    parts.push({
      ...p,
      position: pos,
      normal: normal.subarray(v0 * 3, (v0 + p.verts) * 3),
      paint,
      index: index.subarray(i0, i0 + p.indices),
      uv() {
        const out = new Float32Array(p.verts * 2);
        for (let i = 0; i < p.verts; i++) out.set(boxUv(sides[i], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), i * 2);
        return out;
      },
    });
    v0 += p.verts;
    i0 += p.indices;
  }
  return { nodes: header.nodes, parts };
}

/** The browser unpacks gzip itself, away from the main thread. */
export async function unzip(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const stream = body.pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream as unknown as BodyInit).arrayBuffer());
}
