import type * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';

/** How somebody at the table is taking it. */
export type Feeling = 'calm' | 'cheer' | 'groan' | 'gasp' | 'wave' | 'clap' | 'nod' | 'sulk';

/** Where everything is just now: arms forward and out to the side, head down, leaning back, off the ground. */
interface Pose {
  fwdL: number;
  fwdR: number;
  outL: number;
  outR: number;
  down: number;
  tilt: number;
  back: number;
  hop: number;
}
const REST: Pose = { fwdL: 0, fwdR: 0, outL: 0, outR: 0, down: 0, tilt: 0, back: 0, hop: 0 };

/** What each feeling looks like `t` seconds in. */
const POSES: Record<Feeling, (t: number) => Partial<Pose>> = {
  calm: (t) => ({ fwdL: Math.sin(t * 1.1) * 0.05, fwdR: Math.sin(t * 1.1 + 1) * 0.05, outL: 0.05, outR: 0.05, tilt: Math.sin(t * 0.6) * 0.05 }),
  cheer: (t) => ({ outL: 2.55 + Math.sin(t * 17) * 0.16, outR: 2.55 + Math.cos(t * 17) * 0.16, down: -0.2, hop: Math.abs(Math.sin(t * 7)) * 0.16 }),
  // Both hands to the head.
  groan: (t) => ({ fwdL: 2.35, fwdR: 2.35, outL: -0.34, outR: -0.34, down: 0.34, tilt: Math.sin(t * 4) * 0.1, back: -0.06 }),
  gasp: () => ({ fwdL: 1.9, fwdR: 1.9, outL: -0.42, outR: -0.42, down: -0.12, back: 0.13 }),
  wave: (t) => ({ outR: 2.5 + Math.sin(t * 10) * 0.32, tilt: -0.12, outL: 0.05 }),
  clap: (t) => ({ fwdL: 1.35, fwdR: 1.35, outL: -0.12 - Math.abs(Math.sin(t * 12)) * 0.24, outR: -0.12 - Math.abs(Math.sin(t * 12)) * 0.24 }),
  nod: (t) => ({ down: 0.08 + Math.sin(t * 9) * 0.14, fwdL: 0.1, fwdR: 0.1 }),
  sulk: () => ({ down: 0.46, fwdL: 0.14, fwdR: 0.14, back: -0.09, tilt: 0.08 }),
};

/** One of the other photographers, standing about. Modelled in Blender by blender/build_people.py. */
export class Person {
  private readonly f: Figure;
  private readonly now: Pose = { ...REST };
  private feeling: Feeling = 'calm';
  private since = 0;
  private left = 0;
  private after: Feeling = 'calm';
  private t = Math.random() * 9;
  private turn = 0;
  private turnGoal = 0;
  private yaw = 0;
  /** Where they are walking to, if they are. */
  private to: { x: number; z: number } | null = null;

  constructor(readonly id: string, batch: ModelBatch) {
    this.f = batch.spawn(`rival_${id}`);
  }

  get root() {
    return this.f.root;
  }

  stand(x: number, z: number, size = 1, yaw = Math.atan2(-x, -z)) {
    this.to = null;
    this.f.root.position.set(x, 0, z);
    this.f.root.scale.setScalar(size);
    this.yaw = this.f.root.rotation.y = yaw;
  }

  /** Stroll over to another place, and turn to the table again. */
  walkTo(x: number, z: number) {
    this.to = { x, z };
  }

  private stride(dt: number) {
    const { position: p } = this.f.root;
    const { x, z } = this.to!;
    const left = Math.hypot(x - p.x, z - p.z);
    const step = dt * 2.6;
    if (left <= step) return this.stand(x, z, this.f.root.scale.x);
    p.x += ((x - p.x) / left) * step;
    p.z += ((z - p.z) / left) * step;
    const d = Math.atan2(x - p.x, z - p.z) - this.yaw;
    this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 9));
  }

  /** Feel something for a while, and then go back to how things were, or to `after`. */
  feel(what: Feeling, seconds = 1.6, after: Feeling = 'calm') {
    if (what !== this.feeling) this.since = 0;
    this.feeling = what;
    this.left = seconds;
    this.after = after;
  }

  /** Look towards a point on the table, or straight ahead. */
  watch(at: THREE.Vector3 | null) {
    if (!at) return void (this.turnGoal = 0);
    const d = Math.atan2(at.x - this.f.root.position.x, at.z - this.f.root.position.z) - this.yaw;
    this.turnGoal = Math.max(-0.8, Math.min(0.8, Math.atan2(Math.sin(d), Math.cos(d))));
  }

  update(dt: number) {
    this.t += dt;
    this.since += dt;
    if (this.feeling !== 'calm' && (this.left -= dt) <= 0) {
      this.feeling = this.after;
      this.left = Infinity;
      this.since = 0;
    }
    const goal = { ...REST, ...POSES[this.feeling](this.feeling === 'calm' ? this.t : this.since) };
    const k = 1 - Math.exp(-dt * 11);
    const p = this.now;
    for (const key of Object.keys(p) as (keyof Pose)[]) p[key] += (goal[key] - p[key]) * k;
    this.turn += (this.turnGoal - this.turn) * (1 - Math.exp(-dt * 4));
    const { ArmL, ArmR, Head } = this.f.nodes;
    ArmL.rotation.set(-p.fwdL, 0, p.outL);
    ArmR.rotation.set(-p.fwdR, 0, -p.outR);
    Head.rotation.set(p.down, this.turn * 0.8, p.tilt, 'YXZ');
    const { root } = this.f;
    if (this.to) this.stride(dt);
    // The rest of the body follows the head some of the way.
    root.rotation.set(-p.back, this.yaw + this.turn * 0.2, Math.sin(this.t * 0.8) * 0.012, 'YXZ');
    root.position.y = this.to ? Math.abs(Math.sin(this.t * 10)) * 0.09 : p.hop;
    this.f.sync();
  }

  dispose() {
    this.f.dispose();
  }
}
