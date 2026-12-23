import * as THREE from 'three';
import { listenTo } from '../ambience';
import { BEATS, DRAINED, ELDER, HERO, HEROES, LENGTH, LUGS, PANELS, SHOTS, VILLAINS, startOf } from '../data/opening';
import type { ShotId } from '../data/opening';
import { music } from '../music';
import type { Overture } from '../overture';
import { OPENING, lensOf } from '../render/assets';
import type { Vista } from '../render/assets';
import type { ModelBatch } from '../render/batch';
import type { View } from '../render/darkroom';
import type { Film } from '../render/film';
import type { Model } from '../render/modelCodec';
import { pause } from '../render/pace';
import { Obstacle } from '../render/strap';
import { UnitView } from '../render/unitView';
import { FilmLayer } from '../ui/opening';
import type { App } from './app';

type P3 = [number, number, number];
/** What a shot does from one picture to the next, `t` seconds after it began. */
type Step = (t: number, dt: number) => void;

const { PI, sin, cos, abs, min, max } = Math;
const clamp = (k: number) => min(1, max(0, k));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (k: number) => k * k * (3 - 2 * k);
const out = (k: number) => 1 - (1 - k) ** 3;
const between = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const vec = (p: P3) => new THREE.Vector3(...p);

/** Where the great one stands, and how many times its size on the table it is. That makes it eleven high, with its eye at four. */
const GIANT: P3 = [0, 0, -9];
const GIANT_SIZE = 3.4;
/** Away from whoever is watching, towards the light. */
const AWAY = PI;
const RED = '#ff3a2a';
const PALE = '#ffe6c4';
/** The light they run on. */
const CYAN = '#6fdcff';
/** High above the field, for what is seen from very close by while the field is in use. */
const ALOFT = 40;

/** One of the cast. The film decides where it is; the rest it does itself. */
class Actor {
  readonly view: UnitView;
  readonly at = new THREE.Vector3();
  readonly tip = new THREE.Euler();
  /** How fast its time goes. */
  pace = 1;
  /** Hears of every step it takes: where, and which way that foot points. */
  tread: ((x: number, z: number, yaw: number) => void) | null = null;
  private clock = 0;
  private swing = 0;

  constructor(id: string, batch: ModelBatch, at: P3, yaw = 0, size = 1) {
    this.view = new UnitView(id, batch, 1);
    this.view.idle(false);
    this.view.face(yaw, true);
    this.view.root.scale.setScalar(size);
    this.at.fromArray(at);
  }

  /** Move its legs. Where that takes it is up to the shot. */
  run(on = true) {
    if (on) this.view.walkTo(this.at.clone().setX(this.at.x + 0.001), 1e5);
    else this.view.put(this.at);
  }

  /** On its side, `k` from 0 for on its feet to 1. */
  lie(k: number, side = 1) {
    this.tip.z = (side * k * PI) / 2;
    this.at.y = 0.5 * sin((k * PI) / 2);
  }

  step(dt: number) {
    const { view } = this;
    this.clock += dt * this.pace;
    view.update(min(dt * this.pace, 0.1), this.clock);
    view.root.position.copy(this.at);
    view.root.rotation.copy(this.tip);
    view.figure.sync(true, view.root);
    const { LegL, LegR } = view.figure.nodes;
    const was = this.swing;
    this.swing = LegL.rotation.x;
    if (was * this.swing >= 0 || this.at.y > 0.05) return;
    // As the legs pass each other, the one on its way back is the one it stands on.
    const m = (this.swing > 0 ? LegL : LegR).matrixWorld.elements;
    this.tread?.(m[12], m[14], Math.atan2(-m[2], m[0]));
  }

  /** Where its lens is, now that the shot has moved it. */
  get lens() {
    const { root } = this.view;
    root.position.copy(this.at);
    root.rotation.copy(this.tip);
    root.updateMatrixWorld();
    // From the body, which bobs up and down as it runs.
    const [x, y, z] = lensOf(this.view.id);
    return this.view.figure.nodes.Body.localToWorld(new THREE.Vector3(x, y, z));
  }
}

/** The film before the title: who does what in each shot. The times are in data/opening.ts, and the sound in overture.ts. */
export class Opening {
  /** Whether it has the screen. */
  on = false;
  /** How far it has got, in seconds, or null while it waits for somebody to press start. */
  t: number | null = null;
  film: Film | null = null;
  private layer: FilmLayer | null = null;
  private sound: Overture | null = null;
  private models: Map<string, Model> | null = null;
  private vista: Vista | null = null;
  /** What draws it and what plays its music. Hardly any visit needs those, so they are fetched along with the models. */
  private crew: [typeof import('../render/film'), typeof import('../overture')] | null = null;
  private cast: Actor[] = [];
  private shot = -1;
  private step: Step = () => {};
  /** What follows the cast, once everybody is where they are in this picture. */
  private trail: ((dt: number) => void) | null = null;
  /** The last frame: what the hero saw. */
  private photo: THREE.WebGLRenderTarget | null = null;
  private taken = false;
  private readonly lens = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private loose: { dispose(): void }[] = [];
  private done: () => void = () => {};
  /** Settles when everything has been compiled. */
  private lit: Promise<void> = Promise.resolve();
  /** Until then there is nothing to be seen. */
  private blank = false;
  private started = false;
  /** How long the graphics card takes for one picture, how long it really is from one to the next, and when the last one was, all in milliseconds. */
  private cost = 0;
  private gap = 16;
  private last = 0;

  constructor(private readonly app: App) {}

  /** Whether it should be shown before anything else: always, unless it was turned off, but not to somebody on their way back to a run or a table. */
  get due() {
    const { settings, live } = this.app;
    return settings.film && !live.expected && !this.app.returning;
  }

  /** Get what it takes that nothing else does. */
  async load() {
    const { assets } = this.app;
    const [models, vista, ...crew] = await Promise.all([Promise.all(OPENING.map(async (id) => [id, await assets.place(id)] as const)), assets.vista(), import('../render/film'), import('../overture'), assets.early(VILLAINS)]);
    this.crew = [crew[0], crew[1]];
    this.models = new Map(models);
    this.vista = vista;
  }

  /** Show it. With `ask`, it waits for a click first. Settles when it is over, or skipped. */
  async play(ask: boolean) {
    const { app } = this;
    this.on = true;
    music.hush(true);
    listenTo(null);
    const over = new Promise<void>((r) => (this.done = r));
    this.layer = new FilmLayer({ start: () => void this.start(), skip: () => this.finish() });
    this.layer.frame();
    this.layer.gate(true);
    this.layer.root.classList.toggle('quiet', !ask);
    // Nothing has been drawn yet the first time.
    app.reframe();
    const film = (this.film = new this.crew![0].Film(app.stage, this.models!, this.vista!));
    film.enter();
    film.clear();
    film.look.black = 1;
    film.crop(this.layer.frame());
    // Drawn before its shaders are there, it would make the whole page wait for them.
    app.stage.renderer.clear();
    this.blank = true;
    this.lit = film.prepare(HEROES).then(async (ready) => {
      if (ready) await this.rehearse(film);
      if (this.film === film) this.blank = false;
    });
    this.started = false;
    if (!ask) void this.start();
    return over;
  }

  /**
   * Go through every shot once in the dark, before anybody is watching. Whatever a graphics card only gets ready when it is
   * first drawn is ready then. It also shows how fast this one is, and so how fine a picture it can keep up with.
   */
  private async rehearse(film: Film) {
    const { stage } = this.app;
    const gl = stage.renderer.getContext();
    const dot = new Uint8Array(4);
    const draw = () => {
      film.look.black = 1;
      const from = performance.now();
      stage.render(0);
      // Waits until the picture is really there.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      return performance.now() - from;
    };
    const took: number[] = [];
    for (const [i, [at, id]] of SHOTS.entries()) {
      await pause();
      if (this.film !== film) return;
      this.shot = i;
      this.begin(id);
      const long = (SHOTS[i + 1]?.[0] ?? LENGTH) - at;
      for (const k of [0.3, 0.75]) {
        this.move(long * k, 1 / 30);
        draw();
      }
      took.push(draw());
    }
    this.cost = took.sort((a, b) => a - b)[Math.floor(took.length * 0.7)];
    if (this.cost > 11) film.ease(max(0.55, Math.sqrt(10 / this.cost)));
    this.strike();
    film.clear();
    film.look.black = 1;
    this.shot = -1;
    this.taken = false;
  }

  /** Lights down. */
  async start() {
    if (!this.on || this.started) return;
    this.started = true;
    this.layer!.gate(false);
    await this.lit;
    // Let the screen go dark first.
    await pause();
    if (!this.on) return;
    this.sound = new this.crew![1].Overture();
    this.sound.tune();
    this.t = 0;
  }

  /** What a key does while it is on. */
  key(k: string) {
    if (k === 'escape') return this.finish();
    if (this.started) return;
    if (k === 'arrowleft' || k === 'arrowright') this.layer?.turn(k === 'arrowright');
    else if (k === ' ' || k === 'enter') this.layer?.skips ? this.finish() : void this.start();
  }

  finish() {
    if (!this.on) return;
    this.on = false;
    this.t = null;
    this.sound?.stop();
    this.sound = null;
    this.strike();
    this.film?.leave();
    this.film?.dispose();
    this.film = null;
    this.photo?.depthTexture?.dispose();
    this.photo?.dispose();
    this.photo = null;
    this.taken = false;
    this.shot = -1;
    this.layer?.close();
    this.layer = null;
    music.hush(false);
    this.done();
  }

  /** Go straight to a moment. Everything before it in the same shot happens without being shown. */
  seek(t: number) {
    // The print shows what the shot through the lens saw.
    if (t >= startOf('print') && !this.taken) {
      this.seek(startOf('iris') + 0.1);
      this.app.stage.render(0);
    }
    this.shot = SHOTS.findLastIndex(([at]) => at <= t);
    const from = SHOTS[this.shot][0];
    this.begin(SHOTS[this.shot][1]);
    const steps = Math.ceil((t - from) * 30);
    for (let i = 1; i <= steps; i++) this.move(((t - from) * i) / steps, (t - from) / steps);
    if (!steps) this.move(0, 0);
    this.t = t;
    this.sound?.jump(t);
  }

  /** `real` is how long it has been since the last picture, however long that was: the film goes by the clock, and so does its sound. */
  update(real: number) {
    if (!this.film || !this.layer) return;
    const now = performance.now();
    this.gap += (min(200, now - this.last) - this.gap) * 0.04;
    this.last = now;
    if (this.t !== null) {
      // After a longer absence, such as another tab, it goes on where it was.
      const gone = real > 1 ? 0.05 : real;
      this.t += gone;
      if (this.t >= LENGTH) return this.finish();
      const shot = SHOTS.findLastIndex(([at]) => at <= this.t!);
      if (shot !== this.shot) {
        this.shot = shot;
        // A computer that can't keep up gets fewer dots to work out. Nobody sees that happen at a cut.
        if (this.gap > 24 && this.cost > 5 && this.film.scale > 0.56) {
          this.film.ease(max(0.55, this.film.scale * 0.8));
          this.gap = 16;
        }
        this.begin(SHOTS[shot][1]);
      }
      this.move(this.t - SHOTS[shot][0], gone);
      this.sound?.follow(this.t);
    }
    this.film.crop(this.layer.frame());
    if (!this.blank) this.app.stage.render(real);
  }

  private move(t: number, dt: number) {
    const film = this.film!;
    this.step(t, dt);
    for (const a of this.cast) a.step(dt);
    this.trail?.(dt);
    film.update(dt);
  }

  /** Clear the field and set up the next shot. */
  private begin(id: ShotId) {
    this.strike();
    this.film!.clear();
    this.step = this[id]();
    // Twice, because much of a shot follows from where the cameras and the lens are. The first picture would still have them where they were before the cut.
    for (let i = 0; i < 2; i++) {
      for (const a of this.cast) a.step(0);
      this.step(0, 0);
      this.film!.settle();
    }
    for (const a of this.cast) a.step(0);
    this.trail?.(0);
  }

  private strike() {
    for (const a of this.cast) a.view.dispose();
    this.cast = [];
    this.trail = null;
    for (const x of this.loose) x.dispose();
    this.loose = [];
    this.layer?.focus(null);
  }

  // ---------------------------------------------------------- what shots are made of

  private actor(id: string, at: P3, yaw = 0, size = 1) {
    const a = new Actor(id, this.app.stage.cameras, at, yaw, size);
    this.cast.push(a);
    a.tread = (x, z, yaw) => this.film!.tracks.press(x, z, yaw);
    return a;
  }

  /** The prints of somebody who has come from one place to another, the last of them first. `each` hears of every one, and how far back it is. */
  private prints(from: readonly [number, number], to: readonly [number, number], stride = 1.05, each?: (x: number, z: number, back: number) => void) {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const near = () => (Math.random() - 0.5) * 0.07;
    for (let i = 0; i * stride < long; i++) {
      const [back, side] = [i * stride, i % 2 ? -0.28 : 0.28];
      const [x, z] = [to[0] - sin(yaw) * back + cos(yaw) * side + near(), to[1] - cos(yaw) * back - sin(yaw) * side + near()];
      this.film!.tracks.press(x, z, yaw + near() * 2, true);
      each?.(x, z, back);
    }
  }

  /** What a foot throws up behind it at a run. `age` is how many seconds ago that was. */
  private kick(x: number, z: number, yaw: number, age = 0) {
    const [bx, bz] = [-sin(yaw), -cos(yaw)];
    const { dust, clods } = this.film!;
    // Low and thick at the foot, and a cloud that rises from it.
    for (const [size, up, life] of [[0.8, 0.3, 1.1], [1.5, 1, 1.9]]) {
      const v = 1 + 1.6 * Math.random();
      dust.raise(x + bx * 0.2, 0, z + bz * 0.2, size * (0.8 + 0.6 * Math.random()), 1, life * (0.8 + 0.5 * Math.random()), [bx * v + Math.random() - 0.5, up * (0.7 + 0.8 * Math.random()), bz * v + Math.random() - 0.5], age);
    }
    if (age) return;
    for (let i = 0; i < 2; i++) {
      const w = 1 + 2.4 * Math.random();
      clods.throw(new THREE.Vector3(x, 0.05, z), new THREE.Vector3(bx * w + (Math.random() - 0.5) * 1.4, 1.6 + 2.2 * Math.random(), bz * w + (Math.random() - 0.5) * 1.4), 0.03 + 0.07 * Math.random() ** 2, 0.8 + 0.5 * Math.random());
    }
  }

  /** Have somebody run at `fast`, as they have been doing for a while. The dust of the last `hangs` seconds is still in the air. */
  private charging(a: Actor, pace: number, fast: number, hangs = 1.6) {
    a.run();
    a.pace = pace;
    a.tread = (x, z, yaw) => {
      this.film!.tracks.press(x, z, yaw, true);
      this.kick(x, z, yaw);
    };
    // One step is half a turn of the legs, see UnitView.
    this.prints([a.at.x, a.at.z + 12], [a.at.x, a.at.z], (fast * PI) / (15 * pace), (x, z, back) => { if (back && back < fast * hangs) this.kick(x, z, AWAY, back / fast); });
  }

  /** The ground after the charge. */
  private trampled() {
    for (const [x0, x, z] of [[-1.6, -5.6, -3.2], [-3.4, -7.1, -5.2], [1.5, 5.6, -3.2], [3.3, 7.1, -5.2], [-0.5, -2.7, -0.9], [0.7, 2.9, -0.8]]) this.prints([x0, 15], [x, z]);
  }

  private great() {
    return this.actor('obscura', GIANT, 0, GIANT_SIZE);
  }

  /** How bright its eye is, and how much light spills from it. */
  private eye(a: Actor, i: number, strength: number, size = 2.2, color = '#ffab3d') {
    const [x, y, z, r] = lensOf(a.view.id);
    a.view.root.updateMatrixWorld();
    const p = a.view.figure.nodes.Body.localToWorld(new THREE.Vector3(x, y, z + r * 0.12));
    this.film!.glint(i, p, size * 1.9, color, 0.2 * strength, true);
    this.film!.glint(i + 1, p, size * 0.4, '#ffc070', 4.5 * strength, true);
  }

  /** From one place to another over the length of a shot. Somebody who asked for less motion gets the middle of it, standing still. */
  private dolly(k: number, eye: [P3, P3], look: [P3, P3], fov: number | [number, number], roll = 0) {
    const at = this.app.stage.calm ? 0.6 : k;
    this.film!.aim(between(...eye, at), between(...look, at), typeof fov === 'number' ? fov : mix(...fov, at), roll);
  }

  /**
   * What is left of the hero's strap: two halves, each held by the lug on its side of the camera. They go around everybody.
   * `pace` is how fast their time goes. Returns how to turn the wind, which can be another one for the half on its other side.
   */
  private straps(hero: Actor, wind: P3, pace = 1, other = wind) {
    const shot = SHOTS[this.shot][1];
    const { straps } = this.film!;
    const { Body } = hero.view.figure.nodes;
    const winds = [vec(wind), vec(other)];
    const lugs = LUGS.map(() => new THREE.Vector3());
    let around: Obstacle[] | null = null;
    this.trail = (dt) => {
      lugs.forEach((p, i) => Body.localToWorld(p.fromArray(LUGS[i])));
      if (around) {
        for (const o of around) o.move();
        straps.forEach((s, i) => s.update(dt * pace, lugs[i], winds[i], around!));
        return;
      }
      // The great ones are nowhere near it.
      around = this.cast.filter((a) => a.view.root.scale.x === 1).map((a) => new Obstacle(this.film!.solid(a.view.id), a.view.figure.nodes.Body));
      // To the front or to the back, whichever is down the wind: there is room there for whatever stands in a row.
      const along = new THREE.Vector3(0, 0, 1).transformDirection(Body.matrixWorld);
      if (along.dot(winds[0]) < 0) along.negate();
      straps.forEach((s, i) => s.settle(shot, lugs[i], winds[i], new THREE.Vector3(i ? 1 : -1, 0, 0).transformDirection(Body.matrixWorld), along, around!));
    };
    return (now: P3, other = now) => void [now, other].forEach((w, i) => winds[i].fromArray(w));
  }

  /** Dust from under somebody's feet. */
  private dust(at: THREE.Vector3, n = 4, size = 0.8) {
    for (let i = 0; i < n; i++) {
      const [x, z] = [Math.random() - 0.5, Math.random() - 0.5];
      this.film!.dust.raise(at.x + x * size, max(0, at.y - 0.25), at.z + z * size, size * (1 + Math.random() * 0.8), 0.34, 1.1 + Math.random() * 0.9, [x * size * 2.4, 0.25 + Math.random() * 0.5, z * size * 2.4]);
    }
  }

  /** A wall of it that rolls outwards from where something heavy came down. */
  private wave(at: P3, fast: number, size: number, n = 44) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + Math.random() * 0.2;
      const v = fast * (0.55 + 0.6 * Math.random());
      this.film!.dust.raise(at[0] + cos(a) * size * 0.8, 0, at[2] + sin(a) * size * 0.8, size * (0.7 + 0.7 * Math.random()), 0.5, 1.6 + Math.random() * 1.6, [cos(a) * v, 0.3 + Math.random() * 1.1, sin(a) * v]);
    }
  }

  /** Something that happens once, when the shot gets there. */
  private once(when: number, what: () => void): (t: number) => void {
    let ready = true;
    return (t) => {
      if (!ready || t < when) return;
      ready = false;
      what();
    };
  }

  /** Whether the whole picture may turn white for a moment. */
  private get flashes() {
    return !this.app.settings.gentle;
  }

  // ---------------------------------------------------------- the shots, in order

  /** Where they all stand on that morning, from the left: who, where, and how much they turn towards each other. */
  private crowd() {
    return ([['alfa7', -4.3, 3.4, 0.25], ['eoz5dee', -2.5, 4.1, 0.1], [ELDER, -0.95, 3.5, -0.12], [HERO, 0.75, 3.7, 0.06], ['x100vee', 2.3, 4.2, -0.1], ['seeem500', 4, 3.3, -0.25]] as const).map(([id, x, z, turn]) => this.actor(id, [x, 0, z], AWAY + turn));
  }

  /** The moon on its way across the sun. `now` is the time in the film. Returns how much of the light is gone. */
  private cover(now: number) {
    const film = this.film!;
    const off = 2.3 * (1 - span(now, 0, BEATS.snap)) ** 0.9;
    const gone = clamp(1 - off / 2.05) ** 1.15;
    const last = span(gone, 0.9, 0.985) * (1 - span(gone, 0.992, 1));
    const at = film.sun(0, 8, 3.2, 22 * (1 - 0.5 * gone), [off * 0.9, off * 0.42], 0.5 * span(gone, 0.97, 1), last);
    film.dim(gone);
    // The last ray comes through a valley on the moon.
    const rim = at.length() * Math.tan(THREE.MathUtils.degToRad(3.2)) * 1.02;
    film.streak(15, at.clone().add(new THREE.Vector3(-0.906 * rim, -0.423 * rim, 0)), 70, '#fff1d6', 1.3 * last);
    // What is left of it spreads in the haze.
    film.glint(0, at, 95, '#ffb566', 0.12 * (1 - gone) ** 2);
    film.look.glow = 0.045;
    film.look.shafts = [0.055 * (1 - 0.6 * gone), ...film.spot(at)];
    return gone;
  }

  /** A morning like any other, and everybody is there. */
  private dawn(): Step {
    const film = this.film!;
    film.field('dawn');
    const all = this.crowd();
    this.straps(all[3], [-0.25, 0.35, 0.9]);
    const doing = [
      this.once(0.7, () => all[4].view.perform('hop')),
      this.once(1.2, () => all[1].view.perform('stretch')),
      this.once(1.7, () => all[2].view.perform('tilt')),
      this.once(2.2, () => all[5].view.perform('nod')),
      this.once(2.7, () => all[4].view.watch(new THREE.Vector3(-0.5, 0, 3))),
      // One of them has noticed.
      this.once(3.1, () => (all[3].tip.x = 0.07)),
    ];
    return (t) => {
      doing.forEach((f) => f(t));
      film.look.black = 1 - smooth(span(t, 0, 0.9));
      film.centre(0, 0, 4);
      this.dolly(smooth(t / 4), [[-1.7, 0.42, 11.2], [-0.7, 0.55, 9.9]], [[0.1, 1.7, -10], [0.1, 1.9, -10]], 33);
      this.cover(t);
      film.focus(all[3].at, 0.007);
    };
  }

  /** The shadow comes over their faces. */
  private shade(): Step {
    const film = this.film!;
    film.field('dawn');
    const all = this.crowd();
    this.straps(all[3], [-0.2, 0.4, 1.4]);
    return (t) => {
      // From one side of the picture to the other.
      const line = mix(-0.35, 1.4, smooth(span(t, 0.12, 1.25)));
      film.dim(0.3);
      film.look.dusk = [0, 0.86, line];
      all.forEach((a) => {
        // Each looks up as it gets there.
        const reached = span(line, 0.5 - a.at.x * 0.17, 0.85 - a.at.x * 0.17);
        a.tip.x = 0.2 * out(reached);
        const p = a.lens;
        p.z -= 0.12;
        film.glint(all.indexOf(a), p, 0.34, '#ffdf9f', 0.3 * (1 - reached));
        film.glint(6 + all.indexOf(a), p, 0.085, '#fff0cc', 5 * (1 - reached));
      });
      film.centre(0, 0, 4);
      this.dolly(smooth(t / 1.6), [[-0.5, 0.5, -1.5], [-0.25, 0.46, -0.9]], [[-0.1, 0.78, 4], [-0.1, 0.84, 4]], 39, -0.03);
      film.focus(all[3].at, 0.008);
    };
  }

  /** The last of the sun, and then night. */
  private dark(): Step {
    const film = this.film!;
    film.field('dawn');
    const all = this.crowd();
    for (const a of all) a.tip.x = 0.16;
    const from = startOf('dark');
    const snap = BEATS.snap - from;
    const fly = this.straps(all[3], [-0.2, 0.4, 1]);
    const night = this.once(snap, () => {
      film.field('dead');
      film.jolt(0.5);
      all.forEach((a) => this.dust(a.at, 1, 0.8));
    });
    const quake = BEATS.tremor.map((b) => this.once(b - from, () => {
      film.jolt(0.45);
      all.forEach((a) => a.view.hit(0.6));
    }));
    return (t) => {
      night(t);
      quake.forEach((q) => q(t));
      const since = t - snap;
      film.centre(0, 0, 4);
      this.dolly(smooth(t / 2.4), [[-0.4, 0.5, 10.4], [0.1, 0.6, 9.4]], [[0.1, 1.95, -10], [0.1, 2.2, -10]], 34);
      if (since < 0) this.cover(from + t);
      else {
        const at = film.eclipse(0, 8, 3.2, 0.55 * out(span(since, 0, 0.5)));
        film.streak(15, at, 1, PALE, 0);
        film.look.shafts = [0.05 * out(span(since, 0, 0.5)), ...film.spot(at)];
        film.look.split = 0.012 * Math.exp(-since * 7);
        film.embers(0.4);
      }
      film.focus(all[3].at, 0.007);
      // A cold gust goes through all of them.
      const gust = since > 0 ? Math.exp(-since * 2.2) * span(since, 0, 0.12) : 0;
      all.forEach((a, i) => {
        const shock = BEATS.tremor.reduce((s, b) => s + sin(PI * span(from + t, b, b + 0.2)), 0);
        a.tip.x = 0.16 + 0.24 * gust * (1 + 0.15 * sin(t * 9 + i));
        a.at.y = 0.13 * shock;
        a.at.z = [3.4, 4.1, 3.5, 3.7, 4.2, 3.3][i] + 0.5 * out(span(since, 0, 0.6)) * (i === 3 ? 0.3 : 1);
      });
      fly(since > 0 ? [-0.2, 1.1, 1 + 7 * gust] : [-0.2, 0.4, 1]);
    };
  }

  /** What did it comes down in the middle of them, and opens its eye. */
  private giant(): Step {
    const film = this.film!;
    film.field('dread');
    const g = this.great();
    const from = startOf('giant');
    const [lands, opens] = [BEATS.lands - from, BEATS.opens - from];
    const near = ([['eoz5dee', -1.9, -0.6], ['x100vee', 0.1, 0.5], ['seeem500', 2.5, -1.2]] as const).map(([id, x, z]) => ({ a: this.actor(id, [x, 0, z], AWAY), z }));
    const bits = this.rubble(22, 1.5);
    const land = this.once(lands, () => {
      film.jolt(1.2);
      this.wave(GIANT, 11, 3.2, 64);
      near.forEach(({ a }) => a.view.hit(1));
    });
    const wake = this.once(opens, () => film.jolt(0.35));
    return (t) => {
      const drop = span(t, 0, lands);
      const k = max(0, t - lands);
      g.at.y = 17 * (1 - drop * drop);
      // It sinks into its knees, and comes up again.
      g.tip.x = 0.1 * Math.exp(-k * 3.2) * sin(min(1, k * 5) * PI * 0.5) - 0.03;
      land(t);
      wake(t);
      bits(k);
      near.forEach(({ a, z }, i) => {
        const j = span(k, 0.02 * i, 0.42 + 0.03 * i);
        a.at.set(a.at.x, 0.75 * sin(PI * j), z + 1.5 * out(j));
        a.tip.x = 0.35 * sin(PI * j) + 0.12 * span(t, opens, opens + 0.3);
      });
      film.eclipse(-9, 34, 5.5);
      film.embers(0.9);
      this.dolly(out(span(t, 0, 3.2)), [[2.6, 0.32, 5.6], [1.7, 0.55, 8]], [[0, 5.6, -9], [0.3, 5, -9]], [50, 45], 0.05);
      const { look } = film;
      const lit = t - opens;
      // First a slit, and then all of it.
      const on = lit > 0 ? (lit < 0.16 ? 0.35 : 0.85 + 0.5 * Math.exp(-(lit - 0.16) * 5)) : 0;
      this.eye(g, 0, on * (0.95 + 0.05 * sin(t * 9)), 2 + 1.6 * Math.exp(-max(0, lit) * 4));
      film.streak(2, g.lens, 17, '#ffb45c', lit > 0.16 ? 0.1 + 1.1 * Math.exp(-(lit - 0.16) * 2.4) : 0);
      look.shafts = [0.3 * smooth(span(lit, 0.1, 0.5)), ...film.spot(g.lens)];
      look.split = 0.014 * Math.exp(-k * 6) * (k > 0 ? 1 : 0);
      film.focus(9.5, 0.006);
    };
  }

  /** Pieces of the ground that fly up around the great one. Returns what moves them, by the seconds since. */
  private rubble(n: number, wide = 1): (since: number) => void {
    const film = this.film!;
    const bits = Array.from({ length: n }, (_, i) => {
      const f = film.props.spawn(i % 5 < 2 ? 'open_slab' : 'open_shard');
      const angle = (i / n) * PI * 2 + Math.random() * 0.2;
      f.root.scale.setScalar(0.5 + Math.random() * 1.1);
      this.loose.push(f);
      return { f, angle, far: (1.7 + Math.random() * 1.9) * wide, up: 5 + Math.random() * 6.5, push: 1.6 + Math.random() * 3.4, spin: Math.random() * 7 - 3.5 };
    });
    return (k) => {
      for (const b of bits) {
        const r = b.far + b.push * k;
        b.f.root.position.set(cos(b.angle) * r, b.up * k - 6.4 * k * k, GIANT[2] + 1 + sin(b.angle) * r);
        b.f.root.rotation.set(b.spin * k, b.spin * k * 1.4, b.spin * k * 0.6);
        b.f.sync(k > 0 && b.f.root.position.y > -0.3);
      }
    };
  }

  /** It draws the light out of them, one after another. The last one runs. */
  private drain(): Step {
    const film = this.film!;
    film.field('dread');
    const g = this.great();
    const from = startOf('drain');
    const all = ([[-2.7, 1.2, 0.12, 1], [0.15, 2.4, 0, -1], [2.7, 0.7, -0.14, 1]] as const).map(([x, z, turn, side], i) => {
      const a = this.actor(DRAINED[i], [x, 0, z], AWAY + turn);
      const at = BEATS.drain[i] - from;
      return { a, x, z, side, at, taken: this.once(at, () => a.view.hit(1)), thud: this.once(at + 0.95, () => { this.dust(a.at, 5, 0.9); film.jolt(0.25); }) };
    });
    const runner = all[2];
    const flee = this.once(1.75, () => { runner.a.view.face(0.35); runner.a.run(); runner.a.pace = 1.4; });
    const caught = this.once(runner.at - 0.3, () => { runner.a.run(false); film.jolt(0.2); });
    return (t) => {
      flee(t);
      caught(t);
      const eye = g.lens;
      let full = 0;
      all.forEach(({ a, x, z, side, at, taken, thud }, i) => {
        const since = t - at;
        // Lifted off its feet and shaken, until there is nothing left.
        const held = smooth(span(since, -0.55, -0.1)) * (1 - span(since, 0.55, 0.9) ** 2);
        const dead = smooth(span(since, 0.6, 0.98));
        a.lie(0.92 * dead, side);
        a.at.y += 0.75 * held;
        const ran = i === 2 ? 4.1 * smooth(span(t, 1.75, at - 0.25)) - 0.9 * smooth(span(since, -0.25, 0.5)) : 0;
        a.at.x = x + ran * 0.34;
        a.at.z = z + ran - 0.35 * held;
        a.tip.x = (i === 2 ? 0.3 : -0.34) * held;
        a.tip.z += 0.06 * sin(t * 47 + i) * held;
        if (since > 0.98) a.pace = 0.0001;
        taken(t);
        thud(t);
        const p = a.lens;
        const on = 1 - smooth(span(since, 0.1, 0.6));
        const away = i === 2 && t > 1.75 ? 0 : 0.12;
        p.z -= away;
        film.glint(6 + i * 2, p, 1 + 0.9 * held, CYAN, 0.4 * on);
        film.glint(7 + i * 2, p, 0.24 + 0.12 * held, '#cdf3ff', 5 * on);
        film.pool(i, a.at.x, a.at.z - 0.9, 3.4, 2.6, CYAN, 0.6 * on * (1 + 0.4 * held));
        // The light itself, on its way up.
        const head = out(span(since, -0.12, 0.42));
        const tail = smooth(span(since, 0.35, 1));
        film.stream(i, p, eye, 1.6 - i * 0.5, tail, head, 0.3, CYAN, 1);
        film.stream(i + 3, p, eye, 0.5 + i * 0.4, tail * 0.9, head * 0.96, 0.16, '#d8f6ff', 0.8);
        full += smooth(span(since, 0.35, 0.95));
      });
      film.eclipse(-8, 34.5, 5.2);
      film.embers(1);
      film.centre(0, 0, 0);
      this.dolly(smooth(t / 4.8), [[4.6, 0.72, 7.6], [2.7, 0.5, 8.6]], [[-0.7, 2.9, -5], [0.1, 2.7, -5]], [45, 43], -0.03);
      this.eye(g, 0, 0.62 + 0.13 * full, 1.8 + 0.35 * full);
      film.look.shafts = [0.16 + 0.08 * full, ...film.spot(eye)];
      film.focus(all[1].a.at, 0.006);
    };
  }

  /** What it has taken makes it stronger. Then it looks at you. */
  private swell(): Step {
    const film = this.film!;
    film.field('dread');
    const g = this.great();
    g.tip.set(0, 0.34, 0.05);
    const ways = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * PI * 2 + 0.4;
      return new THREE.Vector3(cos(a) * 8, sin(a) * 5, 0.8 + (i % 3) * 0.7);
    });
    return (t) => {
      const turn = smooth(span(t, 0.85, 1.15));
      g.tip.y = 0.34 * (1 - turn) + 0.1;
      const l = g.lens;
      ways.forEach((w, i) => {
        const at = (t * 1.5 + i * 0.29) % 1.35;
        film.stream(i, w.clone().add(l), l, i % 2 ? 2.4 : -2.8, max(0, at - 0.42), min(1, at), 0.2, i % 3 ? CYAN : '#d8f6ff', 0.9 * (1 - turn));
      });
      const k = t / 1.6;
      film.embers(1.2);
      this.dolly(k * k, [[l.x + 1.5, l.y - 1.1, l.z + 5], [l.x + 0.75, l.y - 0.5, l.z + 3.5]], [[l.x - 0.2, l.y + 0.15, l.z], [l.x, l.y, l.z]], 42, -0.07);
      this.eye(g, 0, 0.7 + 0.45 * smooth(span(t, 0, 1.2)), 1.5 + 0.75 * smooth(k));
      film.look.shafts = [0.2 + 0.3 * k, ...film.spot(l)];
      film.focus(l, 0.012);
    };
  }

  /** Now the hero. It pulls, and pulls harder, and nothing comes. */
  private pull(): Step {
    const film = this.film!;
    film.field('eclipse');
    const from = startOf('pull');
    const [first, harder, stops] = BEATS.pull.map((b) => b - from);
    for (const [id, x, z, side] of [['eoz5dee', -2.9, 8.2, 1], ['x100vee', 2.2, 9.6, -1], ['seeem500', 4.6, 7.9, 1]] as const) {
      const a = this.actor(id, [x, 0, z], AWAY + x * 0.1);
      a.lie(0.92, side);
      a.pace = 0.0001;
    }
    const hero = this.actor(HERO, [0, 0, 5.4], AWAY);
    const fly = this.straps(hero, [1.4, 0.6, 1.8]);
    const bits = Array.from({ length: 16 }, (_, i) => {
      const f = film.props.spawn(i % 4 ? 'open_shard' : 'open_slab');
      f.root.scale.setScalar(0.16 + Math.random() * 0.34);
      this.loose.push(f);
      return { f, x: (i % 2 ? 1 : -1) * (0.95 + Math.random() * 2.6), y: 0.15 + Math.random() * 1.7, at: Math.random(), pace: 0.8 + Math.random() * 0.7, spin: Math.random() * 9 };
    });
    const dig = this.once(first + 0.95, () => { hero.view.hit(1); this.dust(hero.at, 6, 0.9); film.jolt(0.25); });
    const surge = this.once(harder, () => film.jolt(0.45));
    let puff = 0;
    return (t, dt) => {
      const on = smooth(span(t, first - 0.1, first + 0.15)) * (1 - smooth(span(t, stops, stops + 0.18)));
      const hard = smooth(span(t, harder, harder + 0.2)) * (1 - span(t, stops, stops + 0.1));
      // Dragged along on its heels, until it digs them in.
      const slid = 1.15 * out(span(t, first, first + 0.95)) + 0.2 * hard;
      hero.at.set(0, 0, 5.4 - slid);
      const rest = out(span(t, stops + 0.1, stops + 0.5));
      hero.tip.x = (0.27 * on + 0.09 * hard) * (1 - rest) + 0.012 * sin(t * 39) * on;
      hero.tip.z = 0.02 * sin(t * 31) * on;
      dig(t);
      surge(t);
      if (on > 0.5 && (puff -= dt) < 0) {
        puff = t < first + 0.95 ? 0.05 : 0.16;
        this.dust(hero.at.clone().setX(hero.at.x + (Math.random() - 0.5) * 0.6), 1, 0.7);
      }
      for (const b of bits) {
        const k = (b.at + max(0, t - first) * b.pace * (0.75 + 0.6 * hard)) % 1;
        b.f.root.position.set(b.x * (1 - 0.45 * k), b.y + 0.9 * k, mix(10, -2.6, k * k));
        b.f.root.rotation.set(b.spin * t, b.spin * t * 0.7, b.spin);
        b.f.sync(on > 0.2 && t > first + 0.05);
      }
      const p = hero.lens;
      const eye = new THREE.Vector3(-1.2, 7.5, -7);
      // It looks for something to take hold of.
      const end = p.clone().sub(eye).multiplyScalar(1.7).add(eye).add(new THREE.Vector3(0.2 * sin(t * 5), 0, 0));
      film.beam(0, eye, end, 2.6 + 1 * hard, '#ffb454', on * (0.13 + 0.07 * hard), 0.2, 1);
      film.pool(0, 0, hero.at.z + 0.3, 5.5, 4, '#ffb454', on * (0.34 + 0.2 * hard));
      p.z -= 0.12;
      film.glint(0, p, 0.34 + 0.2 * hard, PALE, 0.2 * on);
      film.embers(0.7);
      film.centre(0, 0, 5);
      film.look.split = 0.006 * hard;
      this.dolly(smooth(t / 3.6), [[-1.5, 0.4, 0.9], [-0.8, 0.52, 1.35]], [[0.1, 0.78, 5], [0.05, 0.74, 5]], [36, 32], 0.05);
      film.focus(p, 0.01);
      const [up, near] = [0.6 + 2.4 * on, 1.8 * (1 - on) - 3.6 * on * (1 + 0.5 * hard)];
      // Past it on both sides, not across its face.
      fly([1.4 * (1 - on) + (5.2 + sin(t * 6)) * on, up, near], [1.4 * (1 - on) - (2.2 + 0.6 * sin(t * 5)) * on, up, near]);
    };
  }

  /** Because there is nothing to take. No battery, no wires: a mirror, a shutter and a strip of film. */
  private mirror(): Step {
    const film = this.film!;
    film.light('works');
    const f = film.put('mirror', 0, 0, 0);
    film.centre(0, 0, -1);
    const [flips, opens, closes, falls] = BEATS.mirror.map((b) => b - startOf('mirror'));
    const knock = [this.once(flips + 0.08, () => film.jolt(0.12)), this.once(falls + 0.09, () => film.jolt(0.1))];
    return (t) => {
      knock.forEach((k) => k(t));
      const { Mirror, First, Second } = f.nodes;
      // Up against its cushion, where it bounces once, and down again.
      const up = span(t, flips, flips + 0.09) ** 2 * (1 - 0.05 * sin(PI * span(t, flips + 0.09, flips + 0.2))) * (1 - span(t, falls, falls + 0.1) ** 2);
      Mirror.rotation.x = (-PI / 4) * up;
      // One curtain runs off to the side and lets the light in, and the other follows it.
      First.position.x = mix(-1.62, 1.66, span(t, opens, opens + 0.2) ** 1.4);
      Second.position.x = mix(-1.7, 1.62, span(t, closes, closes + 0.2) ** 1.4);
      f.sync();
      const s = t / 2;
      this.dolly(smooth(s), [[-1.5, 0.7, 5.6], [0.3, 0.12, 3.1]], [[-0.1, 0.05, -0.4], [0, 0, -1.6]], [37, 38], mix(-0.06, 0.02, s));
      // From the mirror to what lies behind it.
      film.focus(new THREE.Vector3(0, 0, mix(-0.6, -2.8, smooth(span(t, flips, opens + 0.1)))), 0.012);
    };
  }

  /** It doesn't understand. The hero comes a step closer. */
  private stare(): Step {
    const film = this.film!;
    film.field('dread');
    const g = this.great();
    const from = startOf('stare');
    const [tilt, step] = [BEATS.tilt - from, BEATS.step - from];
    const hero = this.actor(HERO, [-1.05, 0, 5.6], AWAY - 0.1);
    const steps = [this.once(step - 0.42, () => { hero.run(); hero.pace = 0.62; }), this.once(step, () => { hero.run(false); hero.pace = 1; })];
    // One to each side, so that its back stays free.
    const fly = this.straps(hero, [1.5, 1.9, 2.6], 1, [-2.6, 1.6, 3]);
    for (const [id, x, z, side] of [['x100vee', 2.5, 3.2, -1], ['eoz5dee', -4.4, 1.6, 1]] as const) {
      const a = this.actor(id, [x, 0, z], AWAY + 0.4);
      a.lie(0.92, side);
      a.pace = 0.0001;
    }
    const falls = this.once(step, () => { this.dust(hero.at, 5, 0.8); film.jolt(0.3); });
    return (t) => {
      // Its head goes over to one side with a creak, a little too far, and back.
      const k = span(t, tilt, tilt + 0.42);
      const over = out(k) + 0.16 * sin(PI * span(t, tilt + 0.1, tilt + 0.6));
      const back = smooth(span(t, step, step + 0.25));
      g.tip.set(0.06 * over - 0.1 * back, 0, -0.17 * over + 0.1 * back);
      const s = span(t, step - 0.42, step);
      steps.forEach((x) => x(t));
      hero.at.z = 5.6 - 0.95 * smooth(s);
      hero.at.y = 0.1 * sin(PI * s);
      falls(t);
      film.eclipse(-7, 33, 4.6);
      film.embers(0.7);
      const p = hero.lens;
      const held = 1 - smooth(span(t, 0, 0.5));
      film.beam(0, g.lens, p.sub(g.lens).multiplyScalar(1.5).add(g.lens), 2.2, '#ffb454', 0.2 * held, 0.2, 1);
      // It blinks.
      const blink = 1 - 0.85 * sin(PI * span(t, tilt - 0.35, tilt - 0.15));
      this.eye(g, 0, (0.72 + 0.06 * sin(t * 3)) * blink, 1.9);
      this.dolly(smooth(t / 2.8), [[-0.6, 0.62, 9.7], [-0.35, 0.4, 8.7]], [[0.45, 3.4, -6], [0.55, 4, -6]], [48, 46], 0.02);
      film.look.shafts = [0.16 * blink, ...film.spot(g.lens)];
      // First the one, then the other.
      film.focus(mix(4, 15, smooth(span(t, tilt - 0.5, tilt - 0.1)) * (1 - smooth(span(t, step - 0.6, step - 0.2)))), 0.008);
      fly([1.5 + 0.6 * sin(t * 1.7), 1.9, 2.6], [-2.6 + sin(t * 1.4), 1.7, 3]);
    };
  }

  /** One picture left. */
  private counter(): Step {
    const film = this.film!;
    film.light('bench');
    const f = film.put('counter', 0, 0, 0);
    film.centre(0, 0, 0);
    const [wind, click] = [BEATS.wind - startOf('counter'), BEATS.click - startOf('counter')];
    const nine = PI / 20;
    const there = this.once(click, () => film.jolt(0.16));
    return (t) => {
      const k = span(t, wind, click);
      // It creeps, goes a hair too far, and snaps into place.
      const since = max(0, t - click);
      f.nodes.Dial.rotation.y = nine * (35 + 0.72 * smooth(k) ** 2 + (since > 0 ? 0.28 + 0.1 * Math.exp(-since * 16) * cos(since * 40) : 0));
      // By 160 degrees, all the way round and back.
      f.nodes.Lever.rotation.y = 2.79 * smooth(k) * (1 - out(span(t, click + 0.1, click + 0.34)));
      f.sync();
      there(t);
      const red = Math.exp(-since * 3) * span(since, 0, 0.05);
      film.glint(0, new THREE.Vector3(-0.55, 0.12, -0.5), 0.5 + 0.6 * red, RED, 0.5 * (since > 0 ? 0.3 + 0.7 * red : 0));
      this.dolly(smooth(t / 2), [[0.45, 2.5, 2.3], [-0.35, 1.6, 1.15]], [[0.25, 0, 0.05], [-0.5, 0, -0.12]], 40, 0.05);
      film.focus(new THREE.Vector3(-0.55, 0, -0.5), 0.013);
    };
  }

  /** A spark leaps from the hero to the old one, and from there to all of them. */
  private wake(): Step {
    const film = this.film!;
    film.field('eclipse');
    const from = startOf('wake');
    const hero = this.actor(HERO, [0.35, 0, 4.4], AWAY);
    const fly = this.straps(hero, [0.7, 0.6, 1.5]);
    // Who, where, on which side it lies, and from whom it gets the spark.
    const rest = ([[ELDER, -1.5, 4.7, 1, -1], ['eoz5dee', -3.3, 5.6, 1, 0], ['x100vee', 2.2, 5.4, -1, -1], ['alfa7', -2, 7.6, -1, 1], ['eff3', 3.9, 6.6, 1, 2], ['seeem500', 1.4, 7.8, 1, 2]] as const).map(([id, x, z, side, by], i) => {
      const a = this.actor(id, [x, 0, z], AWAY);
      a.pace = 0.0001;
      const at = BEATS.sparks[i] - from;
      return { a, x, z, side, by, at, up: this.once(at + 0.3, () => { a.pace = 1; a.view.hit(0.5); }), puff: this.once(at + 0.72, () => this.dust(a.at, 3, 0.7)) };
    });
    const nods = [this.once(1.25, () => rest[0].a.view.perform('nod')), this.once(1.15, () => rest[0].a.view.watch(new THREE.Vector3(3, 0, 4.4))), this.once(1.7, () => rest[0].a.view.watch(null)), this.once(0.25, () => hero.view.watch(new THREE.Vector3(-3, 0, 4.6))), this.once(1.6, () => hero.view.watch(null))];
    return (t) => {
      nods.forEach((n) => n(t));
      const lens = (i: number) => (i < 0 ? hero : rest[i].a).lens;
      rest.forEach(({ a, side, by, at, up, puff }, i) => {
        const since = t - at;
        up(t);
        puff(t);
        // On its feet with a swing, a little too far, and back.
        const k = span(since, 0.3, 0.72);
        a.lie(0.92 * (1 - smooth(k)), side);
        a.at.y += 0.24 * sin(PI * k);
        a.tip.z -= side * 0.13 * sin(PI * span(since, 0.62, 1));
        const [p, q] = [lens(by), lens(i)];
        const go = smooth(span(since, 0, 0.3));
        film.stream(i, p, q, 1.1, max(0, go - 0.55) * (1 + 1.3 * span(since, 0.3, 0.5)), go * (since < 0.5 ? 1 : 0), 0.13, '#ffb84a', 1);
        const flare = since > 0.28 ? Math.exp(-(since - 0.28) * 3.4) : 0;
        film.glint(i * 2 + 2, q, 0.6 + 0.8 * flare, '#ff9d2e', since > 0.28 ? 0.1 + 0.2 * flare : 0);
        film.glint(i * 2 + 3, q, 0.15 + 0.13 * flare, '#ffe2b0', since > 0.28 ? 1.6 + 5 * flare : 0);
        film.streak(16 + i, q, 3.4, '#ffb45c', since > 0.28 ? 0.9 * flare : 0);
      });
      const h = hero.lens;
      const charge = smooth(span(t, 0, 0.45)) * (0.55 + 0.45 * Math.exp(-max(0, t - 0.5) * 2));
      film.glint(0, h, 0.9 * charge + 0.3, '#ff9d2e', 0.32 * charge);
      film.glint(1, h, 0.26 * charge + 0.06, '#ffe2b0', 3.6 * charge);
      film.streak(14, h, 4.5, '#ffb45c', 1.2 * smooth(span(t, 0, 0.3)) * Math.exp(-max(0, t - 0.4) * 1.6));
      film.pool(0, hero.at.x, hero.at.z - 0.9, 3, 2.2, '#ff9d2e', 0.4 * charge);
      film.embers(0.6);
      film.centre(0, 0, 6);
      const s = smooth(t / 4);
      this.dolly(s, [[-1.3, 0.38, 1.2], [0.2, 0.72, -1.8]], [[-0.55, 0.62, 5], [0.15, 0.95, 5.6]], [36, 39], mix(-0.05, 0, s));
      film.focus(new THREE.Vector3(0, 0.6, 4.5), 0.008);
      fly([0.7 + 0.5 * sin(t * 1.7), 0.7, 1.5]);
    };
  }

  /** Six faces side by side, one after another. All of them are alive, and stay so. */
  private panels(): Step {
    const film = this.film!;
    const { stage } = this.app;
    film.field('eclipse');
    const people = PANELS.map((id, i) => this.actor(id, [(i - 2.5) * 4, 0, 4], AWAY));
    const starts = BEATS.panels.map((b) => b - startOf('panels'));
    const lenses = PANELS.map(() => new THREE.PerspectiveCamera(30, 1, 0.1, 400));
    const nods = people.map((a, i) => this.once(starts[i] + 0.12, () => a.view.hit(0.5)));
    // Two next to each other, three above each other, with a line of black in between.
    const share = this.layer!.frame();
    const low = (1 - share) / 2;
    const size = new THREE.Vector2();
    const views: View[] = lenses.map((lens) => ({ lens, left: 0, right: 0, low: 0, high: 0 }));
    return (t) => {
      stage.renderer.getSize(size);
      const wide = size.x / size.y;
      const gap = 0.003;
      const newest = max(0, starts.findLastIndex((s) => t >= s));
      film.centre(0, 0, 4);
      film.embers();
      views.forEach((v, i) => {
        nods[i](t);
        const [col, row] = [i % 2, 2 - Math.floor(i / 2)];
        const k = stage.calm ? 1 : out(span(t, starts[i] - 0.02, starts[i] + 0.2));
        const [x0, x1] = [col ? 0.5 + gap / wide : 0, col ? 1 : 0.5 - gap / wide];
        v.low = low + (share * row) / 3 + (row ? gap : 0);
        v.high = low + (share * (row + 1)) / 3 - (row < 2 ? gap : 0);
        // Each opens from its own side of the screen.
        v.left = col ? mix(x1, x0, k) : x0;
        v.right = col ? x1 : mix(x0, x1, k);
        const shape = ((x1 - x0) * wide) / (v.high - v.low);
        const p = people[i].lens;
        const [lx] = lensOf(PANELS[i]);
        const side = i % 2 ? 1 : -1;
        const near = stage.calm ? 0.1 : 0.1 + 0.22 * out(span(t - starts[i], 0, 0.5)) + 0.11 * (t - starts[i]);
        const slide = stage.calm ? 0 : side * 0.13 * (t - starts[i]);
        const { lens } = v;
        lens.position.set(p.x + side * 0.85 - lx - slide, p.y - 0.12, p.z - 2.5 + near);
        lens.fov = THREE.MathUtils.radToDeg(2 * Math.atan(max(0.47, 0.8 / shape) / 2.4));
        lens.aspect = max(0.01, ((v.right - v.left) * wide) / (v.high - v.low));
        lens.updateProjectionMatrix();
        lens.lookAt(p.x - side * 0.1, p.y + 0.06, p.z + 0.4);
        lens.updateMatrixWorld();
        // Light wakes in its lens.
        p.z -= 0.1;
        const since = t - starts[i];
        const lit = since > 0 ? (this.flashes ? 1 : 0.4) * Math.exp(-since * 5) : 0;
        film.glint(i, p, 0.34 + 0.3 * out(span(since, 0, 0.2)), '#ffcf8f', 0.5 * lit);
        film.glint(6 + i, p, 0.05 + 0.09 * lit, PALE, since > 0 ? 0.5 + 5 * lit : 0);
      });
      film.views = views.slice(0, newest + 1);
      // For what is worked out for all of them at once.
      this.dolly(0, [[0, 1, 0], [0, 1, 0]], [[0, 1, 4], [0, 1, 4]], 30);
      film.look.focus = [2.2, 0.012];
      film.look.glow = 0.05;
    };
  }

  /** Everybody, at once. */
  private charge(): Step {
    const film = this.film!;
    film.field('eclipse');
    const start = 11.5;
    const team = ([[HERO, 1.3, 0], [ELDER, -0.3, -1.9], ['alfa7', -0.8, 1.5], ['eoz5dee', -2.5, -2.9], ['x100vee', 2.1, 3.6], ['eff3', -2.6, -0.4], ['vrapture', -1.7, 3.7], ['seeem500', -3.5, 2.2]] as const).map(([id, x, dz]) => {
      const a = this.actor(id, [x, 0, start + dz], AWAY);
      this.charging(a, 1.25, 6.4);
      a.tip.x = -0.2;
      return { a, dz };
    });
    this.straps(team[0].a, [0, 2.9, 9]);
    return (t) => {
      const z = start - t * 6.4;
      team.forEach(({ a, dz }, i) => (a.at.z = z + dz + 0.25 * sin(t * 3 + i)));
      film.embers(0.8);
      film.centre(0, 0, z);
      // From above their tracks down to their side.
      const k = smooth(t / 2.4);
      this.dolly(k, [[4.3, 2.5, z + 4.6], [4.5, 0.36, z - 2.5]], [[-0.7, 0.2, z + 1.1], [0, 0.95, z + 0.1]], [44, 37], -0.07 * k);
      Object.assign(film.look, { shutter: this.app.stage.calm ? 0 : 0.9, kept: 1.3 });
      film.focus(new THREE.Vector3(0, 0.8, z), 0.007);
    };
  }

  /** It hits back. */
  private slam(): Step {
    const film = this.film!;
    film.field('dread');
    const g = this.great();
    const down = BEATS.slam - startOf('slam');
    const thrown = ([['seeem500', -3.2, -3.4, -1, 1], ['vrapture', 2.7, -2.6, 1, -1]] as const).map(([id, x, z, dir, side]) => {
      const a = this.actor(id, [x, 0, z], AWAY);
      this.charging(a, 1, 6.4, 0);
      return { a, x, z, dir, side };
    });
    const bits = this.rubble(26);
    const land = this.once(down, () => {
      film.jolt(1.2);
      this.wave(GIANT, 13, 3, 70);
    });
    return (t) => {
      // It is in the air already when the shot begins.
      const lift = t < down ? (0.8 + 0.2 * smooth(span(t, 0, 0.3))) * (1 - span(t, 0.3, down) ** 2) : 0;
      g.at.y = 1.9 * lift;
      g.tip.x = t < down ? -0.12 * lift : 0.1 * Math.exp(-(t - down) * 5);
      land(t);
      const k = max(0, t - down);
      for (const { a, x, z, dir, side } of thrown) {
        a.at.set(x + dir * k * 3.4, max(0.3, 5.6 * k - 5.4 * k * k) * (k > 0 ? 1 : 0), z + k * 5.4);
        a.tip.z = side * k * 3.6;
        a.tip.x = k * 2.2;
      }
      bits(k);
      film.eclipse(13, 24, 4.4);
      film.embers(1.4);
      this.dolly(out(t / 1.6), [[1.9, 0.5, 1.4], [2.3, 0.8, 3.2]], [[0, 3.1, -9], [0, 2.6, -9]], [44, 50], 0.07);
      this.eye(g, 0, 1);
      const since = t - down;
      film.look.split = since > 0 ? 0.012 * Math.exp(-since * 7) : 0;
      film.focus(9, 0.006);
    };
  }

  /** Two of them come sliding in, and hold a beam of light on it. */
  private flank(side: 1 | -1, ids: [string, string]): Step {
    const film = this.film!;
    film.field('eclipse');
    const places: P3[] = [[side * 5.6, 0, -3.2], [side * 7.1, 0, -4.7]];
    const two = ids.map((id, i) => {
      const [x, , z] = places[i];
      const a = this.actor(id, places[i], Math.atan2(GIANT[0] - x, GIANT[2] - z));
      return a;
    });
    this.trampled();
    const aim = new THREE.Vector3(0, 3.4, GIANT[2] + 1.4);
    const fire = two.map((a, i) => this.once(0.22 + i * 0.1, () => { a.view.recoil(); film.jolt(0.25); }));
    return (t) => {
      two.forEach((a, i) => {
        const k = 1 - out(span(t, -0.1, 0.3));
        a.at.set(places[i][0] + side * k * 2.4, 0, places[i][2] + k * 1.6);
        a.tip.z = side * k * 0.35;
        fire[i](t);
        if (t < 0.25) this.dust(a.at, 1, 0.8);
        const on = smooth(span(t, 0.22 + i * 0.1, 0.32 + i * 0.1));
        const from = a.lens;
        const flare = (1 - span(t, 0.3 + i * 0.1, 0.6 + i * 0.1)) * on;
        film.beam(i, from, aim, 0.3, i ? '#ffc98a' : '#ffa44a', on * 0.62, 0.5);
        film.glint(i * 3, from, 0.55 + 0.6 * flare, '#ffb65e', on * 0.3);
        film.glint(i * 3 + 1, from, 0.13 + 0.12 * flare, PALE, on * 5);
        film.streak(i * 3 + 2, from, 3.6, '#ffc58a', flare);
        film.pool(i, a.at.x * 0.93, a.at.z - 0.7, 2.6, 2, '#ffa44a', 0.35 * on);
      });
      film.embers(1);
      film.centre(side * 5, 0, -4);
      this.dolly(t / 0.8, [[side * 3.5, 0.42, -6.1], [side * 3.2, 0.55, -6.4]], [[side * 6.5, 1, -3.1], [side * 6.4, 0.95, -3.1]], 46, side * 0.13);
      const { look } = film;
      // The camera swings round to them, and on to the next.
      if (!this.app.stage.calm) look.smear = [0.4 * (1 - smooth(span(t, 0, 0.16))) + 0.4 * smooth(span(t, 0.68, 0.8)), 0];
      film.focus(two[0].at, 0.007);
    };
  }
  private left(): Step { return this.flank(-1, ['alfa7', 'eff3']); }
  private right(): Step { return this.flank(1, ['x100vee', 'eoz5dee']); }

  /** The six of them round it, and their light. Returns what keeps the beams on. */
  private held(): Step {
    const film = this.film!;
    const g = this.great();
    const ring = ([['alfa7', -5.6, -3.2], ['eff3', -7.1, -5.2], ['x100vee', 5.6, -3.2], ['eoz5dee', 7.1, -5.2], [ELDER, -2.7, -0.9], ['seeem500', 2.9, -0.8]] as const).map(([id, x, z]) => this.actor(id, [x, 0, z], Math.atan2(GIANT[0] - x, GIANT[2] - z)));
    this.trampled();
    /** What the light does where it hits: it glances off the glass, and tears at the boards around it. */
    const hit = (dt: number) => {
      const eye = g.lens;
      for (const a of ring) {
        const way = eye.clone().sub(a.lens).normalize();
        const off = way.clone().setZ(-way.z);
        const spread = (v: number) => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(v);
        const turn = Math.random() * PI * 2;
        const rim = (r: number) => eye.clone().add(new THREE.Vector3(cos(turn) * r, sin(turn) * r, 0.25));
        // By chance, but as many however fast the pictures follow each other.
        if (Math.random() < dt * 17) film.sparks.throw(rim(0.9 * Math.random()), off.clone().multiplyScalar(2.5 + 5 * Math.random()).add(spread(5)).setY(1.5 + 4.5 * Math.random()), 0.018 + 0.03 * Math.random(), 0.5 + 0.8 * Math.random());
        if (Math.random() < dt * 1.6) film.splinters.throw(rim(1.7), new THREE.Vector3(cos(turn) * 2.6, 1.5 + 2.5 * Math.random(), 2 + 2.5 * Math.random()).add(spread(2)), 0.25 + 0.4 * Math.random(), 1.5);
      }
    };
    g.tip.x = -0.07;
    // They have been at it for a while.
    for (let i = 0; i < 26; i++) hit(1 / 30), film.sparks.update(1 / 30), film.splinters.update(1 / 30);
    return (t, dt) => {
      hit(dt);
      g.tip.set(-0.07 + 0.006 * sin(t * 41), 0, 0.007 * sin(t * 33));
      ring.forEach((a, i) => {
        const from = a.lens;
        const to = g.lens;
        to.add(new THREE.Vector3(from.x * 0.1, ((i % 3) - 1) * 0.45, -0.5));
        film.beam(i, from, to, 0.5 + 0.03 * sin(t * 13 + i * 2), i % 2 ? '#ffc98a' : '#ffa44a', 0.4, 0.5);
        film.glint(4 + i, from, 0.42, '#ffb65e', 2.4);
        film.glint(10 + i, to, 2.4, '#ffc27a', 0.28, true);
      });
      this.eye(g, 0, 0.88 + 0.12 * sin(t * 13), 1.8);
    };
  }

  private pinned(): Step {
    const film = this.film!;
    film.field('eclipse');
    const hold = this.held();
    return (t, dt) => {
      hold(t, dt);
      film.embers(1);
      film.centre(0, 0, -5);
      this.dolly(out(t / 0.8), [[3.2, 5, 8], [2.1, 3.7, 6.2]], [[0, 3, -8], [0, 3.1, -8]], 44, 0.04);
      film.focus(10, 0.005);
      if (!this.app.stage.calm) film.look.smear = [0.35 * (1 - smooth(span(t, 0, 0.14))), 0];
    };
  }

  /** Now. */
  private run(): Step {
    const film = this.film!;
    film.field('eclipse');
    const hero = this.actor(HERO, [0, 0, 7], AWAY);
    this.trampled();
    this.charging(hero, 1.35, 6);
    this.straps(hero, [0, 1.6, 9]);
    return (t) => {
      const z = 7 - t * 6;
      const jump = span(t, 1.36, 1.6);
      hero.at.set(0, 0.85 * jump * jump, z);
      hero.tip.x = -0.24 + 0.3 * jump;
      film.embers(0.8);
      film.centre(0, 0, z);
      this.dolly(t / 1.6, [[-0.75, 0.4, z - 3.3], [-0.3, 0.3, z - 2.1]], [[0, 0.74, z + 0.3], [0, 0.8 + 0.7 * jump, z + 0.3]], 40, 0.06);
      const p = hero.lens;
      p.z -= 0.1;
      film.glint(0, p, 0.62 + 0.6 * jump, '#ff9d2e', 0.24 + 0.16 * jump);
      film.glint(1, p, 0.17 + 0.22 * jump, PALE, 2.2 + 2.6 * jump);
      film.streak(2, p, 3.2, '#ffb45c', 0.12 + 0.9 * jump);
      film.look.shutter = this.app.stage.calm ? 0 : 0.9;
      film.focus(hero.at, 0.011);
    };
  }

  /** Off the ground, against what is left of the light. Everything takes three times as long. */
  private leap(): Step {
    const film = this.film!;
    film.field('dread');
    const hero = this.actor(HERO, [2.3, 4, -2], AWAY + 1.05);
    hero.pace = 0.3;
    hero.run();
    this.straps(hero, [3.6, 0.5, 2.6], 0.42);
    const heart = new THREE.Vector3();
    return (t) => {
      const k = t / 3.2;
      hero.at.set(mix(1.9, -1.5, k), 4.05 + 1.35 * sin(PI * (0.12 + k * 0.62)), mix(-1.9, -3.2, k));
      hero.tip.set(-0.2, 0, mix(-0.25, 0.32, k));
      heart.copy(film.eclipse(0, 38, 10.5, 0.55 + 0.35 * k));
      film.embers(0.25);
      film.centre(hero.at.x, hero.at.y, hero.at.z);
      this.dolly(k, [[0.3, 2.9, 1.1], [-0.2, 2.9, 0.7]], [[0.15, 5.15, -2.4], [-0.1, 5.2, -2.4]], [42, 38], mix(0.05, -0.05, k));
      film.look.shafts = [0.06 + 0.1 * k, ...film.spot(heart)];
      film.focus(hero.at, 0.008);
    };
  }

  /** Through the lens. */
  private iris(): Step {
    const film = this.film!;
    film.field('eclipse');
    const hold = this.held();
    film.eclipse(0, 21, 5);
    const f = film.put('iris', 0, ALOFT, 0);
    f.nodes.Light.visible = false;
    const { lens } = this;
    const seen = film.finder;
    seen.position.set(0, ALOFT, -0.42);
    // What the hero sees, for as long as the lens is open. The last of it is printed later.
    film.before = (r) => {
      this.photo ??= film.plate(1024);
      lens.position.set(-1.3, 2.6, 7);
      lens.fov = 48 / film.zoom;
      lens.lookAt(0, 5.3, GIANT[2]);
      f.sync(false);
      seen.visible = false;
      film.light('eclipse');
      film.centre(0, 0, -7);
      film.shoot(r, lens, this.photo);
      this.taken = true;
      seen.visible = true;
      seen.material.map = this.photo.texture;
      f.sync();
      f.show('Light', false);
      film.light('bench');
      film.centre(0, ALOFT, 0);
    };
    const from = startOf('iris');
    const stops = BEATS.stops.map((s) => s - from);
    const shut = BEATS.shutter - from;
    const ticks = stops.map((s) => this.once(s, () => film.jolt(0.05)));
    return (t, dt) => {
      hold(t, dt);
      ticks.forEach((x) => x(t));
      // One stop at a time, from f/1.4 to f/22. Each lets in half the light, through a hole narrower by the root of two. It never closes all the way.
      const n = stops.reduce((s, at) => s + smooth(span(t, at, at + 0.09)), 0);
      const open = 1.01 * 2 ** (-n / 2);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI * 2 + n * 0.05;
        const b = f.nodes[`B${i + 1}`];
        b.rotation.z = a;
        b.position.set(-sin(a) * open, cos(a) * open, 0);
      }
      f.nodes.Ring.rotation.z = n * (PI / 9);
      f.sync();
      f.show('Light', false);
      film.zoom = 1 + 0.45 * smooth(t / 3.6);
      // As bright as it is out there, and not as in here.
      // What makes it dark in the end is the shutter.
      seen.material.color.setScalar(1.5 * (1 - smooth(span(t, shut - 0.07, shut))));
      this.dolly(smooth(t / 3.6), [[0.2, ALOFT + 0.12, 4], [0, ALOFT, 3]], [[0, ALOFT, 0], [0, ALOFT, 0]], 34, 0.04);
      film.focus(new THREE.Vector3(0, ALOFT, 0), 0.008);
    };
  }

  /** It is over before anybody sees it. */
  private cut(): Step {
    const film = this.film!;
    film.field('eclipse');
    const g = this.great();
    const hero = this.actor(HERO, [1.5, 0, 3.3], 0.28);
    this.straps(hero, [-3.6, 1, -1.6]);
    this.trampled();
    const crack = BEATS.crack - startOf('cut');
    const jolt = this.once(crack, () => film.jolt(0.8));
    return (t) => {
      jolt(t);
      film.eclipse(-10, 20, 4.2);
      film.embers(0.3);
      this.dolly(out(t / 2.8), [[0.4, 0.5, 8.4], [0.2, 0.55, 7.7]], [[0.1, 2.35, -4], [0, 2.4, -4]], 40, -0.03);
      const { look } = film;
      // A blink of white, and in it everything has already happened.
      look.white = max((this.flashes ? 0.9 : 0.4) * (1 - smooth(span(t, 0.02, 0.4))), smooth(span(t, 1.75, 2.4)));
      const after = max(0, t - crack);
      const c = film.spot(new THREE.Vector3(0, 3.5, GIANT[2]));
      const wide = after > 0 ? 0.0012 + 0.006 * out(span(after, 0, 0.1)) * (1 - 0.6 * span(after, 0.1, 0.6)) : 0;
      look.slash = [c[0], c[1], 0.62, wide * (1 + 0.4 * after) + 0.3 * smooth(span(t, 1.8, 2.4)) ** 3];
      // It goes through the picture itself. For a moment nothing happens, and then one part slides off the other.
      look.parts = [span(after, 0, 0.11), this.app.stage.calm ? 0 : 0.006 * span(after, 0.1, 0.2) + 0.24 * span(after, BEATS.parts - BEATS.crack, 1.8) ** 1.7];
      look.split = after > 0 ? 0.01 * Math.exp(-after * 5) : 0;
      g.tip.set(0, 0, 0.012 * sin(t * 44) * span(after, 0.1, 1.2) + 0.05 * smooth(span(after, 0.3, 2)));
      this.eye(g, 0, (1 - span(after, 0.3, 1.3)) * (0.8 + 0.2 * sin(t * 13)));
      film.glint(3, new THREE.Vector3(0, 3.5, GIANT[2] + 2), 5 + 9 * span(after, 0.2, 1.7), '#ff9a4a', 0.3 * span(after, 0.1, 1.6), true);
      look.shafts = [0.45 * span(after, 0, 1.5), ...c];
      film.focus(9, 0.005);
    };
  }

  /** What is left of it. */
  private print(): Step {
    const film = this.film!;
    film.field('dawn');
    const hero = this.actor(HERO, [1.25, 0, -1.5], 0.12);
    const come = ([[ELDER, 3.1, -2.1, -0.35, 2.7], ['x100vee', -1.75, -2.5, 0.4, 3.1], ['eoz5dee', -3.9, -3.7, 0.5, 3.4]] as const).map(([id, x, z, yaw, at]) => {
      const a = this.actor(id, [x, 0, z], yaw);
      a.run();
      a.pace = 0.75;
      return { a, x, z, at, stop: this.once(at, () => { a.run(false); a.pace = 1; a.tip.x = 0.12; }) };
    });
    this.trampled();
    this.prints([1.5, 3.3], [1.25, -1.5], 0.7);
    // The wind has died down.
    const fly = this.straps(hero, [-0.5, 0.1, 0.7]);
    const slab = film.props.spawn('open_slab');
    slab.root.position.set(0, 0.1, -0.12);
    slab.root.scale.setScalar(0.9);
    slab.root.rotation.set(0.1, 0.5, 0.05);
    slab.sync();
    this.loose.push(slab);
    const f = film.figure('print');
    // The part of a print with something to see on it, as built in Blender.
    const seen = film.print;
    seen.visible = true;
    film.before = (r) => {
      film.before = null;
      if (this.photo) film.develop(r, this.photo);
    };
    const lands = BEATS.settles - startOf('print');
    const down = this.once(lands, () => this.dust(new THREE.Vector3(0, 0.2, 0.3), 3, 0.5));
    return (t) => {
      const k = span(t, 0, lands);
      const left = 1 - k;
      // From side to side, less and less.
      const swing = sin(k * PI * 3.5) * left;
      f.root.position.set(swing * 1.15, 0.52 + 3.1 * left ** 1.25 + 0.22 * abs(swing), 0.42 + 0.5 * left);
      f.root.rotation.set(-0.62 + 0.5 * sin(k * PI * 4) * left, 0.12 + swing * 0.7, -0.05 - swing * 0.6);
      f.sync();
      seen.position.copy(f.root.position);
      seen.rotation.copy(f.root.rotation);
      down(t);
      fly([-0.5 + 0.35 * sin(t * 1.3), 0.1, 0.7]);
      // They bend over it, until the light goes again.
      const alarm = smooth(span(t, 4.15, 4.4));
      if (t > lands + 0.3) hero.view.watch(alarm > 0.5 ? null : new THREE.Vector3(-1.2, 0, 1.4));
      hero.tip.x = 0.13 * smooth(span(t, lands + 0.3, lands + 0.7)) - 0.3 * alarm;
      for (const { a, x, z, at, stop } of come) {
        const c = out(span(t, at - 1.5, at));
        a.at.set(x + Math.sign(x) * 1.5 * (1 - c), 0, z - 3.6 * (1 - c));
        stop(t);
        if (t > at) a.tip.x = 0.13 - 0.3 * alarm;
      }
      film.embers(0.12);
      this.dolly(smooth(t / 4.8), [[-0.75, 1.5, 4.9], [-0.35, 0.95, 3.7]], [[0.15, 1.2, 0], [0.3, 0.66, 0]], 36);
      const sun = film.sun(-13, 7.5, 2.8, 30, [9, 9]);
      film.glint(0, sun, 80, '#ffb566', 0.12);
      const { look } = film;
      look.white = 1 - smooth(span(t, 0, this.flashes ? 0.9 : 1.4));
      look.shafts = [0.06, ...film.spot(sun)];
      look.glow = 0.045;
      const night = smooth(span(t, 3.85, 4.6));
      look.dusk = [0, 1, mix(-0.35, 1.4, night)];
      look.black = smooth(span(t, 4.5, 4.8));
      film.focus(mix(f.root.position.distanceTo(film.camera.position), 5.4, 0.35 * smooth(span(t, 3, 3.8))), 0.008);
    };
  }

  /** There were more of them. */
  private others() {
    const film = this.film!;
    film.field('haze');
    return ([['sinnar', -13, -0.4, -27, 0.3, 5.2], ['panopticam', 13, -6.6, -28, -0.3, 6.2], ['durzt', 0, -0.4, -33, 0, 6.2]] as const).map(([id, x, y, z, yaw, size]) => {
      const a = this.actor(id, [x, y, z], yaw, size);
      a.pace = 0.3;
      return a;
    });
  }

  /** The eye of one of them, and the beam it searches the ground with. */
  private search(a: Actor, i: number, since: number, to: THREE.Vector3) {
    const film = this.film!;
    const on = since > 0 ? 0.8 + 0.2 * sin(since * 7) : 0;
    const p = a.lens;
    p.z += 1.2;
    const flare = since > 0 ? 1 + 2 * Math.exp(-since * 6) : 0;
    film.glint(i * 2, p, 7 * flare, RED, on * 0.55);
    film.glint(i * 2 + 1, p, 1.5 * flare, '#ff8a70', on * 4.5);
    film.streak(6 + i, p, 26, '#ff4a34', since > 0 ? 0.08 + 0.9 * Math.exp(-since * 2.6) : 0);
    const reach = smooth(span(since, 0, 0.35));
    film.beam(i, p, to, 2.7, '#ff3a26', on * 0.3 * reach, 0.12, 1);
    film.pool(i, to.x, to.z, 9, 5, '#ff4a30', on * 0.3 * reach);
  }

  private three(): Step {
    const film = this.film!;
    const from = startOf('three');
    const all = this.others();
    const wake = BEATS.eyes.map((at) => this.once(at - from, () => film.jolt(0.45)));
    return (t) => {
      film.embers(0.9);
      all.forEach((a, i) => {
        wake[i](t);
        // Looking for whoever took the picture.
        const find = smooth(span(t, 2.6, 3.9));
        this.search(a, i, t - (BEATS.eyes[i] - from), new THREE.Vector3(mix(a.at.x * 0.7 + 2 * sin(t * 1.3 + i * 2), a.at.x * 0.08, find), 0, mix(-6, 3, smooth(span(t, 2.4, 4)))));
      });
      const k = t / 4;
      this.dolly(k * k, [[0, 0.5, 11], [0, 0.8, 8]], [[0, 6.4, -24], [0, 7, -24]], 48);
      film.look.black = 1 - smooth(span(t, 0, 0.6));
      film.focus(38, 0.012);
    };
  }

  /** Side by side. The finder looks for its subject, finds it, and that is the last there is to see. */
  private lock(): Step {
    const film = this.film!;
    const from = startOf('lock');
    const giants = this.others();
    film.light('line');
    const [sharp, last] = [BEATS.sharp - from, BEATS.last - from];
    const hero = this.actor(HERO, [0, 0, 4.4], AWAY);
    const fly = this.straps(hero, [0.5, 3, 2.6]);
    const line = ([[ELDER, -1.5, 4.8], ['alfa7', 1.55, 4.8], ['eoz5dee', -3, 5.2], ['x100vee', 3, 5.2], ['eff3', -4.5, 5.6], ['seeem500', 4.5, 5.6], ['vrapture', -6.1, 6], ['sxseventea', 5.9, 6]] as const).map(([id, x, z], i) => {
      const a = this.actor(id, [x, 0, z], AWAY);
      a.run();
      const at = 0.45 + i * 0.13;
      return { a, x, z, at, stop: this.once(at, () => { a.run(false); a.view.hit(0.6); this.dust(a.at, 3, 0.7); }) };
    });
    const beep = this.once(sharp, () => film.jolt(0.06));
    return (t) => {
      const here = 6 + t;
      giants.forEach((a, i) => this.search(a, i, here, new THREE.Vector3(a.at.x * 0.1 * (1 - span(t, 0, 1)), 0, 2.5)));
      for (const { a, x, z, at, stop } of line) {
        const k = out(span(t, at - 0.7, at));
        a.at.set(x + Math.sign(x) * 2.6 * (1 - k), 0, z + 2.4 * (1 - k));
        a.tip.x = -0.16 * (1 - k) - 0.07 * smooth(span(t, sharp, sharp + 0.2));
        stop(t);
      }
      hero.tip.x = -0.09 * smooth(span(t, sharp, sharp + 0.2));
      beep(t);
      film.embers(0.9);
      film.centre(0, 0, 4);
      const { look } = film;
      const k = smooth(t / 3.2);
      this.dolly(k, [[0, 0.42, 9.9], [0, 0.55, 9]], [[0, 4.6, -20], [0, 5.2, -20]], [48, 46]);
      // It hunts, as they do: too far, too near, and there.
      const hunt = t < sharp ? 0.75 * abs(cos(span(t, 1.05, sharp) * PI * 2.5)) * span(t, 0.95, 1.15) : 0;
      film.focus(mix(36, 1.6, hunt), mix(0.004, 0.012, hunt));
      look.black = t >= last ? 1 : 0;
      // From one to the next.
      const spots = [giants[0], giants[1], giants[2]].map((a) => film.spot(a.lens));
      const [a, b] = [smooth(span(t, 1.4, 1.62)), smooth(span(t, 1.95, 2.15))];
      const x = mix(mix(spots[0][0], spots[1][0], a), spots[2][0], b);
      const y = mix(mix(spots[0][1], spots[1][1], a), spots[2][1], b);
      const found = t >= sharp;
      const size = found ? 0.34 + 0.04 * Math.exp(-(t - sharp) * 14) : 0.41 + 0.03 * sin(t * 11);
      this.layer!.focus(t > 0.95 && t < last ? [x, y] : null, size, found);
      fly([0.5 + 0.7 * sin(t * 1.6), 3, 2.6]);
    };
  }
}
