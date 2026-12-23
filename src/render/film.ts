import * as THREE from 'three';
import type { Vista } from './assets';
import { ModelBatch } from './batch';
import type { Figure } from './batch';
import { Contact } from './contact';
import { Darkroom, plain } from './darkroom';
import type { View } from './darkroom';
import type { Model } from './modelCodec';
import { caughtUp, pause } from './pace';
import { Beam, SHINING, Stream, haloTexture } from './rays';
import { Dust, Scenery } from './scenery';
import type { Reel, Stage } from './stage';
import { Solid } from './solid';
import { Spray } from './spray';
import { Strap } from './strap';
import { Tracks, terrain } from './tracks';

/** The light of a scene. The main one comes from behind whoever stands there, so that everybody is a shape first. */
interface Light {
  /** Whose sky it is, from day at 0 to the night of the eclipse at 1, and how bright that is. */
  night: number;
  sky: number;
  /** Lamps and white walls to reflect instead, as for a picture in a catalogue. */
  room?: boolean;
  key: string;
  keyPower: number;
  from: [number, number, number];
  fill: string;
  fillPower: number;
  /** Light from all sides, as the sky sends it. */
  air: number;
  haze: string;
  /** How thick the haze is. */
  dense: number;
  exposure: number;
}
const ECLIPSE: Light = { night: 1, sky: 1, key: '#ffb084', keyPower: 1.9, from: [3, 7, -13], fill: '#8ea4e6', fillPower: 0.2, air: 1.5, haze: '#3c2521', dense: 0.012, exposure: 2.7 };
export const LIGHTS = {
  dawn: { night: 0, sky: 1, key: '#ffcf9a', keyPower: 9.5, from: [1.6, 4.6, -14], fill: '#a8c4ff', fillPower: 0.5, air: 1, haze: '#9a8674', dense: 0.007, exposure: 0.5 },
  eclipse: ECLIPSE,
  /** Hardly any. */
  dead: { ...ECLIPSE, keyPower: 1.2, fillPower: 0.1, air: 1.1 },
  /** For the great one: hardly more than its outline. */
  dread: { ...ECLIPSE, keyPower: 2.4, from: [2, 8, -14], fill: '#a0a4d8', fillPower: 0.12, air: 1.15 },
  /** What comes afterwards: shapes in the haze. */
  haze: { ...ECLIPSE, sky: 0.7, key: '#ff7a52', keyPower: 1.1, fillPower: 0.05, air: 0.7, haze: '#3a1614', dense: 0.021 },
  /** For the last stand: the light of those they face runs along all their edges. */
  line: { ...ECLIPSE, sky: 0.7, key: '#ff6a48', keyPower: 2.6, from: [1, 6, -14], fill: '#8a90e0', fillPower: 0.22, air: 1.1, haze: '#3a1614', dense: 0.021 },
  /** For what is seen from very close by, with nothing behind it. */
  bench: { ...ECLIPSE, sky: 0, room: true, key: '#ffd2a6', keyPower: 2.6, from: [-7, 9, -5], fill: '#8ea4ff', fillPower: 0.5, air: 0.32, haze: '#000000', dense: 0, exposure: 1.1 },
  /** For the inside of a camera: lamplight that rakes across it. */
  works: { ...ECLIPSE, sky: 0, room: true, key: '#ffd9b0', keyPower: 6.5, from: [-2.2, 2.4, 10], fill: '#8fb0ff', fillPower: 1.6, air: 0.55, haze: '#000000', dense: 0, exposure: 1.1 },
} satisfies Record<string, Light>;

/** How many of each kind of light can be on show at the same time. */
const BEAMS = 8;
const STREAMS = 8;
const GLINTS = 28;
const POOLS = 4;
/** How far away the sun is put, in metres. */
const FAR = 150;

/**
 * The place where the opening is shot: a scene of its own with its own camera and light, which borrows the cameras from
 * the table for as long as it lasts, and gives them back exactly as they were.
 */
export class Film implements Reel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private readonly dark = new Darkroom();
  readonly straps: Strap[];
  private readonly solids = new Map<string, Solid>();
  readonly props: ModelBatch;
  readonly dust: Dust;
  /** Where somebody has walked. */
  readonly tracks: Tracks;
  /** What flies off when light hits hard, and what feet kick up. */
  readonly sparks: Spray;
  readonly splinters: Spray;
  readonly clods: Spray;
  private readonly scenery: Scenery;
  private readonly worn: { paint: THREE.Material; leather: THREE.Material };
  private readonly contact = new Contact();
  private readonly key = new THREE.DirectionalLight();
  private readonly fill = new THREE.DirectionalLight();
  private readonly haze = new THREE.FogExp2(0, 0.01);
  /** The light that comes from the sky by day and by night, for the haze and the dust. */
  private readonly air = new THREE.Color();
  /** What the sky sends from all sides, by day and by night. */
  private mirrors: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private gone = false;
  private readonly figures: Record<string, Figure> = {};
  private readonly glints: THREE.Sprite[] = [];
  private readonly halo = haloTexture();
  private readonly beams = Array.from({ length: BEAMS }, () => new Beam());
  private readonly streams = Array.from({ length: STREAMS }, () => new Stream());
  private readonly pools: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly rocks: Figure[] = [];
  /** What another lens sees, as something to look at. */
  readonly finder = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48), new THREE.MeshBasicMaterial({ map: this.halo, toneMapped: false, fog: false }));
  /** The picture side of a print, as built in Blender. */
  readonly paper = this.dark.paper(1024, 1024);
  readonly print = new THREE.Mesh(new THREE.PlaneGeometry(0.87, 0.87).translate(0, 0.1, 0.014), new THREE.MeshStandardMaterial({ map: this.paper.texture, roughness: 0.34 }));
  private readonly towards = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private lit: Light = ECLIPSE;
  private shake = 0;
  /** How much the camera sways in somebody's hands. */
  drift = 1;
  /** How long ago that began, in seconds. */
  private jolted = 0;
  private rising = 0;
  private ember: THREE.Vector3 | null = null;
  private t = 0;
  private roll = 0;
  private fov = 30;
  /** How much of the height the picture takes up between the bars, and how wide that is for its height. */
  private share = 1;
  /** How much closer the lens within the picture looks. */
  zoom = 1;
  private shape = 16 / 9;
  /** Several pictures side by side, instead of one. */
  views: View[] | null = null;
  /** Called just before drawing, for whoever needs the renderer. */
  before: ((r: THREE.WebGLRenderer) => void) | null = null;

  constructor(private readonly stage: Stage, models: ReadonlyMap<string, Model>, vista: Vista) {
    const near = [...models.keys()].filter((id) => id !== 'open_ground' && id !== 'open_track');
    const sum = (leather: boolean) => near.flatMap((id) => models.get(id)!.parts.filter((p) => p.leather === leather)).reduce((s, p) => ({ verts: s.verts + p.verts, indices: s.indices + p.indices }), { verts: 0, indices: 0 });
    const land = models.get('open_ground')!.parts[0];
    this.scenery = new Scenery(vista, land);
    this.tracks = new Tracks(models.get('open_track')!.parts[0], this.scenery.ground.material, terrain(land));
    this.worn = stage.paint.worn(this.scenery.wear);
    this.dust = new Dust(this.scenery.puff);
    // Tinted along with the cameras only so that they share their shader.
    this.props = new ModelBatch(stage.paint, { paint: sum(false), leather: sum(true) }, true, 640, stage.paint.paint, true);
    for (const id of near) this.props.define(id, models.get(id)!);
    for (const id of near) if (!/^open_(strap|slab|shard|stone|clod|spark|splinter)$/.test(id)) this.figures[id.slice(5)] = this.props.spawn(id);
    this.figures.ash2 = this.props.spawn('open_ash');
    this.straps = [0.4, 2.9].map((phase) => new Strap(this.props, phase));
    this.sparks = new Spray(this.props, 'open_spark', 120, 0.034);
    this.splinters = new Spray(this.props, 'open_splinter', 24);
    this.clods = new Spray(this.props, 'open_clod', 60);
    this.scatter();

    const { key, fill } = this;
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 46 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 3;
    fill.position.set(-6, 7, 10);
    this.scene.fog = this.haze;
    this.scene.background = new THREE.Color('#000');
    this.scene.add(key, key.target, fill, this.scenery.group, this.tracks.mesh, this.props.group, this.contact.mesh, this.dust.mesh);

    for (let i = 0; i < GLINTS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ ...SHINING, map: this.halo, fog: false }));
      s.visible = false;
      this.glints.push(s);
      this.scene.add(s);
    }
    for (const l of [...this.beams, ...this.streams]) this.scene.add(l.mesh);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < POOLS; i++) {
      const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ ...SHINING, map: this.halo, fog: false }));
      m.visible = false;
      this.pools.push(m);
      this.scene.add(m);
    }
    for (const o of this.lights) o.renderOrder = 3;
    this.print.receiveShadow = true;
    this.scene.add(this.finder, this.print);
    this.light('eclipse');
  }

  /** Stones, lying where they have always lain. Never in the way of anybody. */
  private scatter() {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 120; i++) {
      const [x, z] = [(random() - 0.5) * 44, 16 - random() * 44];
      const size = 0.05 + 0.5 * random() ** 4;
      if (size > 0.13 && Math.abs(x) < 5.5 && z > -5 && z < 12) continue;
      const f = this.props.spawn(['open_stone', 'open_slab', 'open_shard'][i % 3]);
      f.root.position.set(x, 0.02, z);
      f.root.scale.setScalar(size * 2);
      f.root.rotation.set(random() * 0.5, random() * 6.3, random() * 0.5);
      this.rocks.push(f);
    }
  }

  get look() {
    return this.dark.look;
  }

  /** Take over the picture. */
  enter() {
    this.scene.add(this.stage.cameras.group);
    this.stage.cameras.dress(this.worn.paint, this.worn.leather);
    this.props.dress(this.worn.paint, this.worn.leather);
    this.stage.lend(this);
  }

  /** Give everything back. */
  leave() {
    this.stage.cameras.dress(null);
    this.props.dress(null);
    this.stage.lend(null);
  }

  /**
   * Send everything to the graphics card and compile it, in the background or in small steps. Meanwhile the solid shapes of
   * `cast` are worked out. Whether it is ready to be shown: not if it was taken down before it was finished.
   */
  async prepare(cast: readonly string[]): Promise<boolean> {
    const r = this.stage.renderer;
    // Pictures come before shaders, which keep the graphics card so busy that it takes nothing else in.
    await caughtUp(r.getContext() as WebGL2RenderingContext);
    if (this.gone) return false;
    await this.scenery.upload(r);
    if (this.gone) return false;
    // Until it has reflections of its own, those of the stage are just as good to compile against.
    this.light('eclipse');
    for (const o of this.lights) o.visible = true;
    const compiled = this.dark.prepare(r, this.scene, this.camera);
    for (const o of this.lights) o.visible = false;
    const mirrors = this.scenery.mirrors(r);
    for (const id of cast) {
      await pause();
      if (this.gone) break;
      this.solid(id);
    }
    this.mirrors = await mirrors;
    await compiled;
    return !this.gone;
  }

  private get sprays() {
    return [this.sparks, this.splinters, this.clods];
  }

  private get lights(): THREE.Object3D[] {
    return [...this.glints, ...this.pools, ...[...this.beams, ...this.streams].map((l) => l.mesh)];
  }

  // ---------------------------------------------------------- setting a shot

  /** The shape of one of the cameras, for what mustn't go through it. */
  solid(id: string): Solid {
    let s = this.solids.get(id);
    if (!s) this.solids.set(id, (s = new Solid(this.stage.cameras.shells(id))));
    return s;
  }

  /** Nothing at all, for the next shot to fill. */
  clear() {
    for (const f of [...Object.values(this.figures), ...this.rocks]) f.sync(false);
    for (const s of this.straps) s.hide();
    for (const o of this.lights) o.visible = false;
    this.scenery.clear();
    for (const s of this.sprays) s.clear();
    this.tracks.clear();
    this.scenery.ground.visible = this.tracks.mesh.visible = this.finder.visible = this.print.visible = false;
    this.dust.clear();
    this.dark.look = plain();
    this.dark.cut();
    this.views = null;
    this.before = null;
    this.shake = 0;
    this.drift = 1;
    this.rising = 0;
    this.ember = null;
  }

  /** The field, in this light and under the sky that goes with it. */
  field(light: keyof typeof LIGHTS) {
    this.put('field', 0, 0, 0);
    for (const f of this.rocks) f.sync();
    this.scenery.ground.visible = this.tracks.mesh.visible = true;
    this.light(light);
  }

  light(id: keyof typeof LIGHTS) {
    const l: Light = (this.lit = LIGHTS[id]);
    this.key.color.set(l.key);
    this.key.userData.from = l.from;
    this.fill.color.set(l.fill);
    this.haze.density = l.dense;
    this.look.exposure = l.exposure;
    this.scene.environment = (l.room ? null : this.mirrors?.[l.night ? 1 : 0].texture) ?? this.stage.scene.environment;
    this.dim(0);
    this.centre(0, 0, 0);
  }

  /** So much of the light is gone, from 0 to 1. */
  dim(gone: number) {
    const l = this.lit;
    const left = 1 - gone;
    this.key.intensity = l.keyPower * left ** 1.3;
    this.fill.intensity = l.fillPower * (1 - gone * 0.8);
    this.scene.environmentIntensity = l.air * (1 - gone * 0.82);
    this.scenery.sky(l.night, l.sky * (1 - gone * 0.88), l.sky);
    this.haze.color.set(l.haze).multiplyScalar(1 - gone * 0.85);
    this.air.set(l.night ? '#5a4a58' : '#a9bbd6').multiplyScalar(l.night ? 0.35 : 1);
    this.dust.light(this.key.color, this.key.intensity, this.key.position.clone().sub(this.key.target.position), this.air, this.scene.environmentIntensity);
  }

  /** The point around which there are shadows. */
  centre(x: number, y: number, z: number) {
    this.key.target.position.set(x, y, z);
    this.key.position.fromArray(this.key.userData.from).add(this.key.target.position);
  }

  /** What everybody is supposed to look at is in focus. `wide` is how much of a blur the rest becomes. */
  focus(at: THREE.Vector3 | number, wide = 0.006) {
    const { camera, look } = this;
    look.focus = [typeof at === 'number' ? at : Math.max(0.3, -at.clone().applyMatrix4(camera.matrixWorldInverse).z), wide];
  }

  figure(id: string) {
    return this.figures[id];
  }

  put(id: string, x: number, y: number, z: number, scale = 1) {
    const f = this.figures[id];
    f.root.position.set(x, y, z);
    f.root.scale.setScalar(scale);
    f.sync();
    return f;
  }

  /** The sun, so far to the side and so high up in degrees, and as wide as `r` degrees. The moon stands before it at `moon`, in widths of the sun. */
  sun(side: number, up: number, r: number, power: number, moon: readonly [number, number], burst = 0, ring = 0) {
    const [a, b] = [side, up].map(THREE.MathUtils.degToRad);
    const at = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).multiplyScalar(FAR);
    this.scenery.sun(at, Math.tan(THREE.MathUtils.degToRad(r)) * FAR, power, moon, burst, ring, this.t);
    return at;
  }

  /** The black sun with its crown. */
  eclipse(side: number, up: number, r: number, burst = 1) {
    return this.sun(side, up, r, 0, [0, 0], burst);
  }

  /** Embers rising in front of the camera, but never so close that one of them fills the picture. */
  embers(speed = 0.5) {
    this.rising = speed;
  }

  /** One block of them above the other, without end. They stay where they were when the shot began. */
  private ashes() {
    if (!this.rising) return;
    this.ember ??= this.camera.getWorldDirection(new THREE.Vector3()).setY(0).setLength(8.8).add(this.camera.position);
    const up = (this.t * this.rising) % 7;
    const x = this.ember.x + Math.sin(this.t * 0.4) * 0.5;
    this.put('ash', x, up, this.ember.z);
    this.put('ash2', x, up - 7, this.ember.z);
  }

  /** A point of light. With `over`, nothing stands in front of it. A strength above 1 dazzles. */
  glint(i: number, at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, strength = 1, over = false) {
    const s = this.glints[i];
    s.material.depthTest = !over;
    s.visible = strength > 0.004 && size > 0;
    s.position.copy(at);
    s.scale.setScalar(size * 1.2);
    s.userData.sunk = !over;
    s.material.color.set(color).multiplyScalar(Math.max(1, strength));
    s.material.opacity = Math.min(1, strength);
  }

  /** What a very bright point draws across the picture inside a lens for wide films: a thin line from side to side. Shares its numbers with `glint`. */
  streak(i: number, at: THREE.Vector3, wide: number, color: THREE.ColorRepresentation, strength = 1) {
    this.glint(i, at, wide, color, strength, true);
    this.glints[i].scale.y *= 0.022;
  }

  /** A beam of light from one point to another. See `Beam` for the last two. */
  beam(i: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, color: THREE.ColorRepresentation, strength = 1, core = 1, fade = 0) {
    this.beams[i].shine(from, to, wide, color, strength, this.t, core, fade);
  }

  /** Light that is drawn out of one place and into another, `lift` higher on the way. It has got from `tail` to `head`. */
  stream(i: number, from: THREE.Vector3, to: THREE.Vector3, lift: number, tail: number, head: number, wide: number, color: THREE.ColorRepresentation, strength = 1) {
    this.streams[i].flow(from, from.clone().lerp(to, 0.45).setY(Math.max(from.y, to.y) * 0.6 + Math.min(from.y, to.y) * 0.4 + lift), to, tail, head, wide, color, strength, this.t);
  }

  /** Light that falls on the ground. */
  pool(i: number, x: number, z: number, wide: number, deep: number, color: THREE.ColorRepresentation, strength = 1) {
    const m = this.pools[i];
    m.visible = strength > 0.004;
    m.position.set(x, 0.05, z);
    m.scale.set(wide, 1, deep);
    m.material.color.set(color);
    m.material.opacity = strength;
  }

  // ---------------------------------------------------------- the camera

  /** How much of the window is left between the bars. */
  crop(share: number) {
    this.share = share;
  }

  /** `fov` is the height of the picture between the bars, in degrees, on anything at least as wide as it is high. */
  aim(eye: readonly [number, number, number], look: readonly [number, number, number], fov: number, roll = 0) {
    this.camera.position.fromArray(eye);
    this.towards.fromArray(look);
    this.fov = fov;
    this.roll = roll;
    // So that `spot` and `focus` are right from here on.
    this.settle();
  }

  jolt(amount: number) {
    if (!this.stage.shakes || this.stage.calm) return;
    this.shake = Math.min(1.2, this.shake + amount);
    this.jolted = 0;
  }

  /** Where a point is in the picture, from 0 to 1 and from the bottom left. */
  spot(p: THREE.Vector3): [number, number] {
    const v = p.clone().project(this.camera);
    return [(v.x + 1) / 2, (v.y + 1) / 2];
  }

  /** Put the camera where it belongs. Safe to call more than once a frame. */
  settle() {
    const { camera } = this;
    this.stage.renderer.getSize(this.size);
    camera.aspect = this.size.x / this.size.y;
    this.shape = camera.aspect / this.share;
    // On an upright screen, look at more of the height so that the same people fit across.
    const narrow = Math.max(1, 1.35 / this.shape);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(this.fov / 2)) * narrow) / this.share));
    camera.updateProjectionMatrix();
    camera.lookAt(this.towards);
    camera.rotateZ(this.roll);
    // Held by somebody who breathes.
    if (!this.stage.calm) {
      camera.rotateX((Math.sin(this.t * 1.3) + Math.sin(this.t * 2.9 + 2) * 0.4) * 0.0022 * this.drift);
      camera.rotateY((Math.sin(this.t * 1.05 + 1) + Math.sin(this.t * 2.3) * 0.4) * 0.0026 * this.drift);
    }
    camera.updateMatrixWorld();
  }

  update(dt: number) {
    this.t += dt;
    this.dust.update(dt);
    for (const s of this.sprays) s.update(dt);
    // Grain is another one in every picture, two dozen times a second.
    this.dark.seed = Math.floor(this.t * 24) % 64;
    // One hard kick that is soon over. A long, quick shake would make the bright edges in the picture flicker.
    this.shake = this.shake < 0.002 ? 0 : this.shake * Math.exp(-dt * 10);
    this.jolted += dt;
  }

  /** A glow is flat, so the rim of the lens it comes from would cut into it. Bring it closer by as much as a lens sticks out, and keep it as large as it looks. */
  private raise() {
    if (this.views) return;
    for (const s of this.glints) {
      if (!s.visible || !s.userData.sunk) continue;
      s.userData.sunk = false;
      const far = s.position.distanceTo(this.camera.position);
      const k = Math.min(0.32 / far, 0.25);
      s.position.lerp(this.camera.position, k);
      s.scale.multiplyScalar(1 - k);
    }
  }

  draw(r: THREE.WebGLRenderer) {
    this.settle();
    this.raise();
    this.ashes();
    if (this.shake) {
      const s = this.shake * 0.05;
      this.camera.rotateX(Math.cos(this.jolted * 34) * s * 0.7);
      this.camera.rotateY(Math.sin(this.jolted * 27 + 0.6) * s);
      this.camera.rotateZ(Math.sin(this.jolted * 31 + 2) * s * 0.5);
      this.camera.updateMatrixWorld();
    }
    this.contact.lay(this.stage.cameras);
    this.dust.lay(this.camera.position);
    this.before?.(r);
    this.dark.draw(r, this.scene, this.camera, this.views);
  }

  /** Something to take a picture on. */
  plate(size: number) {
    return this.dark.plate(size, size);
  }

  /** A picture of the scene through another lens. */
  shoot(r: THREE.WebGLRenderer, lens: THREE.PerspectiveCamera, into: THREE.WebGLRenderTarget) {
    lens.aspect = into.width / into.height;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    this.contact.lay(this.stage.cameras);
    this.dark.take(r, this.scene, lens, into);
  }

  /** Make a print of that. */
  develop(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget) {
    this.dark.develop(r, from, this.paper, LIGHTS.eclipse.exposure * 1.15);
  }

  /** Work out fewer of the screen's dots from now on, for a computer that can't keep up. */
  ease(scale: number) {
    this.dark.scale = scale;
  }
  get scale() {
    return this.dark.scale;
  }

  dispose() {
    this.gone = true;
    for (const s of this.straps) s.dispose();
    this.props.dispose();
    this.dark.dispose();
    this.dust.dispose();
    this.tracks.dispose();
    this.scenery.dispose();
    this.paper.dispose();
    for (const m of [this.finder, this.print]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.worn.paint.dispose();
    this.worn.leather.dispose();
    for (const m of this.mirrors ?? []) m.dispose();
    const { mesh } = this.contact;
    const dark = mesh.material as THREE.MeshBasicMaterial;
    dark.map?.dispose();
    dark.dispose();
    mesh.geometry.dispose();
    mesh.dispose();
    for (const o of [...this.glints, ...this.pools]) o.material.dispose();
    this.pools[0].geometry.dispose();
    this.halo.dispose();
    for (const l of [...this.beams, ...this.streams]) l.dispose();
    this.key.shadow.map?.dispose();
  }
}
