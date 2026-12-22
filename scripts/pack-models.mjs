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

mkdirSync(to, { recursive: true });
const models = {};
const room = { paint: { verts: 0, indices: 0 }, leather: { verts: 0, indices: 0 } };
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
    models[id].box = box.map((v) => +v.toFixed(3));
    // How high the body stands at its left shoulder, middle and right shoulder.
    models[id].shelf = [-0.32, 0, 0.32].map((at) => {
      let y = 0;
      for (const p of glb.primitives) {
        if (p.node !== 'Body') continue;
        for (let i = 0; i < p.position.length; i += 3) if (Math.abs(p.position[i] - at) < 0.13 && Math.abs(p.position[i + 2] + 0.02) < 0.16) y = Math.max(y, p.position[i + 1]);
      }
      return +(y || box[3]).toFixed(3);
    });
  }
  // Sets get buffers of their own when they are first needed.
  if (id.startsWith('set_')) {
    before += readFileSync(join(from, `${id}.glb`)).length;
    after += zip.length;
    continue;
  }
  for (const p of header.parts) {
    const r = room[p.leather ? 'leather' : 'paint'];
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
  `{\n"room": ${JSON.stringify(room)},\n"models": {\n${Object.entries(models).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n},\n"palette": [\n${palette.map((m) => `  ${JSON.stringify(m)}`).join(',\n')}\n]\n}\n`,
);
console.log(`PACKED ${ids.length} models: ${(before / 1e6).toFixed(2)} MB to ${(after / 1e6).toFixed(2)} MB`);
