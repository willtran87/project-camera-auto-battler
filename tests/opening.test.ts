import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BEATS, DRAINED, ELDER, HERO, HEROES, LENGTH, LUGS, PANELS, SHOTS, VILLAINS, startOf } from '../src/data/opening';
import type { ShotId } from '../src/data/opening';
import { UNITS, WILD } from '../src/data/units';
import { cueTimes } from '../src/overture';
import { parseSettings } from '../src/app/settings';
import { OPENING, VISTA } from '../src/render/assets';
import { Figure } from '../src/render/batch';
import type { ModelBatch } from '../src/render/batch';
import { decodeModel, unzip } from '../src/render/modelCodec';

import { PALETTE, Paint } from '../src/render/paint';
import { Solid } from '../src/render/solid';
import { Spray } from '../src/render/spray';
import { LINK, Obstacle, Strap, WIDE } from '../src/render/strap';
import { Tracks, terrain } from '../src/render/tracks';

const end = (id: ShotId) => SHOTS[SHOTS.findIndex((s) => s[1] === id) + 1]?.[0] ?? LENGTH;
const within = (id: ShotId, times: readonly number[]) => times.every((t) => t >= startOf(id) && t <= end(id));

describe('the opening film', () => {
  it('goes from shot to shot without a gap', () => {
    expect(SHOTS[0][0]).toBe(0);
    expect(new Set(SHOTS.map((s) => s[1])).size).toBe(SHOTS.length);
    for (const [at, id] of SHOTS) expect(end(id) - at, id).toBeGreaterThan(0.7);
    expect(LENGTH).toBeLessThan(70);
  });

  it('cuts on the beat once it gets going', () => {
    for (const [at, id] of SHOTS) if (at >= startOf('panels') && at < startOf('iris')) expect(Math.abs(at / 0.4 - Math.round(at / 0.4)), id).toBeLessThan(1e-6);
  });

  it('has everything happen in the shot it belongs to', () => {
    expect(within('dark', [BEATS.snap, ...BEATS.tremor])).toBe(true);
    expect(within('giant', [BEATS.lands, BEATS.opens])).toBe(true);
    expect(within('drain', BEATS.drain)).toBe(true);
    expect(BEATS.drain.length).toBe(DRAINED.length);
    expect(within('pull', BEATS.pull)).toBe(true);
    expect(within('mirror', BEATS.mirror)).toBe(true);
    expect(BEATS.mirror.every((t, i) => !i || t > BEATS.mirror[i - 1])).toBe(true);
    // From f/1.4 to f/22.
    expect(BEATS.stops.length).toBe(8);
    expect(within('stare', [BEATS.tilt, BEATS.step])).toBe(true);
    expect(within('counter', [BEATS.wind, BEATS.click])).toBe(true);
    expect(within('wake', BEATS.sparks)).toBe(true);
    expect(within('panels', BEATS.panels)).toBe(true);
    expect(BEATS.panels.length).toBe(PANELS.length);
    expect(within('slam', [BEATS.slam])).toBe(true);
    expect(within('iris', BEATS.stops)).toBe(true);
    expect(BEATS.shutter).toBe(startOf('cut'));
    expect(within('print', [BEATS.settles])).toBe(true);
    expect(within('three', BEATS.eyes)).toBe(true);
    expect(BEATS.eyes.length).toBe(VILLAINS.length - 1);
    expect(within('lock', [BEATS.sharp, BEATS.last])).toBe(true);
  });

  it('is played by cameras from the game', () => {
    const units = new Set(UNITS.map((u) => u.id));
    const wild = new Set(WILD.map((u) => u.id));
    // They stand behind the title when it is over, so there have to be as many as there are places.
    expect(new Set(HEROES).size).toBe(9);
    for (const id of HEROES) expect(units.has(id), id).toBe(true);
    for (const id of VILLAINS) expect(wild.has(id), id).toBe(true);
    for (const id of [HERO, ELDER, ...PANELS, ...DRAINED]) expect(HEROES as readonly string[]).toContain(id);
    // The one that has nothing to take is not among those who lose it.
    expect(DRAINED as readonly string[]).not.toContain(HERO);
  });

  it('has sound from the first moment to the last, and none while everybody holds their breath', () => {
    const at = cueTimes();
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBeLessThan(LENGTH);
    expect(at.every((t, i) => !i || t >= at[i - 1])).toBe(true);
    expect(at.filter((t) => t > BEATS.stops.at(-1)! && t < BEATS.shutter)).toEqual([]);
    // What is seen is heard at the same moment.
    for (const t of [BEATS.snap, ...BEATS.tremor, BEATS.lands, BEATS.opens, ...BEATS.drain, ...BEATS.mirror, BEATS.tilt, BEATS.step, BEATS.click, ...BEATS.sparks, BEATS.slam, BEATS.shutter, BEATS.crack, BEATS.parts, BEATS.settles, ...BEATS.eyes, BEATS.sharp, BEATS.last]) expect(at.some((a) => Math.abs(a - t) < 0.011), `${t}`).toBe(true);
  });

  it('is shown unless somebody has turned it off', () => {
    expect(parseSettings(null).film).toBe(true);
    expect(parseSettings('{"opened":true}').film).toBe(true);
    expect(parseSettings('{"film":false}').film).toBe(false);
  });

  it('uses every model that was made for it, and no others', () => {
    const code = ['src/app/opening.ts', 'src/render/film.ts', 'src/render/scenery.ts', 'src/render/strap.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const id of OPENING) expect(new RegExp(`'${id}'|(put|figure)\\('${id.slice(5)}'|figures\\.${id.slice(5)}\\b|field\\('${id.slice(5)}'`).test(code), id).toBe(true);
    for (const [, id] of code.matchAll(/'(open_[a-z]+)'/g)) expect(OPENING).toContain(id);
  });

  it('has a picture from Blender for every sky and surface, and they load quickly', () => {
    const files = readdirSync('public/film');
    expect(files.sort()).toEqual(VISTA.map((id) => `${id}.webp`).sort());
    const made = [...readFileSync('blender/build_vista.py', 'utf8').matchAll(/^@scene\('([a-z]+)'\)/gm)].map((m) => m[1]);
    // The relief of the ground is made along with the ground.
    expect([...made, 'relief'].sort()).toEqual([...VISTA].sort());
    expect(files.reduce((s, f) => s + statSync(`public/film/${f}`).size, 0)).toBeLessThan(1.2e6);
  });
});

const read = async (id: string) => decodeModel(await unzip(new Blob([readFileSync(`public/models/${id}.bin`) as BlobPart]).stream()));
/** The triangles of a model, measured from its body. */
const shells = ({ nodes, parts }: Awaited<ReturnType<typeof read>>) => parts.map((p) => ({ position: p.position, index: p.index, from: 0, to: p.index.length, at: nodes[p.node].map((v, i) => v - nodes.Body[i]) as [number, number, number] }));

describe('the shape of a camera', async () => {
  it.each([HERO, ELDER, 'x100vee', 'alfa7', 'seeem500'])('of %s has all of it inside', async (id) => {
    const all = shells(await read(id));
    const solid = new Solid(all);
    let most = -Infinity;
    for (const { position, at } of all) for (let i = 0; i < position.length; i += 3) most = Math.max(most, solid.distance(position[i] + at[0], position[i + 1] + at[1], position[i + 2] + at[2]));
    expect(most).toBeLessThan(0.025);
  });

  it('knows the way out', async () => {
    const solid = new Solid(shells(await read(HERO)));
    const out = new THREE.Vector3();
    expect(solid.distance(0.4, 0.3, 0, out)).toBeLessThan(-0.1);
    // Its back is flat, and 0.17 from the middle.
    expect(solid.distance(-0.2, 0.5, -0.27, out)).toBeCloseTo(0.1, 1);
    expect(out.z).toBeLessThan(-0.95);
    expect(solid.distance(5, 0, 0)).toBe(Infinity);
  });
});

describe('a print in the ground', async () => {
  const [land, print] = [(await read('open_ground')).parts[0], (await read('open_track')).parts[0]];
  const high = terrain(land);

  it('knows how high the ground is', () => {
    const { position: p, index } = land;
    for (let i = 0; i < index.length; i += 51) {
      const [a, b, c] = [0, 1, 2].map((k) => index[i - (i % 3) + k] * 3);
      expect(high(p[a], p[a + 2])).toBeCloseTo(p[a + 1], 4);
      expect(high((p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3)).toBeCloseTo((p[a + 1] + p[b + 1] + p[c + 1]) / 3, 4);
    }
  });

  it('shows its upper side', () => {
    const { position: p, index } = print;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(p, index[i + k] * 3));
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    }
  });

  it('lies in the ground wherever somebody runs: the sole can be seen, and its edge cannot', () => {
    const tracks = new Tracks(print, new THREE.MeshBasicMaterial(), high);
    const pressed = tracks.mesh.geometry.getAttribute('pressed');
    const m = new THREE.Matrix4();
    let [sole, rim] = [0, 0];
    for (let i = 0; i < 300; i++) {
      tracks.press(((i * 7.31) % 16) - 8, ((i * 3.77) % 26) - 10, i * 0.7, i % 2 > 0);
      tracks.mesh.getMatrixAt(i, m);
      for (let k = 0; k < pressed.count; k++) {
        const v = new THREE.Vector3().fromArray(print.position, k * 3);
        const edge = v.y < -0.08;
        const over = v.applyMatrix4(m).y - high(v.x, v.z);
        if (pressed.getX(k)) sole += +(over < 0);
        else if (edge) rim += +(over > -0.04);
      }
    }
    // A print may lie across a fold in the ground, but not many do.
    expect(sole / (300 * Array.from(pressed.array).reduce((s, v) => s + v, 0))).toBeLessThan(0.03);
    expect(rim).toBe(0);
  });

  it('has the same earth as the ground, but not the same material, which would have its shader worked out again and again', () => {
    const earth = new THREE.MeshStandardMaterial({ roughness: 0.93 });
    earth.onBeforeCompile = () => {};
    earth.customProgramCacheKey = () => 'earth';
    const tracks = new Tracks(print, earth, high);
    const own = tracks.mesh.material as THREE.MeshStandardMaterial;
    expect(own).not.toBe(earth);
    expect([own.roughness, own.onBeforeCompile, own.customProgramCacheKey()]).toEqual([0.93, earth.onBeforeCompile, 'earth']);
    const gone: string[] = [];
    earth.addEventListener('dispose', () => gone.push('earth'));
    own.addEventListener('dispose', () => gone.push('own'));
    tracks.dispose();
    expect(gone).toEqual(['own']);
  });

  it('is walked over once there are too many, and gone with the shot', () => {
    const tracks = new Tracks(print, new THREE.MeshBasicMaterial(), high);
    for (let i = 0; i < 1000; i++) tracks.press(i * 0.01, 0, 0);
    expect(tracks.mesh.count).toBe(tracks.mesh.instanceMatrix.count);
    tracks.clear();
    expect(tracks.mesh.count).toBe(0);
  });
});

describe('what flies', async () => {
  const model = await read('open_spark');
  const figures: Figure[] = [];
  const batch = { spawn: () => { const f = new Figure(model.nodes, [], () => 0); figures.push(f); return f; } } as unknown as ModelBatch;

  it.each([1 / 24, 1 / 60, 1 / 144])('falls, bounces, never sinks into the ground, and is gone in the end (%f)', (dt) => {
    figures.length = 0;
    const spray = new Spray(batch, 'open_spark', 6, 0.034);
    for (let i = 0; i < 6; i++) spray.throw(new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(1 + i, 2, -1), 0.03, 1.2);
    let [top, bounced, was] = [0, false, 1];
    for (let t = 0; t < 1.1; t += dt) {
      spray.update(dt);
      for (const f of figures) expect(f.root.position.y).toBeGreaterThan(0);
      const { y } = figures[0].root.position;
      top = Math.max(top, y);
      if (was < 0.1 && y > was) bounced = true;
      was = y;
    }
    // As high as it is thrown, whatever the time between two pictures.
    expect(top).toBeGreaterThan(0.68);
    expect(top).toBeLessThan(0.82);
    expect(bounced).toBe(true);
    // Its head leads the way.
    const { f, go } = spray.flying[0];
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(f.root.quaternion).dot(go.clone().normalize())).toBeGreaterThan(0.99);
    for (let i = 0; i < 30; i++) spray.update(0.02);
    expect(spray.flying).toEqual([]);
    expect(figures.some((x) => x.shown)).toBe(false);
  });
});

it('has the screens of all cameras off in the film', () => {
  const { image } = (new Paint() as unknown as { table: THREE.DataTexture }).table;
  const screens = PALETTE.map((m, i) => [m.name, i] as const).filter(([name]) => /^(screen|lcd_)/.test(name));
  expect(screens.length).toBeGreaterThan(2);
  for (const [name, i] of screens) expect(image.data![(image.width * 2 + i) * 4 + 2], name).toBe(2);
});

describe('the strap', async () => {
  const [model, hero] = [await read('open_strap'), await read(HERO)];
  const strap = () => new Strap({ spawn: () => new Figure(model.nodes, [], () => 0) } as unknown as ModelBatch, 1);
  const lengths = (s: Strap) => s.middle.slice(1).map((p, i) => p.distanceTo(s.middle[i]));
  const [left, back] = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)];

  it('stays on the ground when a shot begins with its camera a little lower than in the rehearsal', () => {
    const s = strap();
    const low = () => Math.min(...Array.from(s['p']).filter((_, i) => i > 5 && i % 3 === 1));
    const calm = new THREE.Vector3(-0.2, 0, 0.3);
    s.settle('any', new THREE.Vector3(0, 0.6, 0), calm, left, back);
    expect(low()).toBeLessThan(0.05);
    s.settle('any', new THREE.Vector3(0, 0.55, 0), calm, left, back);
    expect(low()).toBeGreaterThan(0);
    s.update(1 / 60, new THREE.Vector3(0, 0.5, 0), calm);
    expect(low()).toBeGreaterThan(0);
  });

  it('has links as long and as wide as they were built', () => {
    const links = Object.keys(model.nodes).filter((n) => /^S\d+$/.test(n));
    expect(links.length + 1).toBe(WIDE.length - 1);
    links.forEach((n) => expect(model.nodes[n][2], n).toBeCloseTo(-LINK * Number(n.slice(1)), 5));
    for (const p of model.parts) {
      const i = Number(p.node.slice(1));
      if (!p.node.startsWith('S') || i < 5) continue;
      expect(2 * Math.max(...p.position.filter((_, k) => k % 3 === 1)), p.node).toBeCloseTo(WIDE[i], 2);
    }
  });

  it("is fastened where the hero's lugs are", () => {
    // A lug is a ring, so there is metal all around that place and none in it.
    const body = hero.parts.filter((p) => p.node === 'Body');
    for (const [x, y, z] of LUGS) {
      const near = body.flatMap(({ position: p }) => Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 1] - y, p[i * 3 + 2] - z]).filter((v) => Math.abs(v[0] - x) < 0.01 && Math.hypot(v[1], v[2]) < 0.05));
      for (const [up, along] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(near.some((v) => v[1] * up + v[2] * along > 0.02), `${x} ${up} ${along}`).toBe(true);
      expect(near.every((v) => Math.hypot(v[1], v[2]) > 0.02)).toBe(true);
    }
  });

  it.each([1 / 144, 1 / 60, 1 / 20])('holds together, stays fastened and flies with the wind at %f seconds a picture', (dt) => {
    const s = strap();
    const at = new THREE.Vector3(0, 0.9, 0);
    const wind = new THREE.Vector3(5, 0.8, 0);
    s.settle('a', at, wind, left, back);
    for (let t = 0; t < 2; t += dt) {
      at.z -= 5 * dt;
      s.update(dt, at, wind);
      for (const l of lengths(s)) expect(l).toBeLessThan(LINK * 1.35);
      expect(s.middle[0].distanceTo(at)).toBeLessThan(1e-9);
      expect(s.middle.every((p) => Number.isFinite(p.x) && p.y > 0)).toBe(true);
    }
    const end = s.middle.at(-1)!;
    expect(end.x).toBeGreaterThan(1);
    // Somebody running leaves it behind.
    expect(end.z).toBeGreaterThan(at.z);
  });

  it('is blown against a camera, and around it, but never through it', () => {
    const solid = new Solid(shells(hero));
    const other = new THREE.Object3D();
    const s = strap();
    const at = new THREE.Vector3(-0.67, 0.8, 0);
    const wind = new THREE.Vector3(4, 0.5, 0.3);
    other.position.set(0, 0.22, 0);
    other.updateMatrixWorld();
    const around = [new Obstacle(solid, other)];
    s.settle('a', at, wind, left, back, around);
    let near = Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      // It moves, too.
      const by = 0.3 * Math.sin(t * 5);
      other.position.x = by;
      other.updateMatrixWorld();
      around.forEach((o) => o.move());
      s.update(1 / 60, at.clone().setX(at.x + by), wind, around);
      for (const p of s.middle.slice(2)) near = Math.min(near, solid.distance(p.x - by, p.y - 0.22, p.z));
    }
    expect(near).toBeGreaterThan(0.01);
    expect(near).toBeLessThan(0.1);
  });

  it('starts calmly, however short the first moment is', () => {
    const s = strap();
    const [at, wind] = [new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(1, 0.4, 1)];
    s.settle('a', at, wind, left, back);
    const first = s.middle;
    at.y += 0.002;
    s.update(1e-4, at, wind);
    for (let i = 0; i < 6; i++) s.update(1 / 60, at, wind);
    s.middle.forEach((p, i) => expect(p.distanceTo(first[i])).toBeLessThan(0.12));
  });

  it('hangs the same way each time a shot begins', () => {
    const s = strap();
    const [at, wind] = [new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(2, 0.4, 1)];
    s.settle('a', at, wind, left, back);
    const first = s.middle;
    s.update(0.05, at, wind);
    s.settle('b', at, wind.clone().negate(), left, back);
    expect(s.middle.at(-1)!.distanceTo(first.at(-1)!)).toBeGreaterThan(0.5);
    s.settle('a', at, wind, left, back);
    s.middle.forEach((p, i) => expect(p.distanceTo(first[i])).toBeLessThan(1e-9));
  });
});
