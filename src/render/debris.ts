import * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';

const BITS = ['bit_cap', 'bit_battery', 'bit_roll', 'bit_screw', 'bit_glass'];
/** Enough for a whole team going down at once. */
const MOST = 48;

interface Bit {
  figure: Figure;
  speed: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  floor: number;
}

/** Lens caps, batteries, film and screws that fly off a camera, bounce and roll to a stop. */
export class Debris {
  private bits: Bit[] = [];

  constructor(private readonly batch: ModelBatch) {}

  /** The first bits are always a cap, a battery and a roll of film; screws and glass fill up. */
  burst(at: THREE.Vector3, count: number, floor = 0) {
    for (let i = 0; i < count && this.bits.length < MOST; i++) {
      const id = i < 3 ? BITS[i] : BITS[3 + (i % 2)];
      if (!this.batch.has(id)) return;
      const figure = this.batch.spawn(id);
      const a = Math.random() * Math.PI * 2;
      const push = 1.2 + Math.random() * 2;
      figure.root.position.copy(at);
      figure.root.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.bits.push({
        figure, speed: new THREE.Vector3(Math.cos(a) * push, 2.6 + Math.random() * 2.6, Math.sin(a) * push),
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18), age: 0, life: 2.6 + Math.random() * 1.2, floor: floor + 0.09,
      });
    }
  }

  update(dt: number) {
    if (!this.bits.length) return;
    this.bits = this.bits.filter((b) => {
      const o = b.figure.root;
      b.age += dt;
      if (b.age >= b.life) {
        b.figure.dispose();
        return false;
      }
      b.speed.y -= 13 * dt;
      o.position.addScaledVector(b.speed, dt);
      if (o.position.y < b.floor && b.speed.y < 0) {
        o.position.y = b.floor;
        // Lose most of the bounce, and roll on for a bit.
        b.speed.set(b.speed.x * 0.62, b.speed.y > -1.2 ? 0 : -b.speed.y * 0.38, b.speed.z * 0.62);
        b.spin.multiplyScalar(0.55);
      }
      o.rotation.x += b.spin.x * dt;
      o.rotation.y += b.spin.y * dt;
      o.rotation.z += b.spin.z * dt;
      o.scale.setScalar(Math.max(0.001, Math.min(1, (b.life - b.age) * 3)));
      b.figure.sync();
      return true;
    });
  }

  clear() {
    for (const b of this.bits) b.figure.dispose();
    this.bits = [];
  }

  get count() {
    return this.bits.length;
  }
}
