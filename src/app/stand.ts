import * as THREE from 'three';
import { sound } from '../audio';
import type { Star } from '../data/types';
import { unitDef } from '../data/units';
import type { Figure } from '../render/batch';
import { lightOf } from '../render/battleView';
import { LOOKS } from '../render/shows';
import type { Moment } from '../render/shows';
import { UnitView } from '../render/unitView';
import { say } from '../voices';
import type { App } from './app';

/** How high the turntable is. */
const TOP = 0.375;
/** Radians a second, left to itself. */
const SPEED = 0.45;

/** One camera on a turntable, to look at from every side and to see at work. */
export class Stand {
  id: string | null = null;
  star: Star = 1;
  private table: Figure | null = null;
  private me: UnitView | null = null;
  /** Someone to aim at. */
  private them: UnitView | null = null;
  private yaw = -0.45;
  /** Seconds until it starts turning again. */
  private rest = 0;
  private spin = 0;
  held = false;
  private later: { in: number; run: () => void }[] = [];

  constructor(private readonly app: App) {}

  get on() {
    return this.table !== null;
  }

  get views(): UnitView[] {
    return [this.me, this.them].filter((v) => v !== null);
  }

  open(id: string, star: Star = 1) {
    const { cameras } = this.app.stage;
    if (!cameras.has(id) || !cameras.has('table_stand')) return;
    const fresh = this.id !== id;
    this.id = id;
    this.star = star;
    if (!this.table) {
      this.table = cameras.spawn('table_stand');
      this.table.root.position.set(0, TOP, 0);
      this.yaw = -0.45;
    }
    if (fresh || !this.me) {
      this.later = [];
      this.app.stage.shows.clear();
      for (const v of this.views) v.dispose();
      this.me = new UnitView(id, cameras, star, this.app.profile.looks);
      this.me.idle(false);
      this.me.put(new THREE.Vector3(0, TOP - 0.024, 0));
      this.them = new UnitView(id === 'brownee' ? 'see920' : 'brownee', cameras, 1);
      this.them.put(new THREE.Vector3(1.5, 0, -1.95));
      this.them.face(-0.5, true);
      this.me.cast();
    } else this.me.setStar(star);
  }

  /** Turn it by hand. */
  turn(by: number) {
    this.yaw += by;
    this.spin = by;
    this.rest = 1.6;
  }

  private after(seconds: number, run: () => void) {
    this.later.push({ in: seconds, run });
  }

  /** Face the stand-in, from wherever it had been turned to. */
  private aim() {
    const { me, them } = this;
    this.yaw = Math.atan2(them!.root.position.x - me!.root.position.x, them!.root.position.z - me!.root.position.z);
    this.spin = 0;
    this.rest = 2.6;
    me!.face(this.yaw);
  }

  private flinch(strength: number) {
    this.them?.hit(strength);
    if (this.them) this.app.stage.fx.pop(this.them.centre(), 0.9, '#ffffff', 0.18);
  }

  attack() {
    if (!this.me || this.later.length) return;
    const { me } = this;
    const far = unitDef(me.id).range > 1;
    this.aim();
    this.after(0.3, () => me.attack(0.22, far));
    this.after(0.52, () => {
      sound.shot(unitDef(me.id).brand);
      this.app.stage.fx.pop(me.muzzleWorld(), 1.1, '#ffffff', 0.16);
      this.flinch(0.7);
    });
    this.after(1.1, () => {});
  }

  /** Its ability, prop and all. */
  ability() {
    if (!this.me || !this.them || this.later.length) return;
    const { me, them } = this;
    const { shows, fx } = this.app.stage;
    const look = LOOKS[me.id];
    const s: Moment = { me, them, play: (life, size, step, stays = () => true) => shows.play(`fx_${me.id}`, life, size, step, () => stays() && this.me === me) };
    this.aim();
    this.rest = 4.4;
    this.after(0.3, () => {
      sound.charge();
      me.cast();
      fx.ring(me.root.position, 1.5, look?.light ?? lightOf(unitDef(me.id).brand), 0.5);
      look?.cast?.(s);
      look?.ring?.(s, me);
      look?.thrown?.(s, them, 0.55);
      look?.aim?.(s, them.root.position.clone(), 0.8);
      if (look?.line) look.line(s, me.root.position.clone().setY(0), them.root.position.clone().sub(me.root.position).setY(0).normalize(), 0.6);
    });
    this.after(0.8, () => {
      sound.flash();
      look?.hit?.(s, them);
      this.flinch(1);
    });
    this.after(1.6, () => {});
  }

  hello() {
    if (this.id) say(this.id, 'hello');
  }

  update(dt: number) {
    if (!this.table || !this.me) return;
    for (const l of this.later) l.in -= dt;
    const due = this.later.filter((l) => l.in <= 0);
    this.later = this.later.filter((l) => l.in > 0);
    for (const l of due) l.run();
    // A push keeps it going for a while.
    if (!this.held) {
      this.spin *= Math.exp(-dt * 3.2);
      if (Math.abs(this.spin) > 0.0005) this.yaw += this.spin * dt * 60;
      if ((this.rest -= dt) <= 0 && !this.app.stage.calm) this.yaw += SPEED * dt * Math.min(1, -this.rest);
    }
    this.me.face(this.yaw, this.held || this.rest <= 0);
    this.table.nodes.Disc.rotation.y = this.me.root.rotation.y;
    this.table.sync();
  }

  close() {
    this.later = [];
    if (this.table) this.app.stage.shows.clear();
    this.table?.dispose();
    for (const v of this.views) v.dispose();
    this.table = this.me = this.them = null;
    this.id = null;
    this.held = false;
  }
}
