import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SetId } from '../data/choices';
import { PAPER_SETS } from '../data/looks';
import type { Feature } from '../sim/combat';
import { CELLS, HALF, cellPos, colOf, rotateCell } from '../sim/hex';
import { BENCH_SIZE } from '../game/state';
import { ModelBatch } from './batch';
import { patient } from './patient';
import { rehearsed } from './rehearse';
import type { Figure } from './batch';
import { Debris } from './debris';
import { Shows } from './shows';
import { XRay, blocked } from './xray';
import type { Seen } from './xray';
import { Contact } from './contact';
import { FxLayer } from './fx';
import { Life } from './life';
import { Air, weatherFor } from './weather';
import { SoftFocus } from './softFocus';
import { MOODS } from './mood';
import type { Mood } from './mood';
import type { Model } from './modelCodec';
import data from './models.json';
import { pause } from './pace';
import { Paint } from './paint';

/** Seamless paper rolls, changed every few rounds. */
export const paperFor = (round: number, set = 'paper-studio') => {
  const papers = PAPER_SETS[set] ?? PAPER_SETS['paper-studio'];
  return papers[Math.floor((round - 1) / 3) % papers.length][1];
};

const UP = new THREE.Vector3(0, 1, 0);
const BENCH_PITCH = 1.4;
const BENCH_Z = 5.75;
export const benchPos = (slot: number) => new THREE.Vector3((slot - (BENCH_SIZE - 1) / 2) * BENCH_PITCH, 0.06, BENCH_Z);
/** Cells with an apple box on them. */
const raised = new Set<number>();
/** The marks are printed in a darker tone of the paper, or on dark paper in a lighter one: how strongly, and in what. */
const DARK_LINE = { color: new THREE.Color('#1b1206'), opacity: 0.2 };
const LIGHT_LINE = { color: new THREE.Color('#ffffff'), opacity: 0.38 };
const BOX_HEIGHT = 0.24;
export const boardPos = (cell: number) => {
  const { x, z } = cellPos(cell);
  return new THREE.Vector3(x, raised.has(cell) ? BOX_HEIGHT : 0, z);
};

/** Parts of the set that cast no shadow. The bench and the props around it do. */
const SHADOWLESS = ['Table', 'Sweep', 'Lights'];
/** How bright a place's picture is as a reflection, next to the studio's lamps. */
const SKY = 1.6;
/** Batch entries to start with: thirty cameras of three moving parts each, their kit and gold parts, passers-by, and a few dozen props. The batch grows if that runs out. */
const ENTRIES = 360;

/** Nothing moves these, so their matrices are worked out once. */
function freeze<T extends THREE.Object3D>(o: T): T {
  o.updateMatrix();
  o.matrixAutoUpdate = false;
  return o;
}

/** Which picture the camera is framing: the title line-up, table with bench, board alone, or the team at the end of a run, on the podium if it won. */
export type Shot = 'title' | 'stand' | 'shop' | 'battle' | 'over' | 'won';
/** Soft focus begins this far back on the table, behind the last camera in the picture. */
const FOCUS: Partial<Record<Shot, number>> = { title: -1.1, stand: -2.2, over: -1.3, won: -2.1 };

/** Pixels of the window covered by interface, so the table can be centred in what is left. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Something that has the whole picture to itself for a while. */
export interface Reel {
  draw(r: THREE.WebGLRenderer): void;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 120);
  readonly fx = new FxLayer();
  /** Every camera on the table, plus the bench and props, in one draw call. */
  readonly cameras: ModelBatch;
  readonly paint = new Paint();
  readonly debris: Debris;
  readonly shows: Shows;
  private readonly xray: XRay;
  /** What moves about around the table. */
  readonly side: ModelBatch;
  readonly life: Life;
  /** What is in the air: rain, seeds, dust. */
  readonly air: Air;
  private readonly contact = new Contact();
  private readonly soft = new SoftFocus();
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Cameras that should be visible even behind others. */
  private seen: readonly Seen[] = [];
  /** Whether the picture may shake. */
  shakes = true;
  /** Whether the view may move along with a battle. */
  roams = true;
  /** Whether the graphics card has lost everything, and who wants to know. */
  lost = false;
  onLost = () => {};
  onBack = () => {};
  /** Told about every knock the table takes. */
  onJolt = (_amount: number) => {};
  private eased = 0;
  private readonly paper = new THREE.Color(paperFor(1));
  private set: Figure | undefined;
  /** Each place's own batches: what casts no shadow, and what does. */
  private readonly places = new Map<string, ModelBatch[]>();
  /** Odds and ends that stand behind the title. */
  private backdrop: ModelBatch | undefined;
  /** Everything round each place, for lenses to reflect. The studio's own lamps do for the studio. */
  private readonly around = new Map<string, THREE.Texture>();
  private readonly mirrors = new Map<string, THREE.WebGLRenderTarget>();
  private mirror: ((around: THREE.Texture | null) => THREE.WebGLRenderTarget) | undefined;
  private place: SetId = 'studio';
  private lightNow: keyof typeof MOODS = 'day';
  private readonly airborne: ModelBatch;
  private readonly key: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly sky: THREE.HemisphereLight;
  private readonly background = new THREE.Color(MOODS.day.back);
  private readonly mood: { goal: Mood; dim: number; dimGoal: number; settled: boolean } = { goal: MOODS.day, dim: 0, dimGoal: 0, settled: false };
  private readonly lit = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>();
  private readonly shaded = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>();
  private boxes: Figure[] = [];
  /** Where the picture is drawn towards for a moment, and how much. */
  private readonly close = { at: new THREE.Vector3(), k: 0, goal: 0 };
  /** Following the action: how far the middle has moved, how much closer in, and how far round. */
  private readonly chase = { at: new THREE.Vector3(), goal: new THREE.Vector3(), near: 0, nearGoal: 0, turn: 0, on: false, t: 0 };
  /** Looking around freely, for taking pictures. */
  private free: { yaw: number; pitch: number; far: number; at: THREE.Vector3 } | null = null;
  private compiled = false;
  /** What is being shown instead of the table. */
  private reel: Reel | null = null;
  /** An empty batch whose material casts the batch's shadows; keeps that shader compiled. */
  private readonly shadowSample = new ModelBatch(this.paint, { paint: { verts: 0, indices: 0 } }, false, 1, new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), true);
  private readonly paperGoal = new THREE.Color(paperFor(1));
  private readonly grid = new THREE.Group();
  private readonly homeMat: THREE.MeshBasicMaterial;
  private readonly awayMat: THREE.MeshBasicMaterial;
  private readonly marker: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private shot: Shot = 'title';
  private fovGoal = 30;
  private gridGoal = 1;
  private readonly eye = new THREE.Vector3(0, 15, 17);
  private readonly look = new THREE.Vector3();
  private readonly eyeGoal = new THREE.Vector3(0, 15, 17);
  private readonly lookGoal = new THREE.Vector3();
  private shake = 0;
  private softFrom = 0;
  /** Things that stand further back than usual and still have to be sharp. */
  sharpTo: number | null = null;
  private readonly tone = new THREE.Color();
  private readonly room = new THREE.Color(MOODS.day.back);
  private readonly aimed = new THREE.Vector3();
  private readonly size = { w: 0, h: 0 };

  constructor(canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }));
    // Three asks for these when it first needs them. By then the graphics card is busy with shaders, and each answer would take a good part of a second.
    for (const e of ['EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile', 'WEBGL_multi_draw', 'WEBGL_clip_cull_distance', 'OVR_multiview2']) r.extensions.has(e);
    r.capabilities.getMaxAnisotropy();
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.02;
    // Reading back each program's log makes the browser wait for the compiler.
    r.debug.checkShaderErrors = import.meta.env.DEV;
    patient(r);

    this.scene.background = this.background;
    this.scene.fog = new THREE.Fog(this.background, 34, 60);

    const key = (this.key = new THREE.DirectionalLight());
    key.position.set(...MOODS.day.from);
    key.castShadow = true;
    key.shadow.mapSize.set(4096, 4096);
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 2, far: 40 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 4;
    const fill = (this.fill = new THREE.DirectionalLight());
    fill.position.set(10, 9, 5);
    this.sky = new THREE.HemisphereLight('#ffffff', '#a89c8c');
    this.scene.add(freeze(key), freeze(fill), freeze(this.sky));
    this.light(1);

    this.paint.setPaper(this.paper);
    this.cameras = new ModelBatch(this.paint, data.room, true, ENTRIES);
    this.debris = new Debris(this.cameras);
    this.shows = new Shows(this.cameras);
    this.xray = new XRay(this.cameras, this.paint);
    this.side = new ModelBatch(this.paint, data.around, true, 40);
    this.life = new Life(this.side, this.fx);
    this.airborne = new ModelBatch(this.paint, data.air, false, 12, this.paint.paint, true);
    this.air = new Air(this.airborne);
    this.scene.add(this.cameras.group, this.side.group, this.airborne.group, freeze(this.grid), this.contact.mesh, this.fx.group, this.fx.marks);

    // Hex marks, printed on the paper in a darker tone of itself.
    const hex = (r0: number) =>
      Array.from({ length: 6 }, (_, i) => new THREE.Vector2(Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * r0, Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * r0));
    const outline = new THREE.Shape(hex(0.85));
    outline.holes.push(new THREE.Path(hex(0.8)));
    const outlineGeo = new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2);
    const mat = () => new THREE.MeshBasicMaterial({ color: DARK_LINE.color, transparent: true, opacity: DARK_LINE.opacity, depthWrite: false });
    this.homeMat = mat();
    this.awayMat = mat();
    for (const [home, m] of [[true, this.homeMat], [false, this.awayMat]] as const) {
      const marks = Array.from({ length: CELLS }, (_, c) => c).filter((c) => colOf(c) < HALF === home).map((c) => {
        const p = boardPos(c);
        return outlineGeo.clone().translate(p.x, 0.012, p.z);
      });
      const mesh = freeze(new THREE.Mesh(mergeGeometries(marks), m));
      // Printed on the paper, so every see-through effect goes over it.
      mesh.renderOrder = -1;
      this.grid.add(mesh);
      marks.forEach((g) => g.dispose());
    }
    outlineGeo.dispose();
    this.marker = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(hex(0.8))).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }),
    );
    this.marker.visible = false;
    this.scene.add(this.marker);
    for (const [m, color, opacity] of [[this.lit, '#fffbe6', 0.62], [this.shaded, '#101a26', 0.42]] as const) {
      m.material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      m.renderOrder = -1;
      m.visible = false;
      this.scene.add(freeze(m));
    }
    addEventListener('resize', () => this.resize());
    this.guard(canvas);
  }

  /**
   * Light the scene and compile its shaders. Runs while the models download, one job at a time,
   * and lets the driver compile in the background, so the first real frame has nothing to wait for.
   */
  async prepare() {
    await pause();
    const { mirror, ready, blanks } = this.reflections();
    this.scene.environment = blanks[1].texture;
    await pause();
    const compiling = [this.renderer.compileAsync(this.scene, this.camera), this.prepareOffscreen(this.shadowSample.group, this.scene), this.renderer.compileAsync(this.xray.sample.group, this.camera), this.renderer.compileAsync(this.soft.samples, this.camera)];
    await ready();
    this.mirror = mirror;
    this.reflect('studio');
    for (const b of blanks) b.dispose();
    await Promise.all(compiling);
    this.compiled = true;
    this.upload();
  }

  /** The tool that turns a place into light and reflections. It has to be ready before it is used. */
  private reflections() {
    const room = new RoomEnvironment();
    const light = rehearsed(this.renderer, (r) => new THREE.PMREMGenerator(r));
    const { scene: outside, sky } = this.outside();
    const mirror = (around: THREE.Texture | null) => {
      sky.map = around;
      return around ? light.tool.fromScene(outside, 0.012) : light.tool.fromScene(room, 0.03);
    };
    // The rehearsal's results are blank, but they have the right shape for the scene's shaders to compile against.
    const blanks = [mirror(new THREE.DataTexture(new Uint8Array(4), 1, 1)), mirror(null)];
    return { mirror, blanks, ready: light.ready };
  }

  /** The graphics card can be reset at any time, by its driver, by sleep, or by running out of memory. Everything it held is gone then. */
  private guard(canvas: HTMLCanvasElement) {
    canvas.addEventListener('webglcontextlost', (e) => {
      // Asks the browser for a new one.
      e.preventDefault();
      this.lost = true;
      this.onLost();
    });
    // Three listens as well, and was first, so by now it is ready to draw again.
    canvas.addEventListener('webglcontextrestored', () => void this.restore().catch((e) => console.warn(e)));
  }

  /** Models, pictures and shaders go back by themselves as they are drawn. What had been worked out on the card has to be made again. */
  private async restore() {
    this.mirrors.clear();
    this.mirror = undefined;
    const { mirror, ready, blanks } = this.reflections();
    await Promise.all([ready(), this.prepareEffects()]);
    for (const b of blanks) b.dispose();
    this.mirror = mirror;
    this.showSet();
    this.lost = false;
    this.upload();
    this.onBack();
  }

  /**
   * How much the picture may cost. 0 is everything. 1 leaves out what is least missed: the soft focus, what moves
   * round the table, and half the size of the shadow map. 2 also draws fewer pixels. Smooth edges, soft shadows,
   * outlines and reflections always stay.
   */
  ease(level: number) {
    if (level === this.eased) return;
    this.eased = level;
    const full = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(level === 2 ? Math.max(Math.min(full, 1) * 0.8, full * 0.64) : full);
    const side = level ? 2048 : 4096;
    if (this.key.shadow.mapSize.x !== side) {
      this.key.shadow.mapSize.set(side, side);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.showSet();
  }

  /** A ball with a picture of a place on the inside, and two lamps so that lenses keep their sparkle. */
  private outside() {
    const scene = new THREE.Scene();
    const sky = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(SKY) });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24).scale(1, 1, -1), sky);
    scene.add(ball);
    for (const [x, y, z, w, h, power] of [[-16, 14.4, 8.2, 2.7, 2.4, 50], [-0.5, 10, 14.5, 4.4, 5.4, 43]]) {
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide }));
      lamp.position.set(x, y, z);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    }
    return { scene, sky };
  }

  /** Have lenses and metal reflect the place the table stands in. */
  private reflect(place: string) {
    if (!this.mirror) return;
    let made = this.mirrors.get(place);
    if (!made) {
      const around = this.around.get(place);
      if (place !== 'studio' && !around) return;
      this.mirrors.set(place, (made = this.mirror(around ?? null)));
    }
    this.scene.environment = made.texture;
  }

  /**
   * Compile for drawing into a texture, as the shadow map and the environment light are. Shadow
   * shaders are not part of the scene, so compileAsync can't see them; these stand-ins get Three to
   * build the very same programs. That includes leaving out fog, which shadows are drawn without.
   */
  private prepareOffscreen(o: THREE.Object3D, lights: THREE.Scene) {
    const target = new THREE.WebGLRenderTarget(1, 1);
    const { fog } = lights;
    lights.fog = null;
    this.renderer.setRenderTarget(target);
    const ready = this.renderer.compileAsync(o, this.camera, lights);
    this.renderer.setRenderTarget(null);
    lights.fog = fog;
    target.dispose();
    return ready;
  }

  /** Send new model data to the graphics card now, by drawing a single pixel, instead of all at once in the first real frame. */
  upload() {
    // Drawing any earlier would make the browser wait for the shaders.
    if (!this.compiled) return;
    const r = this.renderer;
    r.setScissor(0, 0, 1, 1);
    r.setScissorTest(true);
    r.render(this.scene, this.camera);
    r.setScissorTest(false);
  }

  /** Compile the effects too. They first show up mid-battle, where a pause would hurt most. */
  async prepareEffects() {
    await Promise.all([this.renderer.compileAsync(this.fx.samples, this.camera, this.scene), this.prepareOffscreen(this.fx.shadowSamples, this.scene)]);
    for (const t of this.fx.textures) this.renderer.initTexture(t);
  }

  define(id: string, model: Model) {
    if (/^(move|rival)_/.test(id)) return this.side.define(id, model);
    if (id.startsWith('air_')) return this.airborne.define(id, model);
    if (id === 'title_back') {
      this.backdrop = this.scenery(id, model, () => true, true);
      this.backdrop.group.position.z = -4.3;
      this.backdrop.group.updateMatrixWorld();
      return this.showSet();
    }
    if (id !== 'arena') return this.cameras.define(id, model);
    this.places.set('studio', [this.scenery(id, model, (n) => SHADOWLESS.includes(n), false)]);
    this.cameras.define(id, { nodes: model.nodes, parts: model.parts.filter((p) => !SHADOWLESS.includes(p.node)) });
    this.set = this.cameras.spawn(id);
    this.set.sync();
    this.showSet();
  }

  /** Some of a set's parts, in a batch of their own. */
  private scenery(id: string, model: Model, wanted: (node: string) => boolean, castShadow: boolean) {
    const parts = model.parts.filter((p) => wanted(p.node));
    const sum = (k: 'verts' | 'indices') => parts.reduce((s, p) => s + p[k], 0);
    // Tinted along with the cameras' batch only so that they share its shader.
    const batch = new ModelBatch(this.paint, { paint: { verts: sum('verts'), indices: sum('indices') } }, castShadow, parts.length + 1, this.paint.paint, true);
    batch.define(id, { nodes: model.nodes, parts });
    batch.spawn(id).sync();
    // The paper fills most of the picture. Drawn last, it skips the pixels that cameras already cover.
    for (const m of batch.group.children) m.renderOrder = 1;
    this.scene.add(batch.group);
    return batch;
  }

  /** Hand the picture over to something else, which may borrow the cameras and the effects, or take it all back. */
  lend(reel: Reel | null) {
    this.reel = reel;
    // Part of the table is in the same batch as the cameras.
    this.set?.sync(!reel);
    if (reel) return;
    this.scene.add(this.cameras.group, this.fx.group);
    this.showSet();
  }

  /** Move the shoot somewhere else. Stays where it is until that place has been downloaded. */
  goTo(place: SetId, assets: { place(id: string): Promise<Model>; around(id: string): Promise<ImageBitmap> }) {
    this.place = place;
    if (this.places.has(place)) return this.showSet();
    void Promise.all([assets.place(`set_${place}`), assets.around(place)]).then(([model, around]) => {
      if (!this.places.has(place)) {
        const t = new THREE.Texture(around);
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.needsUpdate = true;
        this.around.set(place, t);
        // The bench is the same everywhere, and already here.
        this.places.set(place, [
          this.scenery(place, model, (n) => SHADOWLESS.includes(n), false), this.scenery(place, model, (n) => !SHADOWLESS.includes(n) && n !== 'Bench', true),
        ]);
        this.upload();
      }
      this.showSet();
    }).catch((e) => console.warn(e));
  }

  private showSet() {
    const at = this.places.has(this.place) ? this.place : 'studio';
    for (const [id, batches] of this.places) for (const b of batches) b.group.visible = id === at;
    this.set?.show('Props', at === 'studio' && !this.reel);
    this.set?.show('Bench', this.shot === 'shop' && !this.reel);
    if (this.backdrop) this.backdrop.group.visible = this.shot === 'title';
    this.reflect(at);
    const low = this.shot !== 'shop' && this.shot !== 'battle';
    const still = this.calm || this.eased > 0;
    this.life.show(still ? null : (at as SetId), low);
    this.air.show(still || this.shot === 'stand' ? null : weatherFor(at as SetId, this.lightNow));
  }

  setMood(id: keyof typeof MOODS) {
    if (this.mood.goal === MOODS[id]) return;
    this.mood.goal = MOODS[id];
    this.mood.settled = false;
    this.lightNow = id;
    this.showSet();
  }

  /** Turn the lights down, from 0 for not at all to 1 for nearly out. */
  dim(share: number) {
    this.mood.dimGoal = share;
    this.mood.settled = false;
  }

  /** Bring every light a step closer to where it should be. */
  private light(k: number) {
    const m = this.mood;
    if (m.settled) return;
    const { goal } = m;
    m.dim += (m.dimGoal - m.dim) * Math.min(1, k * 2.5);
    const on = 1 - m.dim * 0.8;
    const near = (light: THREE.Light, color: string, power: number) => {
      light.color.lerp(this.tone.set(color), k);
      light.userData.power = (light.userData.power ?? power) + (power - (light.userData.power ?? power)) * k;
      light.intensity = light.userData.power * on;
      return Math.abs(light.userData.power - power);
    };
    const left = near(this.key, goal.key, goal.keyPower) + near(this.fill, goal.fill, goal.fillPower) + near(this.sky, goal.sky, goal.skyPower);
    this.key.position.lerp(this.aimed.set(...goal.from), k);
    this.key.updateMatrix();
    const s = (this.scene.userData.shine = (this.scene.userData.shine ?? goal.shine) + (goal.shine - (this.scene.userData.shine ?? goal.shine)) * k);
    this.scene.environmentIntensity = s * on;
    this.room.lerp(this.tone.set(goal.back), k);
    this.background.copy(this.room).multiplyScalar(on);
    (this.scene.fog as THREE.Fog).color.copy(this.background);
    m.settled = left < 0.002 && this.key.position.distanceTo(this.aimed) < 0.01 && Math.abs(m.dim - m.dimGoal) < 0.002;
  }

  /** Set out the marks that help whoever stands on them, on both halves. */
  setFeatures(features: readonly Feature[]) {
    raised.clear();
    for (const b of this.boxes) b.dispose();
    this.boxes = [];
    const both = features.flatMap(({ cell, kind }) => [{ cell, kind }, { cell: rotateCell(cell), kind }]);
    for (const [mesh, kind] of [[this.lit, 'light'], [this.shaded, 'shade']] as const) {
      const cells = both.filter((f) => f.kind === kind).map((f) => boardPos(f.cell));
      mesh.visible = cells.length > 0;
      if (!cells.length) continue;
      mesh.geometry.dispose();
      const flat = this.marker.geometry.clone();
      const parts = cells.map((p) => flat.clone().translate(p.x, 0.01, p.z));
      mesh.geometry = mergeGeometries(parts);
      [flat, ...parts].forEach((g) => g.dispose());
    }
    for (const { cell, kind } of both) {
      if (kind !== 'box' || !this.cameras.has('applebox')) continue;
      const f = this.cameras.spawn('applebox');
      f.root.position.copy(boardPos(cell));
      f.sync();
      this.boxes.push(f);
      raised.add(cell);
    }
  }

  /** More of the scenery has arrived. */
  dressed() {
    this.upload();
    this.showSet();
  }

  /** Whether there is room, and wish, for things that only move to be looked at. */
  get lively() {
    return !this.calm && !this.eased;
  }

  /** Draw the picture towards a point. Call without one to go back. */
  focus(at?: THREE.Vector3, amount = 0.5) {
    if (at) this.close.at.copy(at);
    this.close.goal = at ? amount : 0;
  }

  /** Move along with a battle: towards whoever is still standing, and closer as the space they take gets smaller. */
  follow(points: readonly THREE.Vector3[] | null) {
    const { chase } = this;
    chase.on = points !== null && points.length > 0 && this.roams && !this.calm;
    if (!chase.on) return void (chase.goal.set(0, 0, 0), chase.nearGoal = 0);
    // Half of what the ordinary view shows, and how much room to leave round the outermost cameras.
    const [W, D, ROOM] = [6.8, 4.15, 1.45];
    const side = (vs: number[], full: number) => {
      const [a, b] = [Math.min(...vs), Math.max(...vs)];
      return { mid: (a + b) / 2, half: (b - a) / 2 + ROOM, full };
    };
    const x = side(points!.map((p) => p.x), W);
    const z = side(points!.map((p) => p.z), D);
    chase.nearGoal = Math.max(0, Math.min(0.24, 0.8 * (1 - Math.max(x.half / W, z.half / D))));
    // As far towards the middle of them as keeps everyone in the picture, but never all the way: that would be seasick.
    const to = ({ mid, half, full }: typeof x) => {
      const slack = Math.max(0, full * (1 - chase.nearGoal) - half);
      return mid - Math.max(-slack, Math.min(slack, mid * 0.45));
    };
    chase.goal.set(to(x), 0, to(z));
  }

  /** Begin a battle from close by and a little to one side, and draw back from there. */
  swoop() {
    if (!this.roams || this.calm) return;
    Object.assign(this.chase, { near: 0.34, turn: -0.42, t: 0 });
  }

  /** Let go of the ordinary view, to look at the table from anywhere. Call with null to go back. */
  roam(move: { yaw?: number; pitch?: number; zoom?: number; x?: number; y?: number } | null) {
    if (!move) return void (this.free = null);
    const f = (this.free ??= (() => {
      const from = this.camera.position.clone().sub(this.look);
      return { yaw: Math.atan2(from.x, from.z), pitch: Math.asin(from.y / from.length()), far: from.length(), at: this.look.clone().setY(0.5) };
    })());
    f.yaw += move.yaw ?? 0;
    // Never through the table, and never quite straight down.
    f.pitch = Math.max(0.06, Math.min(1.45, f.pitch + (move.pitch ?? 0)));
    f.far = Math.max(3.4, Math.min(27, f.far * (move.zoom ?? 1)));
    const [s, c] = [Math.sin(f.yaw), Math.cos(f.yaw)];
    const [dx, dz] = [move.x ?? 0, move.y ?? 0];
    f.at.x = Math.max(-7.5, Math.min(7.5, f.at.x + c * dx + s * dz));
    f.at.z = Math.max(-5, Math.min(5.5, f.at.z - s * dx + c * dz));
  }

  /** The whole of the last frame, or its middle. Call it straight after render(). */
  still(width: number, height: number, filter = 'none'): HTMLCanvasElement {
    const el = this.renderer.domElement;
    const c = Object.assign(document.createElement('canvas'), { width, height });
    const g = c.getContext('2d')!;
    const k = Math.min(el.width / width, el.height / height);
    g.filter = filter;
    g.drawImage(el, (el.width - width * k) / 2, (el.height - height * k) / 2, width * k, height * k, 0, 0, width, height);
    return c;
  }

  /** A square photo of part of the last frame, taken before the browser clears it. Call it straight after render(). */
  snapshot(around: readonly THREE.Vector3[], size = 360): HTMLCanvasElement {
    const el = this.renderer.domElement;
    const pixels = el.width / innerWidth;
    const points = around.map((p) => this.toScreen(p));
    const [x0, x1] = [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
    const [y0, y1] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
    const side = Math.min(innerHeight, innerWidth, Math.max(innerHeight * 0.38, x1 - x0 + innerHeight * 0.24, y1 - y0 + innerHeight * 0.24));
    const left = Math.max(0, Math.min(innerWidth - side, (x0 + x1) / 2 - side / 2));
    const top = Math.max(0, Math.min(innerHeight - side, (y0 + y1) / 2 - side / 2));
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d')!.drawImage(el, left * pixels, top * pixels, side * pixels, side * pixels, 0, 0, size, size);
    return c;
  }

  setPaper(hex: string, instant = false) {
    this.paperGoal.set(hex);
    if (instant) this.paper.copy(this.paperGoal);
  }

  frame(insets: Insets, shot: Shot, instant = false) {
    this.insets = insets;
    this.shot = shot;
    if (shot !== 'title') this.soft.pull = 0;
    // The blur would hide the back row of the table, and the shutter is closed right now anyway.
    if (FOCUS[shot] === undefined) this.soft.amount = 0;
    this.showSet();
    this.resize();
    if (instant) {
      this.camera.fov = this.fovGoal;
      this.eye.copy(this.eyeGoal);
      this.look.copy(this.lookGoal);
    }
  }

  private resize() {
    const w = innerWidth;
    const h = innerHeight;
    // Resizing throws away the drawing buffer, even to the size it already has.
    if (w !== this.size.w || h !== this.size.h) {
      this.renderer.setSize(w, h, false);
      Object.assign(this.size, { w, h });
    }
    const { left, right, top, bottom } = this.insets;
    const freeW = Math.max(200, w - left - right);
    const freeH = Math.max(160, h - top - bottom);
    this.camera.aspect = w / h;
    // Shift the picture so the table's centre lands in the middle of the free area.
    this.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
    if (this.shot === 'stand') {
      // One camera on a turntable, as large as the room for it allows.
      this.fovGoal = 22;
      const tan = Math.tan(THREE.MathUtils.degToRad(11));
      const far = Math.max(1.55 / (tan * (freeH / h)), 1.9 / (tan * this.camera.aspect * (freeW / w)));
      this.lookGoal.set(0, 1.12, 0);
      this.eyeGoal.set(0, 0.24, 0.97).multiplyScalar(far).add(this.lookGoal);
      return this.haze(far);
    }
    if (this.shot !== 'shop' && this.shot !== 'battle') {
      // A low group portrait, tight enough that the paper fills the frame.
      const over = this.shot !== 'title';
      this.fovGoal = 22;
      this.eyeGoal.set(0, over ? 6.5 : 4.6, over ? 19 : 16.6);
      this.lookGoal.set(0, over ? 1.2 : 0.95, 0);
      const wide = this.camera.aspect / (16 / 9);
      // On a wider screen than that, come closer. On an upright one, step back and up until the group fits across.
      if (wide > 1) this.fovGoal /= wide;
      const step = (this.shot === 'won' ? 4.7 : over ? 3.4 : 3.15) / (Math.tan(THREE.MathUtils.degToRad(11)) * this.camera.aspect * (freeW / w)) / this.eyeGoal.z;
      if (step > 1) this.eyeGoal.multiplyScalar(step).setY(this.eyeGoal.y * (over ? 1 : 1.35));
      return this.haze(this.eyeGoal.length());
    }
    this.fovGoal = 30;
    const showBench = this.shot === 'shop';
    // With height to spare, look down more steeply, which spreads the rows apart.
    const pitch = THREE.MathUtils.degToRad(freeW < freeH ? 60 : showBench ? 45 : 44);
    const zMin = -4.1;
    const zMax = showBench ? 6.6 : 4.2;
    const halfW = showBench ? 6.9 : 6.8;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.fovGoal / 2));
    const spanV = ((zMax - zMin) * Math.sin(pitch) + 1.4 * Math.cos(pitch)) / 2;
    const distV = spanV / (tan * (freeH / h));
    const distH = halfW / (tan * this.camera.aspect * (freeW / w)) + 2.5;
    const d = Math.max(distV + 1.5, distH);
    this.lookGoal.set(0, 0, (zMin + zMax) / 2 + 0.15);
    this.eyeGoal.set(0, Math.sin(pitch) * d, this.lookGoal.z + Math.cos(pitch) * d);
    this.haze(d);
  }

  /** Keep the haze behind the table, however far away the camera has to stand. */
  private haze(distance: number) {
    const fog = this.scene.fog as THREE.Fog;
    fog.near = Math.max(34, distance + 9);
    fog.far = fog.near + 26;
  }

  setGrid(home: boolean, away: boolean) {
    this.gridGoal = home ? 1 : 0;
    this.awayMat.userData.goal = away ? 1 : home ? 0.4 : 0;
  }

  mark(cell: number | null, bench: number | null, ok = true) {
    this.marker.visible = cell !== null || bench !== null;
    if (cell !== null) this.marker.position.copy(boardPos(cell)).add(this.aimed.set(0, 0.02, 0));
    else if (bench !== null) this.marker.position.copy(benchPos(bench)).setY(0.09);
    this.marker.scale.setScalar(cell !== null ? 1 : 0.72);
    this.marker.material.color.set(ok ? '#ffffff' : '#d4322c');
  }

  jolt(amount: number) {
    if (this.shakes) this.shake = Math.min(1, this.shake + amount);
    if (amount > 0.2) this.life.startle(amount);
    this.onJolt(amount);
  }

  // ---------------------------------------------------------- picking

  private aim(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.camera);
    return this.ray.ray;
  }

  groundAt(x: number, y: number, height = 0): THREE.Vector3 | null {
    this.ground.constant = -height;
    return this.aim(x, y).intersectPlane(this.ground, new THREE.Vector3());
  }

  /** Nearest hit among spheres, for clicking on cameras. */
  pick<T>(x: number, y: number, list: Iterable<{ at: THREE.Vector3; r: number; value: T }>): T | null {
    const ray = this.aim(x, y);
    const sphere = new THREE.Sphere();
    const hit = new THREE.Vector3();
    let best: T | null = null;
    let bestD = Infinity;
    for (const o of list) {
      sphere.set(o.at, o.r);
      if (!ray.intersectSphere(sphere, hit)) continue;
      const d = ray.distanceSqToPoint(o.at) + hit.distanceTo(ray.origin) * 0.02;
      if (d < bestD) {
        bestD = d;
        best = o.value;
      }
    }
    return best;
  }

  /** The hex or bench slot under a point on the table. */
  spotAt(p: THREE.Vector3): { cell: number } | { bench: number } | null {
    if (Math.abs(p.z - BENCH_Z) < 0.95) {
      const slot = Math.round(p.x / BENCH_PITCH + (BENCH_SIZE - 1) / 2);
      return slot >= 0 && slot < BENCH_SIZE ? { bench: slot } : null;
    }
    let best = -1;
    let bestD = 0.95;
    for (let c = 0; c < CELLS; c++) {
      const q = cellPos(c);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best >= 0 ? { cell: best } : null;
  }

  toScreen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  // ---------------------------------------------------------- frame

  render(dt: number) {
    if (this.reel) return this.reel.draw(this.renderer);
    const k = 1 - Math.exp(-dt * 5);
    const c = this.close;
    c.k += (c.goal - c.k) * (1 - Math.exp(-dt * 6));
    this.light(1 - Math.exp(-dt * 2.2));
    this.eye.lerp(this.eyeGoal, k);
    this.look.lerp(this.lookGoal, k);
    this.paper.lerp(this.paperGoal, 1 - Math.exp(-dt * 3));
    this.paint.setPaper(this.paper);
    const pale = 1 - THREE.MathUtils.smoothstep(0.2126 * this.paper.r + 0.7152 * this.paper.g + 0.0722 * this.paper.b, 0.21, 0.27);
    const fade = (m: THREE.MeshBasicMaterial, goal: number) => {
      m.color.copy(DARK_LINE.color).lerp(LIGHT_LINE.color, pale);
      m.opacity += (goal * (DARK_LINE.opacity + (LIGHT_LINE.opacity - DARK_LINE.opacity) * pale) - m.opacity) * k;
    };
    fade(this.homeMat, this.gridGoal);
    fade(this.awayMat, this.awayMat.userData.goal ?? 0);
    this.camera.fov += (this.fovGoal - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();
    // Closer: look towards the point, and come in along the same line of sight.
    const { chase } = this;
    const slow = 1 - Math.exp(-dt * 1.5);
    chase.t += dt;
    chase.at.lerp(chase.goal, slow);
    chase.near += (chase.nearGoal - chase.near) * slow;
    chase.turn += ((chase.on ? Math.sin(chase.t * 0.23) * 0.045 : 0) - chase.turn) * slow;
    const look = this.aimed.copy(this.look).add(chase.at).lerp(c.at, c.k);
    this.camera.position.copy(this.eye).sub(this.look).applyAxisAngle(UP, chase.turn).multiplyScalar((1 - c.k * 0.55) * (1 - chase.near)).add(look);
    if (this.free) {
      const { yaw, pitch, far, at } = this.free;
      look.copy(at);
      this.camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(at);
    }
    if (this.shake > 0.001) {
      this.shake *= Math.exp(-dt * 7);
      const s = this.shake * 0.22;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(look);
    this.life.update(dt);
    this.air.update(dt);
    this.contact.lay(this.cameras);

    // Group portraits have a soft background. It comes and goes as the view changes.
    const { soft } = this;
    const z = this.eased ? undefined : FOCUS[this.shot];
    if (z !== undefined) this.softFrom = Math.min(z, this.sharpTo ?? z);
    soft.amount += ((z === undefined ? 0 : 1) - soft.amount) * k;
    soft.pull = Math.max(0, soft.pull - dt / 1.1);
    const blur = soft.amount > 0.01;
    if (blur) this.behind();
    this.renderer.render(this.scene, this.camera);
    if (blur || soft.pull > 0.01) soft.draw(this.renderer, this.camera, this.softFrom);
    else soft.rest();
    this.xray.draw(this.renderer, this.camera, blocked(this.seen, this.camera));
  }

  /** The place without anybody in it, for the blur behind them. */
  private behind() {
    const away = [this.cameras.group, this.contact.mesh, this.fx.group, this.fx.marks, this.marker];
    const were = away.map((o) => o.visible);
    for (const o of away) o.visible = false;
    this.soft.behind(this.renderer, this.scene, this.camera);
    away.forEach((o, i) => (o.visible = were[i]));
  }

  /** Start out of focus, and find it. */
  pullFocus() {
    if (!this.calm && !this.eased) this.soft.pull = 1;
  }

  /** Keep these in sight, whoever stands in front of them. */
  keepInSight(list: readonly Seen[]) {
    this.seen = list;
  }
}
