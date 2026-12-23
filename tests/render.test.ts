import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNITS, WILD } from '../src/data/units';
import { Assets, PROPS } from '../src/render/assets';
import type { Sources } from '../src/render/assets';
import { ModelBatch } from '../src/render/batch';
import { FxLayer } from '../src/render/fx';
import type { Model, ModelPart } from '../src/render/modelCodec';
import { breathe, caughtUp, pause, shown as onScreen } from '../src/render/pace';
import { FRAGMENT_SWAPS, PALETTE, Paint, VERTEX_SWAPS, WORN_FRAGMENT, WORN_VERTEX, swap } from '../src/render/paint';
import { patient } from '../src/render/patient';
import { rehearsed } from '../src/render/rehearse';
import { strips } from '../src/render/strips';
import { write } from '../src/ui/overlay';
import { reportRows } from '../src/ui/report';

const part = (node: string, leather = false): ModelPart => ({
  node, leather, verts: 3, indices: 3, runs: [[1, 3]], sphere: [0, 0, 0, 1],
  position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  paint: new Uint8Array([1, 1, 1]), index: new Uint32Array([0, 1, 2]), uv: () => new Float32Array(6),
});
const model = (): Model => ({ nodes: { Body: [0, 0.4, 0], LegL: [-0.2, 0.3, 0], LegR: [0.2, 0.3, 0] }, parts: [part('Body'), part('Body', true), part('LegL'), part('LegR')] });
const batches = (b: ModelBatch) => b.group.children as THREE.BatchedMesh[];

describe('paint', () => {
  it('finds every line it replaces in the standard shader', () => {
    // Fails if a Three.js update rewrites the shader; without this, cameras would silently turn white.
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    for (const [a] of VERTEX_SWAPS) expect(vertexShader.split(a).length, a).toBe(2);
    for (const [a] of FRAGMENT_SWAPS) expect(fragmentShader.split(a).length, a).toBe(2);
    expect(swap(fragmentShader, FRAGMENT_SWAPS)).toContain('vec4( vBase, opacity )');
    // What use has done to them goes on top of that.
    const [vertex, fragment] = [swap(vertexShader, VERTEX_SWAPS), swap(fragmentShader, FRAGMENT_SWAPS)];
    for (const [a] of WORN_VERTEX) expect(vertex.split(a).length, a).toBe(2);
    for (const [a] of WORN_FRAGMENT) expect(fragment.split(a).length, a).toBe(2);
  });

  it('keeps every material at full precision', () => {
    const p = new Paint();
    const v = p.table.image.data as Float32Array;
    PALETTE.forEach((m, i) => {
      expect([...v.subarray(i * 4, i * 4 + 3)]).toEqual(m.color.map(Math.fround));
      const glow = (PALETTE.length + i) * 4;
      expect([...v.subarray(glow, glow + 3)]).toEqual(m.emissive.map(Math.fround));
      const surface = (PALETTE.length * 2 + i) * 4;
      expect([...v.subarray(surface, surface + 2)]).toEqual([m.roughness, m.metalness].map(Math.fround));
      // The opening film is no place for what the screens on their backs show.
      if (m.name.startsWith('lcd_')) expect(v[surface + 2], m.name).toBe(2);
    });
  });

  it('uploads the table again only when the paper really changes', () => {
    const p = new Paint();
    p.setPaper(new THREE.Color('#57a9a3'));
    const { version } = p.table;
    p.setPaper(new THREE.Color('#57a9a3'));
    expect(p.table.version).toBe(version);
    p.setPaper(new THREE.Color('#e27a63'));
    expect(p.table.version).toBe(version + 1);
  });
});

describe('model batch', () => {
  const make = (instances = 100) => {
    const b = new ModelBatch(new Paint(), { paint: { verts: 30, indices: 30 }, leather: { verts: 10, indices: 10 } }, true, instances);
    b.define('cam', model());
    return b;
  };

  it('draws any number of cameras with two meshes', () => {
    const b = make();
    for (let i = 0; i < 26; i++) b.spawn('cam');
    expect(b.group.children).toHaveLength(2);
    expect(b.instances).toBe(26 * 4);
    for (const m of batches(b)) expect(m.geometry.index).not.toBeNull();
  });

  it('gives the graphics card texture coordinates only for leather', () => {
    const [paint, leather] = batches(make());
    expect(paint.geometry.attributes.uv).toBeUndefined();
    expect(leather.geometry.attributes.uv).toBeDefined();
  });

  it('hides a camera until it has a place, then follows its nodes', () => {
    const b = make();
    const f = b.spawn('cam');
    const [paint] = batches(b);
    expect([0, 1, 2].map((i) => paint.getVisibleAt(i))).toEqual([false, false, false]);
    const top = new THREE.Object3D();
    top.position.set(3, 0, -2);
    top.add(f.root);
    f.nodes.LegL.rotation.x = 0.5;
    f.sync(true, top);
    expect(paint.getVisibleAt(1)).toBe(true);
    const at = paint.getMatrixAt(1, new THREE.Matrix4());
    f.nodes.LegL.matrixWorld.elements.forEach((v, i) => expect(at.elements[i]).toBeCloseTo(v, 6));
    expect(at.elements[12]).toBeCloseTo(2.8);
  });

  it('reuses the places of cameras that left, and grows when full', () => {
    const b = make(6);
    for (let round = 0; round < 50; round++) {
      const team = [b.spawn('cam'), b.spawn('cam')];
      team.forEach((f) => f.dispose());
    }
    expect(b.instances).toBe(0);
    expect(batches(b)[0].maxInstanceCount).toBe(6);
    for (let i = 0; i < 5; i++) b.spawn('cam');
    expect(b.instances).toBe(20);
    expect(batches(b)[0].maxInstanceCount).toBeGreaterThanOrEqual(15);
  });

  it('says so when a model is missing', () => {
    expect(() => make().spawn('nope')).toThrow(/not been loaded/);
  });
});

describe('effects', () => {
  beforeEach(() => {
    const context = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  /** What decides which shader Three builds for these simple materials. */
  const kind = (o: THREE.Object3D) => {
    const { material: m, geometry: g } = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    return [m.type, m.map ? 'map' : '', m.side, m.transparent, m.toneMapped, m.side === THREE.DoubleSide && m.transparent && !m.forceSinglePass ? 'two passes' : '', g.attributes.normal ? 'normals' : ''].join();
  };
  const kinds = (g: THREE.Object3D) => {
    const s = new Set<string>();
    g.traverse((o) => (o as THREE.Mesh).material && s.add(kind(o)));
    return s;
  };
  const playAll = (fx: FxLayer) => {
    const a = new THREE.Vector3(-2, 1, 0);
    const b = new THREE.Vector3(3, 1, 1);
    fx.pop(a, 1);
    fx.blast(a, 1.5, '#fff');
    fx.shot(a, b, 1, '#f00', true);
    for (const brand of [null, 'cannon', 'nikkon', 'sonny', 'fudgifilm', 'leeka', 'hassleblad', 'polaroyd', 'gobro', 'redd', 'pentacks', 'olympuss', 'kodakk', 'djeye', 'loggitek'] as const) fx.attack(brand, a, b, 1, '#f00');
    fx.smoke(a);
    fx.spotlight(a, 1, 1);
    fx.confetti(a, 6, ['#f00', '#0f0']);
    fx.memento(a, new THREE.Texture());
    fx.bolt(a, b, 1, '#00f');
    fx.beam(a, b, 1, '#f80');
    fx.wave(a, new THREE.Vector3(1, 0, 0), 1, '#f44');
    fx.zone([a, b], 1, '#203');
  };

  it('uses no shader that was not compiled ahead of time', () => {
    const fx = new FxLayer();
    playAll(fx);
    const ready = kinds(fx.samples);
    for (const k of kinds(fx.group)) expect([...ready]).toContain(k);
  });

  it('cleans up after itself but keeps the shared shaders alive', () => {
    const fx = new FxLayer();
    let lost = 0;
    for (const g of [fx.samples, fx.shadowSamples]) g.traverse((o) => (o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.Material).addEventListener('dispose', () => lost++));
    playAll(fx);
    const used = new Set<THREE.Material>();
    const freed = new Set<THREE.Material>();
    fx.group.traverse((o) => (o as THREE.Mesh).material && used.add((o as THREE.Mesh).material as THREE.Material));
    const shared = [...used].filter((m) => { let s = false; fx.samples.traverse((o) => { if ((o as THREE.Mesh).material === m) s = true; }); return s; });
    used.forEach((m) => m.addEventListener('dispose', () => freed.add(m)));
    for (let i = 0; i < 100; i++) fx.update(0.05);
    expect(fx.group.children).toHaveLength(0);
    expect(shared).toHaveLength(2);
    expect([...used].filter((m) => !freed.has(m))).toEqual(shared);
    expect(lost).toBe(0);
  });
});

describe('rehearsal', () => {
  it('compiles once per material in the background, then draws', async () => {
    const calls: string[] = [];
    const renderer = { autoClear: true, render: () => calls.push('draw'), compileAsync: async () => void calls.push('compile') } as unknown as THREE.WebGLRenderer;
    const { tool, ready } = rehearsed(renderer, (r) => (o: THREE.Object3D) => { r.autoClear = false; r.render(o, new THREE.Camera()); });
    const mesh = new THREE.Mesh();
    tool(mesh);
    tool(mesh);
    mesh.material = new THREE.MeshBasicMaterial();
    tool(mesh);
    expect(calls).toEqual(['compile', 'compile']);
    expect(renderer.autoClear).toBe(false);
    await ready();
    tool(mesh);
    expect(calls.at(-1)).toBe('draw');
  });
});

describe('waiting for shaders', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval', 'performance'] }));
  afterEach(() => void vi.useRealTimers());

  /** A browser that has compiled everything, but only says so of the first `told` of them until it is asked for the outcome of one. */
  const rig = (count: number, told: (ms: number) => number) => {
    const from = performance.now();
    const asked: unknown[] = [];
    const programs = Array.from({ length: count }, (_, i) => ({ program: i, isReady: () => asked.length > 0 || i < told(performance.now() - from) }));
    const gl = { LINK_STATUS: 7, getProgramParameter: (p: unknown, what: number) => void asked.push([p, what]) };
    const renderer = {
      info: { programs }, getContext: () => gl,
      compileAsync: () => new Promise<void>((done) => { const look = () => (programs.every((p) => p.isReady()) ? done() : setTimeout(look, 10)); look(); }),
    } as unknown as THREE.WebGLRenderer;
    patient(renderer, 3000, 250);
    return { renderer, asked };
  };
  const compile = (r: THREE.WebGLRenderer) => {
    const state = { done: false };
    void r.compileAsync(new THREE.Scene(), new THREE.Camera()).then(() => (state.done = true));
    return state;
  };

  it('asks once, directly, when the browser never says that they are ready', async () => {
    const { renderer, asked } = rig(18, () => 2);
    const jobs = [compile(renderer), compile(renderer)];
    await vi.advanceTimersByTimeAsync(2900);
    expect(asked).toEqual([]);
    expect(jobs.map((j) => j.done)).toEqual([false, false]);
    await vi.advanceTimersByTimeAsync(700);
    // The first of those that aren't ready.
    expect(asked).toEqual([[2, 7]]);
    expect(jobs.map((j) => j.done)).toEqual([true, true]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never asks while there is progress, however slow, because that would hold up the page', async () => {
    const { renderer, asked } = rig(8, (ms) => Math.floor(ms / 2000));
    const job = compile(renderer);
    await vi.advanceTimersByTimeAsync(16_500);
    expect(job.done).toBe(true);
    expect(asked).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits for the graphics card without holding anything up, but not for ever', async () => {
    const card = (busy: number) => {
      const from = performance.now();
      return {
        SYNC_STATUS: 1, UNSIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, flush: vi.fn(), fenceSync: () => ({}), deleteSync: vi.fn(),
        getSyncParameter: () => (performance.now() - from < busy ? 2 : 4),
      };
    };
    for (const [busy, least, most] of [[0, 0, 0], [100, 100, 110], [Infinity, 500, 510]]) {
      const gl = card(busy);
      const from = performance.now();
      let took = -1;
      void caughtUp(gl as unknown as WebGL2RenderingContext, 500).then(() => (took = performance.now() - from));
      await vi.advanceTimersByTimeAsync(600);
      expect(took).toBeGreaterThanOrEqual(least);
      expect(took).toBeLessThanOrEqual(most);
      expect(gl.flush).toHaveBeenCalledOnce();
      expect(gl.deleteSync).toHaveBeenCalledOnce();
    }
    // Nothing to wait for on a card that has been reset.
    await caughtUp({ fenceSync: () => null } as unknown as WebGL2RenderingContext);
  });
});

describe('sending a picture in strips', () => {
  const rig = () => {
    const log: (readonly [from: number, to: number] | string)[] = [];
    const picture = { width: 50, height: 300 };
    const texture = new THREE.Texture(picture as ImageBitmap);
    const renderer = {
      getContext: () => ({ fenceSync: () => null }),
      initTexture: (t: THREE.Texture) => log.push(`${t === texture ? 'room' : '?'} ${t.source.dataReady ? 'and all of it' : 'only'}`),
      copyTextureToTexture: (from: THREE.Texture, to: THREE.Texture, part: THREE.Box2, at: THREE.Vector2) => {
        expect(from).not.toBe(texture);
        expect(from.image).toBe(picture);
        expect(to).toBe(texture);
        expect([part.min.x, part.max.x, at.x, at.y]).toEqual([0, 50, 0, part.min.y]);
        log.push([part.min.y, part.max.y]);
      },
    } as unknown as THREE.WebGLRenderer;
    return { log, texture, renderer };
  };

  it('sends every row once', async () => {
    const { log, texture, renderer } = rig();
    await strips(renderer, texture, () => true, 128);
    expect(log).toEqual(['room only', [0, 128], [128, 256], [256, 300]]);
    // After a reset, Three has to send all of it.
    expect(texture.source.dataReady).toBe(true);
  });

  it('stops when it is no longer wanted', async () => {
    const { log, texture, renderer } = rig();
    await strips(renderer, texture, () => log.length < 2, 128);
    expect(log).toEqual(['room only', [0, 128]]);
  });
});

describe('loading', () => {
  const blank = (() => {
    const text = new TextEncoder().encode(JSON.stringify({ nodes: {}, parts: [], position: [0, 0], normal: [0, 0] }));
    const b = new Uint8Array(4 + text.length);
    new DataView(b.buffer).setUint32(0, text.length, true);
    b.set(text, 4);
    return b;
  })();
  const rig = (fail = '') => {
    const asked: string[] = [];
    const defined: string[] = [];
    const from: Sources = {
      model: async (id, priority) => { asked.push(`${id} ${priority}`); if (id === fail) throw new Error('offline'); return blank; },
      grain: async () => ({}) as ImageBitmap,
      portrait: async () => ({}) as ImageBitmap,
      around: async () => ({}) as ImageBitmap,
      vista: async () => ({}) as ImageBitmap,
    };
    const grain = vi.fn();
    return { asked, defined, grain, assets: new Assets((id) => defined.push(id), grain, from) };
  };
  const shown = UNITS.slice(3, 12).map((u) => u.id);

  it('fetches only what the title shows, then everything else exactly once', async () => {
    const { asked, defined, grain, assets } = rig();
    const progress: number[] = [];
    await assets.first(shown, (s) => progress.push(s));
    expect(defined).toEqual(['arena', 'title_back', ...shown]);
    expect(asked.every((a) => a.endsWith('high'))).toBe(true);
    expect(grain).toHaveBeenCalledOnce();
    expect(progress.at(-1)).toBe(1);
    await assets.rest(shown);
    // Sets wait until a round is played there.
    expect([...defined].sort()).toEqual(['arena', ...PROPS, ...[...UNITS, ...WILD].map((u) => u.id)].sort());
    expect(assets.share).toBe(1);
  });

  it('reports a failed download', async () => {
    await expect(rig(shown[2]).assets.first(shown, () => {})).rejects.toThrow('offline');
  });

  it('waits for a picture on the screen, but not in a tab that nobody sees', async () => {
    const drawn: (() => void)[] = [];
    const page = { hidden: false };
    vi.stubGlobal('document', page);
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => drawn.push(f));
    try {
      let there = false;
      void onScreen().then(() => (there = true));
      for (let i = 0; i < 2; i++) {
        await pause();
        expect(there).toBe(false);
        drawn.shift()!();
      }
      await pause();
      expect(there).toBe(true);
      page.hidden = true;
      await onScreen();
      expect(drawn).toEqual([]);
      // Should no picture ever come.
      page.hidden = false;
      await onScreen();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('pauses only when a slice of work is used up', async () => {
    await pause();
    await breathe(Infinity);
    expect(await breathe(performance.now())).toBe(false);
    expect(await breathe(performance.now() + 50)).toBe(true);
  });
});

describe('interface writes', () => {
  it('skips a style that already has the value', () => {
    const set = vi.fn();
    const done = {};
    for (const v of ['50%', '50%', '40%', '40%']) write(done, 'hp', v, set);
    expect(set.mock.calls).toEqual([['50%'], ['40%']]);
  });

  it('ranks each team by damage', () => {
    const fighters = [[0, 10], [1, 200], [0, 90], [1, 0]].map(([team, dealt], uid) => ({ uid, team, dealt }));
    const [own, foes] = reportRows({ fighters } as unknown as Parameters<typeof reportRows>[0]);
    expect(own.map((r) => [r.f.uid, r.share, r.total])).toEqual([[2, '45%', '90'], [0, '5%', '10']]);
    expect(foes.map((r) => r.share)).toEqual(['100%', '0%']);
  });
});
