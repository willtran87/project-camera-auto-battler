import * as THREE from 'three';
import type { SetId } from '../data/choices';
import { SCORES } from '../scores';
import type { Figure, ModelBatch } from './batch';
import type { FxLayer } from './fx';

const { sin, cos, PI, abs, min, max } = Math;
const chance = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (t: number) => t * t * (3 - 2 * t);
/** The ground around the paper is a little lower than the paper itself. */
const GROUND = -0.06;

/** Moves an actor along. */
type Step = (dt: number) => void;

interface Stop {
  x: number;
  z: number;
  /** Seconds to stay there, and what to do in the meantime: `t` runs from 0 to 1. */
  wait?: number;
  act?: (t: number) => void;
  /** Look towards this point while waiting. */
  face?: [number, number];
  /** Don't set off towards here until this says so. */
  when?: () => boolean;
  /** Be there at once. */
  jump?: boolean;
}

/** Somebody going from place to place, over and over. */
class Walker {
  private i = 0;
  private waited = 0;
  private yaw = 0;
  stride = 0;
  moving = false;

  constructor(readonly o: THREE.Object3D, private readonly stops: readonly Stop[], private readonly speed: number, private readonly ground: (x: number, z: number) => number = () => GROUND) {
    this.arrive(stops[0]);
  }

  private arrive(s: Stop) {
    this.o.position.set(s.x, this.ground(s.x, s.z), s.z);
  }

  private turn(goal: number, dt: number) {
    const d = goal - this.yaw;
    this.yaw += Math.atan2(sin(d), cos(d)) * min(1, dt * 7);
    this.o.rotation.y = this.yaw;
  }

  step(dt: number) {
    const s = this.stops[this.i];
    const p = this.o.position;
    const [dx, dz] = [s.x - p.x, s.z - p.z];
    const left = Math.hypot(dx, dz);
    this.moving = false;
    if (left > 0.01 && !s.jump) {
      if (s.when && !s.when() && this.waited === 0 && this.o.userData.held !== false) return;
      this.o.userData.held = false;
      this.moving = true;
      const go = min(left, this.speed * dt);
      this.stride += go;
      const [x, z] = [p.x + (dx / left) * go, p.z + (dz / left) * go];
      p.set(x, p.y + (this.ground(x, z) - p.y) * min(1, dt * 12), z);
      return this.turn(Math.atan2(dx, dz), dt);
    }
    if (s.jump) this.arrive(s);
    this.waited += dt;
    const long = s.wait ?? 0;
    if (s.face) this.turn(Math.atan2(s.face[0] - p.x, s.face[1] - p.z), dt);
    if (long) s.act?.(min(1, this.waited / long));
    if (this.waited < long) return;
    this.waited = 0;
    this.o.userData.held = undefined;
    this.i = (this.i + 1) % this.stops.length;
  }
}

/** Swing two legs while walking, and bring them back together afterwards. */
const swing = (w: Walker, legs: THREE.Object3D[], pace: number, reach: number, dt: number) =>
  legs.forEach((l, i) => {
    const goal = w.moving ? sin(w.stride * pace + i * PI) * reach : 0;
    l.rotation.x += (goal - l.rotation.x) * min(1, dt * 18);
  });

/**
 * What goes on around the table while nobody is looking: traffic and sightseers in the street, waves
 * and a crab on the beach, someone out for a walk on the moon, a cat in the studio, a front row that
 * knows all the words, an elephant with a thirst. All of them are
 * modelled in Blender by blender/build_life.py. Turned off for anyone who prefers less motion.
 */
export class Life {
  private figures: Figure[] = [];
  private steps: Step[] = [];
  private scared: ((loud: number) => void)[] = [];
  private place: string | null = null;

  constructor(private readonly batch: ModelBatch, private readonly fx: FxLayer) {}

  get count() {
    return this.figures.length;
  }

  /** Whose turn it is. `low` for the group portraits, where the viewer is down by the table. */
  show(set: SetId | null, low: boolean) {
    const key = set && `${set}${low ? ' low' : ''}`;
    if (key === this.place) return;
    const ids = { studio: ['move_cat', 'move_plane'], street: ['move_taxi', 'move_van', 'move_tourist', 'move_tourist2', 'move_pigeon'], beach: ['move_wave', 'move_gull', 'move_crab', 'move_boat'], moon: ['move_astro', 'move_ufo', 'move_sat', 'move_dust'],
      concert: ['move_fan', 'move_fan2', 'move_surfer', 'move_ball'], safari: ['move_elephant', 'move_meerkat', 'move_burrow', 'move_vulture'] };
    // Not everything may have been downloaded yet. Ask again next time.
    if (set && !ids[set].every((id) => this.batch.has(id))) return;
    this.clear();
    this.place = key;
    if (!set) return;
    this[set](low);
    this.update(0);
  }

  clear() {
    for (const f of this.figures) f.dispose();
    this.figures = [];
    this.steps = [];
    this.scared = [];
    this.place = null;
  }

  update(dt: number) {
    for (const s of this.steps) s(dt);
    for (const f of this.figures) f.sync(f.root.visible);
  }

  /** Something loud happened on the table. */
  startle(loud: number) {
    for (const s of this.scared) s(loud);
  }

  private spawn(id: string) {
    const f = this.batch.spawn(id);
    this.figures.push(f);
    return f;
  }

  // ---------------------------------------------------------- the studio

  private studio(low: boolean) {
    const cat = this.spawn('move_cat');
    const { Head, Tail, LegsAL, LegsAR, LegsBL, LegsBR } = cat.nodes;
    cat.root.scale.setScalar(1.15);
    const z = low ? -2.6 : -4.62;
    let t = 0;
    const look = (k: number) => {
      // Sits down, has a look at whoever is watching, and gets up again.
      const down = smooth(min(1, k * 7, (1 - k) * 7));
      cat.root.rotation.x = -0.34 * down;
      Head.rotation.set(0.3 * down, sin(k * 17) * 0.55 * down, 0);
      for (const l of [LegsBL, LegsBR]) l.rotation.x = -0.9 * down;
      for (const l of [LegsAL, LegsAR]) l.rotation.x = 0.3 * down;
    };
    cat.root.rotation.order = 'YXZ';
    const w = new Walker(cat.root, [
      { x: -15, z, jump: true, wait: chance(3, 9) }, { x: -3.4, z, wait: 5, face: [0, 12], act: look }, { x: 4.6, z, wait: 4, face: [0, 12], act: look }, { x: 15, z, wait: chance(14, 24) },
      { x: 2.2, z, wait: 6, face: [0, 12], act: look }, { x: -15, z, wait: chance(14, 24) },
    ], 1.5, (x) => (abs(x) < 8.7 ? 0 : GROUND));
    this.steps.push((dt) => {
      t += dt;
      w.step(dt);
      Tail.rotation.set(sin(t * 1.3) * 0.16, 0, sin(t * 2.1) * 0.34);
      if (!w.moving) return;
      cat.root.rotation.x = 0;
      Head.rotation.set(sin(w.stride * 9) * 0.06, 0, 0);
      swing(w, [LegsAL, LegsAR], 9, 0.55, dt);
      swing(w, [LegsBR, LegsBL], 9, 0.55, dt);
    });
    if (!low) this.crossing('move_plane', { size: 1, every: [12, 26], speed: 5.4, from: [-13, 1.5, -4.9], way: 1, path: (o, x) => {
      o.position.y = 1.25 + sin(x * 0.45) * 0.45;
      o.rotation.set(-cos(x * 0.45) * 0.24, PI / 2, sin(x * 0.7) * 0.4, 'YXZ');
    } });
  }

  /** Something that crosses from one side to the other every now and then. */
  private crossing(id: string, { size, every, speed, from, way, path }: { size: number; every: [number, number]; speed: number; from: [number, number, number]; way: 1 | -1; path: (o: THREE.Object3D, x: number, t: number) => void }) {
    const f = this.spawn(id);
    let wait = chance(every[0] * 0.3, every[0]);
    let t = 0;
    f.root.scale.setScalar(size);
    f.root.visible = false;
    this.steps.push((dt) => {
      if ((wait -= dt) > 0) return;
      const o = f.root;
      if (!o.visible) o.position.set(...from);
      o.visible = true;
      t += dt;
      o.position.x += way * speed * dt;
      path(o, o.position.x, t);
      if (o.position.x * way < abs(from[0])) return;
      o.visible = false;
      wait = chance(...every);
    });
    return f;
  }

  // ---------------------------------------------------------- the street

  private street() {
    // One lane of traffic. The other one has a taxi parked in it.
    let walking = false;
    const cars = ['move_taxi', 'move_van', 'move_taxi'].map((id, i) => {
      const f = this.spawn(id);
      f.root.position.set(18 + i * 15, GROUND, -8.3);
      f.root.rotation.y = PI;
      return { o: f.root, v: 4.2 };
    });
    this.steps.push((dt) => {
      for (const c of cars) {
        const { x } = c.o.position;
        // Stop for people on the crossing, and for the car in front.
        const ahead = min(...cars.map((d) => (d !== c && d.o.position.x < x ? x - d.o.position.x - 3.6 : 99)), walking && x > 2.6 ? x - 3.9 : 99);
        const goal = max(0, min(4.4, ahead * 1.6));
        c.v += (goal - c.v) * min(1, dt * 4);
        c.o.position.x -= c.v * dt;
        // The nose dips when it brakes.
        c.o.rotation.z = (c.v - goal) * 0.012;
        if (c.o.position.x < -26) c.o.position.x = max(26, ...cars.map((d) => d.o.position.x + chance(8, 18)));
      }
    });
    const clear = () => cars.every((c) => c.o.position.x < -1.2 || c.o.position.x > 8.5 || c.v < 0.2);
    const person = (id: string, stops: (photo: Stop['act']) => Stop[], ground: (x: number, z: number) => number) => {
      const f = this.spawn(id);
      const { LegL, LegR, Arm } = f.nodes;
      f.root.scale.setScalar(0.92);
      let fired = false;
      const at = new THREE.Vector3();
      const photo = (k: number) => {
        Arm.rotation.x = -0.75 * smooth(min(1, k * 6, (1 - k) * 6));
        if (k < 0.3) fired = false;
        if (k > 0.55 && !fired) {
          fired = true;
          this.fx.pop(f.root.localToWorld(at.set(0.07, 1.3, 0.42)), 0.95, '#ffffff', 0.26);
        }
      };
      const w = new Walker(f.root, stops(photo), 1.25, ground);
      this.steps.push((dt) => {
        w.step(dt);
        swing(w, [LegL, LegR], 6.5, 0.6, dt);
        f.root.rotation.z = w.moving ? sin(w.stride * 6.5) * 0.04 : 0;
      });
      return f.root;
    };
    const kerb = (_: number, z: number) => (z > -9 && z < -5.95 ? -0.05 : 0.01);
    const across = person('move_tourist', (act) => [
      { x: -15, z: -9.12, jump: true, wait: chance(0, 3) }, { x: -2.6, z: -9.12, wait: 2.6, face: [0, 0], act }, { x: 0.9, z: -9.12, wait: 0.6 }, { x: 0.9, z: -6.1, wait: 3.6, face: [0, 0], act, when: clear },
      { x: 0.9, z: -9.12, when: clear }, { x: 15, z: -9.12, wait: chance(5, 12) },
    ], kerb);
    this.steps.push(() => (walking = across.position.z > -8.95 && across.position.z < -7.2));
    person('move_tourist2', (act) => [
      { x: -9.17, z: -4.9, wait: 3, face: [0, 0], act }, { x: -9.17, z: 2.6, wait: 4, face: [0, 0], act }, { x: -9.17, z: -1.4, wait: 3, face: [0, 0], act }, { x: -9.17, z: 2.9, wait: 5 },
    ], () => 0);
    // Pigeons peck about until something goes bang, then move to another spot.
    const spots: [number, number][] = [[9.25, -4.4], [9.7, -5.0], [9.3, -2.5], [-10.4, -4.9], [-10.3, -3.6], [10.2, -4.2], [-10.1, -2.4]];
    const taken = new Set<number>();
    const free = () => { const f = spots.map((_, i) => i).filter((i) => !taken.has(i)); return f[Math.floor(Math.random() * f.length)]; };
    for (let n = 0; n < 4; n++) {
      const f = this.spawn('move_pigeon');
      const { Head, WingL, WingR } = f.nodes;
      const o = f.root;
      let home = free();
      taken.add(home);
      const from = new THREE.Vector3(spots[home][0], 0, spots[home][1]);
      const to = from.clone();
      let flight = 1;
      let t = chance(0, 9);
      o.position.copy(from);
      o.rotation.y = chance(0, 6);
      this.scared.push((loud) => {
        if (flight < 1 || Math.random() > loud * 1.3) return;
        const next = free();
        taken.delete(home);
        taken.add((home = next));
        from.copy(o.position);
        to.set(spots[home][0], 0, spots[home][1]);
        flight = -chance(0, 0.15);
      });
      this.steps.push((dt) => {
        t += dt;
        if (flight < 1) {
          flight = min(1, flight + dt / 1.7);
          const k = max(0, flight);
          o.position.lerpVectors(from, to, smooth(k));
          // Round the back of the set, not over the board.
          o.position.z -= sin(PI * k) * (from.x * to.x < 0 ? 4.5 : 1);
          o.position.y = sin(PI * k) * 1.9;
          if (from.distanceTo(to) > 0.1) o.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
          const flap = flight < 1 ? sin(t * 42) * 0.9 : 0;
          WingL.rotation.z = flap;
          WingR.rotation.z = -flap;
          Head.rotation.x = 0;
          return;
        }
        // Folded wings lie against the body.
        WingL.rotation.z = -1.25;
        WingR.rotation.z = 1.25;
        const beat = (t * 0.5 + n * 0.37) % 1;
        Head.rotation.x = beat < 0.45 ? abs(sin(beat * 28)) * 1.15 : 0;
        if (beat > 0.93) o.rotation.y += dt * 9 * (n % 2 ? 1 : -1);
      });
    }
  }

  // ---------------------------------------------------------- the beach

  private beach() {
    let t = 0;
    const waves = [0, 0.5].map((phase) => ({ phase, o: this.spawn('move_wave').root }));
    this.steps.push((dt) => {
      t += dt;
      for (const { phase, o } of waves) {
        // In quickly, out slowly, sinking away under the next one.
        const k = (t / 7.5 + phase) % 1;
        const inn = k < 0.42 ? smooth(k / 0.42) : 1 - smooth((k - 0.42) / 0.58);
        o.position.set(phase * 1.7 - 0.8, -0.055 + 0.03 * min(1, inn * 3), -(8.45 - 1.12 * inn));
      }
    });
    for (let i = 0; i < 2; i++) {
      const g = this.spawn('move_gull');
      const { WingL, WingR } = g.nodes;
      let a = i * 2.4;
      this.steps.push((dt) => {
        a += dt * (i ? -0.42 : 0.34);
        const r = 3.6 + i * 1.6;
        g.root.position.set((i ? 4 : -4) + cos(a) * r * 1.5, 1.5 + i * 0.5 + sin(a * 2.3) * 0.35, -9.2 + sin(a) * 1.9);
        g.root.rotation.set(0, Math.atan2(-sin(a) * r * 1.5, cos(a) * 1.9) + (i ? PI : 0), i ? 0.25 : -0.25, 'YXZ');
        // A few flaps, then a glide.
        const flap = sin(a * 5) > 0.1 ? sin(t * 11 + i) * 0.55 : 0.12;
        WingL.rotation.z = flap;
        WingR.rotation.z = -flap;
      });
    }
    const crab = this.spawn('move_crab');
    const { LegsA, LegsB } = crab.nodes;
    let [x, goal, rest] = [-4.5, 3, 0];
    crab.root.position.set(x, GROUND, -6.42);
    this.scared.push((loud) => { if (loud > 0.3) [goal, rest] = [x > 0 ? -6 : 5.6, 0]; });
    this.steps.push((dt) => {
      const o = crab.root;
      if ((rest -= dt) > 0) {
        o.position.y = GROUND + abs(sin(t * 3)) * 0.02;
        return;
      }
      const d = goal - x;
      x += Math.sign(d) * min(abs(d), dt * 1.9);
      o.position.x = x;
      LegsA.rotation.z = sin(t * 26) * 0.16;
      LegsB.rotation.z = -sin(t * 26) * 0.16;
      o.rotation.y = sin(t * 9) * 0.06;
      if (abs(d) < 0.02) [goal, rest] = [chance(-6, 5.6), chance(0.8, 3.5)];
    });
    this.crossing('move_boat', { size: 0.95, every: [6, 14], speed: 0.55, from: [-19, -0.02, -10.3], way: 1, path: (o, _, s) => {
      o.position.y = -0.03 + sin(s * 1.6) * 0.035;
      o.rotation.set(sin(s * 1.1) * 0.05, 0, sin(s * 1.6 + 1) * 0.05);
    } });
  }

  // ---------------------------------------------------------- the moon

  private moon() {
    const astro = this.spawn('move_astro');
    const { LegL, LegR, ArmL, ArmR } = astro.nodes;
    const puffs = Array.from({ length: 3 }, () => ({ f: this.spawn('move_dust'), t: 1 }));
    let next = 0;
    let t = 0;
    const o = astro.root;
    let [x, way, hop, rest] = [-13, 1, 0, 0];
    this.steps.push((dt) => {
      t += dt;
      for (const p of puffs) {
        p.t = min(1, p.t + dt / 1.5);
        p.f.root.visible = p.t < 1;
        p.f.root.scale.setScalar(max(0.001, (0.5 + p.t * 1.5) * min(1, (1 - p.t) * 3)));
      }
      if (rest > 0) {
        // Waves at the cameras.
        rest -= dt;
        const k = smooth(min(1, rest * 2, (3 - rest) * 2));
        ArmL.rotation.z = (2.3 + sin(t * 9) * 0.35) * k;
        o.rotation.y += (-o.rotation.y) * min(1, dt * 5);
        o.position.y = GROUND;
        if (rest <= 0) x += way * 0.01;
        return;
      }
      const before = hop;
      hop += dt / 1.7;
      if (hop >= 1) {
        hop -= 1;
        const p = puffs[next++ % puffs.length];
        p.t = 0;
        p.f.root.position.set(x, GROUND, -6.6);
        if (x * way < 0.6 && (x + way * 1.5) * way > 0.6) rest = 3;
      }
      if (before < hop || rest <= 0) x += way * 0.95 * dt;
      if (abs(x) > 14.5) way = -Math.sign(x);
      const up = 4 * hop * (1 - hop);
      o.position.set(x, GROUND + up * 0.75, -6.6);
      const goal = (way * PI) / 2;
      o.rotation.y += (goal - o.rotation.y) * min(1, dt * 4);
      LegL.rotation.x = -up * 0.7;
      LegR.rotation.x = up * 0.5;
      ArmL.rotation.z = up * 0.9;
      ArmR.rotation.z = -up * 0.9;
    });
    const ufo = this.crossing('move_ufo', { size: 1.25, every: [14, 30], speed: 4.6, from: [16, 1.9, -9.4], way: -1, path: (u, ux, s) => {
      // Slows down in the middle for a better look.
      u.position.x += 0.062 * max(0, 1 - abs(ux) / 4);
      u.position.y = 1.7 + sin(s * 2.2) * 0.25;
      u.rotation.set(0.12, 0, sin(s * 1.7) * 0.12);
    } });
    this.steps.push((dt) => void (ufo.nodes.Lamps.rotation.y += dt * 2.4));
    this.crossing('move_sat', { size: 1, every: [10, 20], speed: 0.8, from: [-17, 5.6, -11.5], way: 1, path: (s, _, k) => s.rotation.set(0.5, k * 0.25, 0.3) });
  }

  // ---------------------------------------------------------- the concert

  private concert() {
    const beat = SCORES.concert.battle.bpm / 60;
    let t = 0;
    /** Seconds of going wild left, and where the crowd surfer is just now. */
    let wild = 0;
    let over = 99;
    this.scared.push((loud) => { if (loud > 0.2) wild = max(wild, 1.2 + loud * 2); });
    this.steps.push((dt) => {
      t += dt;
      wild = max(0, wild - dt);
    });
    for (let i = 0; i < 11; i++) {
      const f = this.spawn(i % 3 === 1 ? 'move_fan2' : 'move_fan');
      const x = -6.6 + i * 1.32 + sin(i * 5) * 0.16;
      const z = -7.95 - (i % 2) * 0.42;
      const [size, late] = [0.9 + (i * 0.37 % 1) * 0.16, (i * 0.61) % 1];
      let up = 0;
      f.root.scale.setScalar(size);
      this.steps.push((dt) => {
        // Arms in the air for the good bits, for a loud noise, and for anyone passing overhead.
        const keen = wild > 0 || abs(over - x) < 1.5 || sin(t * 0.35 + i * 1.9) > 0.15;
        up += ((keen ? 1 : 0) - up) * min(1, dt * 6);
        const hop = abs(sin((t * beat + late * 0.12) * PI));
        f.root.position.set(x, GROUND + hop * (0.05 + 0.15 * up + (wild > 0 ? 0.12 : 0)), z);
        f.root.rotation.set(0, sin(t * 0.8 + i) * 0.12, sin(t * beat * PI * 0.5 + i * 0.7) * 0.07);
        f.nodes.Arms.rotation.x = 2.7 * (1 - up) + sin(t * beat * PI) * 0.14 * up;
      });
    }
    const surfer = this.crossing('move_surfer', { size: 1, every: [9, 22], speed: 0.85, from: [-10.5, 1.5, -8.2], way: 1, path: (o, x, s) => {
      over = x;
      o.position.y = 1.52 + sin(s * 4.2) * 0.09;
      o.rotation.set(sin(s * 1.9) * 0.16, sin(s * 0.7) * 0.2, sin(s * 3.1) * 0.08);
    } });
    this.steps.push(() => {
      surfer.nodes.Arm.rotation.z = sin(t * 7) * 0.4;
      if (!surfer.root.visible) over = 99;
    });
    this.crossing('move_ball', { size: 1, every: [12, 28], speed: 1.9, from: [11, 2.2, -8.6], way: -1, path: (o, _, s) => {
      o.position.y = 2.05 + abs(sin(s * 1.9)) * 1.25;
      o.rotation.set(s * 1.4, s * 0.8, s * 2.1);
    } });
  }

  // ---------------------------------------------------------- the safari

  private safari() {
    let t = 0;
    this.steps.push((dt) => void (t += dt));
    const big = this.spawn('move_elephant');
    const { LegsAL, LegsAR, LegsBL, LegsBR, Tail, Head, EarL, EarR, Trunk } = big.nodes;
    big.root.scale.setScalar(0.86);
    const [headZ, trunkZ] = [Head.position.clone(), Trunk.position.clone()];
    let drink = 0;
    const hole: [number, number] = [2.6, -9.6];
    const w = new Walker(big.root, [
      { x: -17, z: -7.15, jump: true, wait: chance(2, 7) }, { x: -3.2, z: -7.15, wait: 3.4, face: [0, 6] }, { x: 1.5, z: -7.2, wait: 9, face: hole, act: (k) => (drink = smooth(min(1, k * 6, (1 - k) * 6))) },
      { x: -17, z: -7.15, wait: chance(16, 30) },
    ], 0.85);
    this.steps.push((dt) => {
      w.step(dt);
      swing(w, [LegsAL, LegsAR], 3.1, 0.34, dt);
      swing(w, [LegsBL, LegsBR], 3.1, 0.34, dt);
      const nod = w.moving ? sin(w.stride * 6.2) * 0.05 : sin(t * 0.9) * 0.03;
      Head.rotation.x = nod + drink * 0.24;
      Head.position.copy(headZ).setY(headZ.y - drink * 0.16);
      Trunk.position.copy(trunkZ).setY(trunkZ.y - drink * 0.24);
      // Down for a drink and up for a shower, by turns.
      Trunk.rotation.x = nod * 2 + sin(t * 1.3) * 0.1 - drink * (0.35 + 1.5 * max(0, sin(t * 1.05)) ** 2);
      EarL.rotation.y = -max(0, sin(t * 1.9)) * 0.55;
      EarR.rotation.y = max(0, sin(t * 1.9)) * 0.55;
      Tail.rotation.z = sin(t * 2.6) * 0.35;
      if (w.moving) drink = 0;
    });
    // Lookouts. Whatever happens, one of them always sees it first.
    for (const [i, [x, z]] of ([[-9.35, -4.7], [9.1, -5.5], [-9.4, 1.7], [9.5, 0.6]] as const).entries()) {
      const home = this.spawn('move_burrow').root;
      home.position.set(x, GROUND, z);
      const f = this.spawn('move_meerkat');
      let [up, goal, next] = [0, 0, chance(0.5, 4)];
      f.root.position.set(x, -1, z);
      f.root.rotation.y = -Math.sign(x) * 0.5;
      this.scared.push((loud) => { if (Math.random() < loud * 1.6) [goal, next] = [0, chance(1.5, 4)]; });
      this.steps.push((dt) => {
        if ((next -= dt) < 0) [goal, next] = goal ? [0, chance(2, 5)] : [1, chance(5, 13)];
        // Gone in a flash, back with caution.
        up += Math.sign(goal - up) * min(abs(goal - up), dt * (goal ? 1.7 : 6));
        f.root.visible = up > 0.02;
        f.root.position.y = GROUND - 0.8 * (1 - smooth(up));
        f.nodes.Head.rotation.y = Math.round(sin(t * 0.7 + i * 2)) * 0.7 + sin(t * 0.7 + i * 2) * 0.2;
      });
    }
    for (let i = 0; i < 2; i++) {
      const g = this.spawn('move_vulture');
      const { WingL, WingR } = g.nodes;
      let a = i * 2.7;
      this.steps.push((dt) => {
        a += dt * 0.26;
        const r = 2.9 + i * 1.5;
        g.root.position.set(-1.5 + cos(a) * r * 1.6, 3.1 + i * 0.6 + sin(a * 2) * 0.2, -9 + sin(a) * r * 0.5);
        g.root.rotation.set(0, Math.atan2(-sin(a) * r * 1.6, cos(a) * r * 0.5), -0.3, 'YXZ');
        const flap = sin(a * 3) > 0.86 ? sin(t * 8) * 0.4 : 0.16;
        WingL.rotation.z = flap;
        WingR.rotation.z = -flap;
      });
    }
  }
}
