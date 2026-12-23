import * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';

const FALL = 11;
/** What lies on the ground lies a little above the middle of it. */
const FLOOR = 0.02;
const AHEAD = new THREE.Vector3(0, 0, 1);

interface Bit {
  f: Figure;
  at: THREE.Vector3;
  go: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  size: number;
}

/** Small things that fly: each is thrown, falls, bounces once or twice, and is gone. */
export class Spray {
  private readonly bits: Bit[];
  private next = 0;

  constructor(
    batch: ModelBatch, id: string, most: number,
    /** For what is too fast to be seen as anything but a line: how much of a second that line shows. */
    private readonly trail = 0,
  ) {
    this.bits = Array.from({ length: most }, () => ({ f: batch.spawn(id), at: new THREE.Vector3(), go: new THREE.Vector3(), spin: new THREE.Vector3(), age: 1, life: 0, size: 1 }));
  }

  get flying() {
    return this.bits.filter((b) => b.age < b.life);
  }

  throw(at: THREE.Vector3, go: THREE.Vector3, size: number, life: number) {
    const b = this.bits[this.next++ % this.bits.length];
    b.at.copy(at);
    b.go.copy(go);
    b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(22);
    Object.assign(b, { size, life, age: 0 });
  }

  update(dt: number) {
    for (const b of this.bits) {
      const { f, at, go, spin } = b;
      if (b.age >= b.life) {
        if (f.shown) f.sync(false);
        continue;
      }
      b.age += dt;
      go.y -= FALL * dt;
      go.multiplyScalar(Math.exp(-dt * 0.5));
      at.addScaledVector(go, dt);
      if (at.y < FLOOR) {
        at.y = FLOOR;
        go.set(go.x * 0.55, Math.abs(go.y) * 0.35, go.z * 0.55);
        spin.multiplyScalar(0.4);
      }
      // It doesn't vanish, but burns down or sinks into the dust.
      const size = b.size * Math.min(1, 3.5 * Math.max(0, 1 - b.age / b.life));
      const { root } = f;
      root.position.copy(at);
      if (this.trail) {
        const fast = go.length();
        root.scale.set(size, size, Math.max(size, fast * this.trail));
        root.quaternion.setFromUnitVectors(AHEAD, go.clone().divideScalar(fast || 1));
      } else {
        root.scale.setScalar(size);
        root.rotation.set(root.rotation.x + spin.x * dt, root.rotation.y + spin.y * dt, root.rotation.z + spin.z * dt);
      }
      f.sync(size > 0);
    }
  }

  clear() {
    for (const b of this.bits) {
      b.age = b.life;
      b.f.sync(false);
    }
  }
}
