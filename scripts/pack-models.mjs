// Packs Blender's GLB files (blender/models) into what the game loads (public/models), without
// losing a bit: npm run pack. npm run models does this by itself.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { encodeModel, paletteOf, readGlb } from './modelEncoder.ts';

const from = join(process.cwd(), 'blender', 'models');
const to = join(process.cwd(), 'public', 'models');
const ids = readdirSync(from).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const glbs = new Map(ids.map((id) => [id, readGlb(new Uint8Array(readFileSync(join(from, `${id}.glb`))))]));
const palette = paletteOf([...glbs.values()]);
const round = (n) => +n.toFixed(6);

/**
 * How far a body reaches towards one side (axis 0 to 2, sign 1 or -1) at places given by the other two axes. Counts
 * whole faces, because a large flat one has no corners in its middle.
 */
function reachOf(glb, axis, sign, places) {
  const [q, r] = [0, 1, 2].filter((a) => a !== axis);
  const far = places.map(() => 0);
  for (const p of glb.primitives) {
    if (p.node !== 'Body') continue;
    for (let t = 0; t < p.index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((i) => p.index[t + i] * 3).map((i) => [p.position[i], p.position[i + 1], p.position[i + 2]]);
      const area = (b[q] - a[q]) * (c[r] - a[r]) - (c[q] - a[q]) * (b[r] - a[r]);
      if (Math.abs(area) < 1e-9) continue;
      places.forEach(([x, y], i) => {
        const u = ((x - a[q]) * (c[r] - a[r]) - (c[q] - a[q]) * (y - a[r])) / area;
        const v = ((b[q] - a[q]) * (y - a[r]) - (x - a[q]) * (b[r] - a[r])) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) far[i] = Math.max(far[i], sign * (a[axis] + u * (b[axis] - a[axis]) + v * (c[axis] - a[axis])));
      });
    }
  }
  return far;
}
const grid = (x, y, step, nx, ny) => Array.from({ length: (2 * nx + 1) * (2 * ny + 1) }, (_, i) => [x + ((i % (2 * nx + 1)) - nx) * step, y + (Math.floor(i / (2 * nx + 1)) - ny) * step]);

mkdirSync(to, { recursive: true });
const models = {};
const empty = () => ({ paint: { verts: 0, indices: 0 }, leather: { verts: 0, indices: 0 } });
const room = empty();
/** What moves about around the table has a batch of its own. */
const around = empty();
/** Weather: casts no shadows, so it has another. */
const air = empty();
let before = 0;
let after = 0;
for (const [id, glb] of glbs) {
  const { bytes, header } = encodeModel(glb, palette);
  const zip = gzipSync(bytes, { level: 9 });
  // The header gzip writes holds the platform it ran on. Blank it so every machine makes the same file.
  zip[9] = 255;
  writeFileSync(join(to, `${id}.bin`), zip);
  let top = 0;
  for (const p of glb.primitives) for (let i = 1; i < p.position.length; i += 3) top = Math.max(top, p.position[i] + glb.nodes[p.node][1]);
  models[id] = { v: createHash('sha256').update(zip).digest('hex').slice(0, 8), height: round(top) };
  // Where kit can be mounted: how far the body reaches from its own origin, as left, right, bottom, top, back, front.
  if (glb.nodes.LegL) {
    const box = [0, 0, 0, 0, 0, 0];
    for (const p of glb.primitives) {
      if (p.node !== 'Body') continue;
      p.position.forEach((v, i) => {
        const axis = (i % 3) * 2;
        box[axis] = Math.min(box[axis], v);
        box[axis + 1] = Math.max(box[axis + 1], v);
      });
    }
    // The back is where kit is worn: around the middle, below the eyepiece. A lead or a knob there doesn't count.
    box[4] = -reachOf(glb, 2, -1, grid(0, box[3] * 0.5, 0.1, 4, 2)).sort((a, b) => b - a)[7];
    models[id].box = box.map((v) => +v.toFixed(3));
    // How high the body stands at its left shoulder, middle and right shoulder.
    models[id].shelf = [-0.32, 0, 0.32].map((at) => {
      // The surface right under the kit, or an edge a little further away that it would otherwise sink behind.
      let y = Math.max(...reachOf(glb, 1, 1, grid(at, -0.02, 0.05, 1, 1)));
      for (const p of glb.primitives) {
        if (p.node !== 'Body') continue;
        for (let i = 0; i < p.position.length; i += 3) if (Math.abs(p.position[i] - at) < 0.13 && Math.abs(p.position[i + 2] + 0.02) < 0.16) y = Math.max(y, p.position[i + 1]);
      }
      return +(y || box[3]).toFixed(3);
    });
  }
  // The rim of the lens, from the body's own origin: x, y, z and how wide it is. The glass tells where it is.
  if (glb.nodes.LegL && glb.nodes.Muzzle) {
    const [x, y, front] = glb.nodes.Muzzle.map((v, i) => v - glb.nodes.Body[i]);
    const body = glb.primitives.filter((p) => p.node === 'Body');
    const reach = (parts, ok) => {
      let far = [0, -9];
      for (const p of parts) {
        for (let i = 0; i < p.position.length; i += 3) {
          const d = Math.hypot(p.position[i] - x, p.position[i + 1] - y);
          if (ok(d, p.position[i + 2])) far = [Math.max(far[0], d), Math.max(far[1], p.position[i + 2])];
        }
      }
      return far;
    };
    const [glass] = reach(body.filter((p) => /^glass_(?!rim|core)/.test(p.material)), (d, z) => d < 0.31 && z > front - 0.14);
    // The sensors beside a Mavick's lens are made of glass as well.
    const r = id === 'mavick' ? 0.2 : glass * 1.24;
    const [, z] = reach(body, (d) => d > r * 0.77 && d < r * 1.08);
    models[id].lens = [x, y, z, r].map((v) => +v.toFixed(3));
  }
  // Sets, what stands behind the title and the opening get buffers of their own when they are first needed.
  if (/^(set|title|open)_/.test(id)) {
    before += readFileSync(join(from, `${id}.glb`)).length;
    after += zip.length;
    continue;
  }
  for (const p of header.parts) {
    const r = (/^(move|rival)_/.test(id) ? around : id.startsWith('air_') ? air : room)[p.leather ? 'leather' : 'paint'];
    r.verts += p.verts;
    r.indices += p.indices;
  }
  before += readFileSync(join(from, `${id}.glb`)).length;
  after += zip.length;
}
for (const f of readdirSync(to)) {
  const id = f.replace(/\.(bin|glb)$/, '');
  if (f.endsWith('.glb') || (f.endsWith('.bin') && !glbs.has(id))) rmSync(join(to, f));
}
const image = [...glbs.values()].find((g) => g.image)?.image;
if (image) writeFileSync(join(to, 'leather.jpg'), image);
if (!image && existsSync(join(to, 'leather.jpg'))) rmSync(join(to, 'leather.jpg'));
writeFileSync(
  join(process.cwd(), 'src', 'render', 'models.json'),
  `{\n"room": ${JSON.stringify(room)},\n"around": ${JSON.stringify(around)},\n"air": ${JSON.stringify(air)},\n"models": {\n${Object.entries(models).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n},\n"palette": [\n${palette.map((m) => `  ${JSON.stringify(m)}`).join(',\n')}\n]\n}\n`,
);
console.log(`PACKED ${ids.length} models: ${(before / 1e6).toFixed(2)} MB to ${(after / 1e6).toFixed(2)} MB`);
