import * as THREE from 'three';
import { unitDef } from '../data/units';
import { bodyOf, heightOf, lensOf } from './assets';
import type { Figure, ModelBatch } from './batch';
import { Gear, finishOf } from './gear';
import type { Looks } from './gear';
import { ATTACKS, FALL, FALLS, FOLLOW, still } from './moves';
import type { Kind } from './moves';

const STAR_SCALE = [0.96, 1.07, 1.2];

/** Small things cameras do when nobody asks them to. */
type Quirk = 'look' | 'hop' | 'shake' | 'nod' | 'stretch' | 'spin' | 'tap' | 'tilt';
const QUIRKS: Record<string, Quirk[]> = {
  slr: ['nod', 'look', 'stretch'], mirrorless: ['look', 'tilt'], compact: ['hop', 'stretch', 'tilt'], rangefinder: ['tilt', 'look'], medium: ['nod', 'stretch'],
  instant: ['shake', 'hop'], action: ['spin', 'hop', 'shake'], cinema: ['look', 'nod'], drone: ['spin', 'tilt'], toy: ['hop', 'shake', 'tap'], webcam: ['look', 'tilt', 'nod'],
};
const QUIRK_TIME: Record<Quirk, number> = { look: 1.8, hop: 0.7, shake: 0.6, nod: 0.9, stretch: 1.1, spin: 0.7, tap: 1.4, tilt: 1.5 };
const ease = (t: number) => 1 - (1 - t) ** 3;

interface Travel {
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  arc: number;
  walk: boolean;
  fall?: boolean;
}

/** One camera on the table: its model plus all of its procedural animation. */
export class UnitView {
  readonly root = new THREE.Object3D();
  readonly muzzle = new THREE.Vector3(0, 0.6, 0.6);
  readonly height: number;
  private readonly pose: THREE.Object3D;
  readonly figure: Figure;
  private readonly body: THREE.Object3D;
  private readonly legs: THREE.Object3D[];
  private readonly bodyY: number;
  private readonly phase = Math.random() * 10;
  private travel: Travel | null = null;
  private yaw = 0;
  private yawGoal = 0;
  private scale = 1;
  private scaleGoal = 1;
  private stride = 0;
  /** The attack under way: from 0 to 1 while taking aim, then to 2 while following through. */
  private act = { t: 2, windup: 0.2, far: false };
  private pulse = 0;
  private squash = 0;
  private stunLeft = 0;
  private floating = false;
  private lift = 0;
  private cheering = false;
  private dying = -1;
  dead = false;
  held = false;
  private star = 0;
  private grown = 1;
  /** Share of health lost, for limping. */
  hurt = 0;
  /** Drones hang in the air. */
  private readonly flies: boolean;
  private readonly props: THREE.Object3D[] = [];
  /** A slide projector's tray, which moves on by one slide at a time. */
  private readonly tray: THREE.Object3D | undefined;
  private trayGoal = 0;
  private readonly big: number;
  private readonly gear: Gear;
  /** Gold parts, for cameras of two stars and up. */
  private gold: Figure[] = [];
  /** What kind of camera it is, which decides how it attacks and how it goes down. */
  readonly kind: Kind;
  private readonly tricks: Quirk[];
  private quirk: Quirk | null = null;
  private quirkT = 0;
  private nextQuirk = 2 + Math.random() * 7;
  /** Knocked back by something heavy: where to, how far it still is from recovering, and how fast that goes. */
  private readonly shoved = { x: 0, z: 0, k: 0 };
  private glance = 0;
  private glanceGoal = 0;

  constructor(readonly id: string, private readonly batch: ModelBatch, star: number, private readonly looks?: Looks) {
    this.figure = batch.spawn(id);
    this.pose = this.figure.root;
    // Turn first, then tip over in whatever direction that is.
    this.pose.rotation.order = 'YXZ';
    const { Body, LegL, LegR, Muzzle } = this.figure.nodes;
    this.body = Body;
    this.legs = [LegL, LegR];
    this.bodyY = Body.position.y;
    if (Muzzle) this.muzzle.copy(Muzzle.position);
    this.height = heightOf(id);
    const { classes, big = 1 } = unitDef(id);
    this.big = big;
    this.kind = classes[0] ?? 'other';
    this.flies = classes.includes('drone');
    this.tricks = classes.length ? classes.flatMap((c) => QUIRKS[c]) : ['shake', 'hop'];
    for (let i = 1; i <= 4; i++) if (this.figure.nodes[`Prop${i}`]) this.props.push(this.figure.nodes[`Prop${i}`]);
    this.tray = this.figure.nodes.Tray;
    this.root.add(this.pose);
    this.gear = new Gear(id, batch, Body);
    this.gear.wear([], looks);
    if (looks) this.figure.tint(new THREE.Color(finishOf(looks, id)));
    this.setStar(star, true);
  }

  /** Take the camera off the table and free its place in the batch. */
  dispose() {
    this.gear.dispose();
    for (const g of this.gold) g.dispose();
    this.figure.dispose();
  }

  /** Gold boots and a gold lens ring at two stars, wings made of film as well at three. */
  private gild(star: number) {
    for (const g of this.gold) {
      g.root.removeFromParent();
      g.dispose();
    }
    this.gold = [];
    const put = (model: string, on: THREE.Object3D, place: (o: THREE.Object3D) => void = () => {}) => {
      if (!this.batch.has(model)) return;
      const f = this.batch.spawn(model);
      place(f.root);
      on.add(f.root);
      this.gold.push(f);
    };
    if (star < 2) return;
    for (const l of this.legs) put('star_boot', l);
    const [x, y, z, r] = lensOf(this.id);
    put('star_ring', this.body, (o) => {
      o.position.set(x, y, z - r * 0.06);
      o.scale.setScalar(r);
    });
    if (star < 3) return;
    const [left, right, , top, back] = bodyOf(this.id).box;
    for (const s of [1, -1]) {
      put('star_wing', this.body, (o) => {
        o.position.set((s > 0 ? Math.min(right, 0.62) : Math.max(left, -0.62)) * 0.62, top * 0.55, Math.max(back, -0.5) - 0.02);
        // The same wing for both sides, seen from behind on the other.
        o.rotation.y = s > 0 ? 0 : Math.PI;
      });
    }
  }

  /** Put on its kit. */
  wear(items: readonly string[]) {
    this.gear.wear(items, this.looks);
  }

  get size() {
    return this.scaleGoal;
  }

  /** Become larger than life. */
  enlarge(by: number) {
    this.grown = Math.min(1.9, this.grown * by);
    this.scaleGoal = STAR_SCALE[this.star - 1] * this.big * this.grown;
    this.pulse = 1;
  }

  setStar(star: number, instant = false) {
    if (star === this.star) return;
    this.star = star;
    this.scaleGoal = STAR_SCALE[star - 1] * this.big * this.grown;
    this.gild(star);
    if (instant) this.scale = this.scaleGoal;
    else this.pulse = 1;
  }

  // ---------------------------------------------------------- placement

  put(p: THREE.Vector3) {
    this.travel = null;
    this.root.position.copy(p);
  }

  /** Hop to a new resting place. */
  hopTo(p: THREE.Vector3, arc = 0.5, dur = 0.26) {
    if (this.root.position.distanceTo(p) < 0.02) return;
    this.go(p, dur, arc, false);
  }

  walkTo(p: THREE.Vector3, dur: number) {
    this.go(p, dur, 0, true);
  }

  leapTo(p: THREE.Vector3, dur: number) {
    this.go(p, dur, 2.6, false);
  }

  /** Straight down, faster and faster. */
  fallTo(p: THREE.Vector3, dur: number) {
    this.go(p, dur, 0, false);
    this.travel!.fall = true;
  }

  private go(to: THREE.Vector3, dur: number, arc: number, walk: boolean) {
    this.travel = { from: this.root.position.clone(), to: to.clone(), t: 0, dur, arc, walk };
  }

  /** Turn towards a direction on the table, cheated a little towards the viewer so the lens stays visible. */
  faceTowards(dx: number, dz: number) {
    this.yawGoal = Math.atan2(dx, dz) * 0.8;
  }

  face(yaw: number, instant = false) {
    this.yawGoal = yaw;
    if (instant) this.yaw = yaw;
  }

  /** Turn the lens towards a point on the table, or back to where it was. */
  watch(at: THREE.Vector3 | null) {
    if (!at) return void (this.glanceGoal = 0);
    const dx = at.x - this.root.position.x;
    const dz = at.z - this.root.position.z;
    if (Math.hypot(dx, dz) < 0.5) return void (this.glanceGoal = 0);
    let turn = Math.atan2(dx, dz) - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.glanceGoal = Math.max(-0.75, Math.min(0.75, turn));
  }

  /** Do one of its tricks now. */
  perform(q: Quirk = this.tricks[Math.floor(Math.random() * this.tricks.length)]) {
    this.quirk = q;
    this.quirkT = 0;
  }

  /** Leave it to its own devices, or make it stand still. */
  idle(on: boolean) {
    this.nextQuirk = on ? 2 + Math.random() * 7 : Infinity;
  }

  // ---------------------------------------------------------- actions

  /** Take aim, and `windup` seconds from now attack, from a distance or up close. */
  attack(windup: number, far: boolean) {
    this.act = { t: 0, windup: Math.max(0.05, windup), far };
  }

  /** Fire without taking aim. */
  recoil() {
    this.act = { t: 1, windup: 1, far: true };
  }

  cast() {
    this.pulse = 1;
    this.trayGoal += Math.PI / 6;
  }

  hit(strength: number) {
    this.squash = Math.min(1, this.squash + strength);
  }

  /** Knocked back in a direction. It slides, tips, and catches itself. The heavier it is, the less. */
  shove(dx: number, dz: number, force: number) {
    const far = Math.hypot(dx, dz) || 1;
    const give = Math.min(0.62, force / Math.max(1, this.big * 1.1));
    if (give < this.shoved.k) return;
    Object.assign(this.shoved, { x: dx / far, z: dz / far, k: give });
  }

  stun(seconds: number, floating: boolean) {
    this.stunLeft = Math.max(this.stunLeft, seconds);
    this.floating = floating;
  }

  get stunned() {
    return this.stunLeft > 0;
  }

  cheer(on = true) {
    this.cheering = on;
  }

  die() {
    if (this.dying < 0) this.dying = 0;
  }

  /** Where a crack in the front of the lens goes. */
  lensMatrix(out: THREE.Matrix4, size: number) {
    const { x, y, z } = this.muzzle;
    return out.makeScale(size, size, 1).setPosition(x, y, z + 0.02).premultiply(this.pose.matrixWorld);
  }

  muzzleWorld(out = new THREE.Vector3()) {
    return this.pose.localToWorld(out.copy(this.muzzle));
  }

  /** The upper edge of the front of the lens. */
  rimWorld(out = new THREE.Vector3()) {
    return this.pose.localToWorld(out.copy(this.muzzle).setY(this.muzzle.y + lensOf(this.id)[3]));
  }

  /** How much of the front of the lens can be seen from there: 1 is straight on, 0 or less is not at all. */
  facing(eye: THREE.Vector3) {
    const at = this.muzzleWorld();
    return new THREE.Vector3(0, 0, 1).transformDirection(this.pose.matrixWorld).dot(at.subVectors(eye, at).normalize());
  }

  centre(out = new THREE.Vector3()) {
    return out.copy(this.root.position).setY(this.root.position.y + this.lift + 0.65 * this.scale);
  }

  /** Just above its head, wherever that is. */
  top(out = new THREE.Vector3()) {
    return out.copy(this.root.position).setY(this.root.position.y + this.lift + this.height * this.scale);
  }

  /** Knocked out, or on its way down. */
  get gone() {
    return this.dying >= 0;
  }

  // ---------------------------------------------------------- frame

  update(dt: number, time: number) {
    let walking = false;
    if (this.travel) {
      const tr = this.travel;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const k = tr.fall ? tr.t * tr.t : tr.walk ? tr.t : ease(tr.t);
      this.root.position.lerpVectors(tr.from, tr.to, k);
      this.root.position.y += Math.sin(Math.PI * tr.t) * tr.arc;
      walking = tr.walk;
      if (tr.t >= 1) {
        if (tr.arc > 1 || tr.fall) this.squash = 1;
        this.travel = null;
      }
    }
    if (walking) this.stride += dt * 15;

    let turn = this.yawGoal - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += turn * Math.min(1, dt * 12);
    this.scale += (this.scaleGoal - this.scale) * Math.min(1, dt * 10);
    this.pulse = Math.max(0, this.pulse - dt * 2.6);
    this.squash = Math.max(0, this.squash - dt * 5);
    this.stunLeft = Math.max(0, this.stunLeft - dt);
    const floatGoal = this.stunLeft > 0 && this.floating ? 1.1 : this.flies && this.dying < 0 ? 0.3 : 0;
    this.glance += (this.glanceGoal - this.glance) * Math.min(1, dt * 7);
    for (const p of this.props) p.rotation.y += dt * (this.stunned ? 4 : 34);
    if (this.tray) this.tray.rotation.y += (this.trayGoal - this.tray.rotation.y) * Math.min(1, dt * 9);
    // A drone comes down in its own way.
    if (this.dying < 0 || !this.flies) this.lift += (floatGoal - this.lift) * Math.min(1, dt * (floatGoal ? 4 : 14));

    const t = time + this.phase;
    const p = this.pose;
    p.rotation.set(0, this.yaw + this.glance, 0);
    p.position.set(0, this.lift + (this.flies ? Math.sin(t * 2.1) * 0.05 : 0), 0);
    let roll = 0;
    let bob = this.stunned ? 0 : Math.sin(t * 2.4) * 0.012;
    let nod = 0;
    let tall = 0;

    if (walking) {
      const s = Math.sin(this.stride);
      this.legs[0].rotation.x = s * 0.75;
      this.legs[1].rotation.x = -s * 0.75;
      roll = Math.cos(this.stride) * 0.09;
      bob = Math.abs(s) * 0.07;
      // Badly damaged: one leg drags and the body dips over it.
      if (this.hurt > 0.65) {
        this.legs[1].rotation.x *= 0.25;
        roll += Math.max(0, s) * 0.2;
        bob *= 0.4;
      }
    } else {
      for (const l of this.legs) l.rotation.x *= Math.max(0, 1 - dt * 14);
    }
    if (this.hurt > 0.65 && !walking) roll += 0.07 + Math.sin(t * 5) * 0.012;
    if (this.quirk) {
      this.quirkT += dt / QUIRK_TIME[this.quirk];
      const k = Math.min(1, this.quirkT);
      const bell = Math.sin(Math.PI * k);
      switch (this.quirk) {
        case 'look': p.rotation.y += Math.sin(k * Math.PI * 2) * 0.55; break;
        case 'hop': p.position.y += Math.abs(Math.sin(k * Math.PI * 2)) * 0.22; tall = -Math.abs(Math.cos(k * Math.PI * 2)) * 0.05 * bell; break;
        case 'shake': roll += Math.sin(k * 34) * 0.09 * bell; break;
        case 'nod': nod = Math.sin(k * Math.PI * 4) * 0.13 * bell; break;
        case 'stretch': tall = bell * 0.13; break;
        case 'spin': p.rotation.y += ease(k) * Math.PI * 2; p.position.y += bell * 0.18; break;
        case 'tap': this.legs[1].rotation.x = -Math.max(0, Math.sin(k * 26)) * 0.45 * bell; break;
        case 'tilt': roll += bell * 0.24; break;
      }
      if (k >= 1) this.quirk = null;
    } else if ((this.nextQuirk -= dt) < 0) {
      this.nextQuirk = 5 + Math.random() * 9;
      if (!walking && !this.held && !this.stunned && !this.cheering) this.perform();
    }
    if (this.held) {
      roll = Math.sin(t * 9) * 0.07;
      this.legs[0].rotation.x = Math.sin(t * 13) * 0.5;
      this.legs[1].rotation.x = -Math.sin(t * 13) * 0.5;
    }
    if (this.cheering) {
      p.position.y += Math.abs(Math.sin(t * 6)) * 0.35;
      roll += Math.sin(t * 6) * 0.08;
    }
    if (this.stunned) {
      if (this.floating) {
        p.rotation.x = Math.sin(t * 1.7) * 0.35;
        roll += Math.sin(t * 1.3) * 0.4;
      } else {
        roll += Math.sin(t * 16) * 0.05;
        p.rotation.x = 0.16;
      }
    }

    const out = still();
    if (this.dying >= 0) {
      this.dying = Math.min(1, this.dying + dt / FALL[this.kind]);
      FALLS[this.kind](out, this.dying, this.lift / this.scale);
    } else if (this.act.t < 2) {
      const a = this.act;
      const before = a.t;
      a.t = Math.min(2, a.t + dt / (a.t < 1 ? a.windup : FOLLOW[this.kind]));
      // However long the frame, never skip past the moment it goes off.
      if (before < 1 && a.t > 1) a.t = 1;
      const style = ATTACKS[this.kind];
      if (a.t < 1) style.wind(out, a.t);
      else style.go(out, a.t - 1, a.far);
      // Up close it steps in; from afar it is pushed back.
      const push = a.t < 1 ? a.t ** 3 : (2 - a.t) ** 2;
      out.forward += a.far ? (a.t < 1 ? 0 : -0.12 * push) : 0.34 * push;
      if (a.t >= 2) Object.assign(out, still());
    }
    this.body.rotation.x = nod;
    this.body.position.y = this.bodyY + bob;
    this.body.rotation.z = roll;

    const puff = Math.sin(this.pulse * Math.PI) * 0.22;
    const sq = Math.sin(this.squash * Math.PI) * 0.1;
    const s = this.scale * (1 + puff);
    tall += out.tall;
    p.scale.set(s * (1 + sq - tall * 0.4), s * (1 - sq + tall), s * (1 + sq - tall * 0.4));
    if (this.dying > 0.8) p.scale.multiplyScalar(Math.max(0.001, 1 - ((this.dying - 0.8) / 0.2) ** 2));
    if (this.dying >= 1) this.dead = true;

    p.rotation.x += out.pitch;
    p.rotation.y += out.yaw;
    p.rotation.z += out.roll;
    // Turning about its middle instead of its feet.
    const middle = out.pivot * 0.55 * p.scale.y;
    const ahead = out.forward - Math.sin(out.pitch) * middle;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    p.position.x += sin * ahead + cos * out.side;
    p.position.z += cos * ahead - sin * out.side;
    p.position.y += out.up * this.scale + (1 - Math.cos(out.pitch)) * middle;

    if (this.shoved.k > 0.004) {
      const { x, z, k } = this.shoved;
      this.shoved.k *= Math.exp(-dt * 4.6);
      p.position.x += x * k;
      p.position.z += z * k;
      // Leaning away from the blow, whichever way it is facing.
      p.rotation.x += (x * sin + z * cos) * k * 0.85;
      p.rotation.z -= (x * cos - z * sin) * k * 0.85;
    }

    this.figure.sync(!this.dead, this.root);
    this.gear.sync(!this.dead);
    for (const g of this.gold) g.follow(!this.dead);
  }
}
