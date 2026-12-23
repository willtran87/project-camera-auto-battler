import * as THREE from 'three';
import type { ModelPart } from './modelCodec';

/** How many prints there are at most. After that the oldest are walked over. */
const MOST = 360;

/** How high the ground is at any place, exactly as it is drawn: from triangles that lie in rows and columns, as built by `open_ground` in Blender. */
export function terrain({ position: p, index }: Pick<ModelPart, 'position' | 'index'>): (x: number, z: number) => number {
  const lines = (axis: number) => {
    const all = Array.from({ length: p.length / 3 }, (_, i) => p[i * 3 + axis]).sort((a, b) => a - b);
    return all.filter((v, i) => !i || v - all[i - 1] > 1e-3);
  };
  const [xs, zs] = [lines(0), lines(2)];
  /** Which row or column something is in. */
  const cell = (of: number[], v: number) => {
    let [a, b] = [0, of.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (of[m] <= v) a = m; else b = m;
    }
    return a;
  };
  const cells: number[][] = Array.from({ length: xs.length * zs.length }, () => []);
  for (let i = 0; i < index.length; i += 3) {
    const middle = (axis: number) => (p[index[i] * 3 + axis] + p[index[i + 1] * 3 + axis] + p[index[i + 2] * 3 + axis]) / 3;
    cells[cell(zs, middle(2)) * xs.length + cell(xs, middle(0))].push(i);
  }
  return (x, z) => {
    let [best, high] = [-Infinity, 0];
    for (const i of cells[cell(zs, z) * xs.length + cell(xs, x)]) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const [bx, bz, cx, cz] = [p[b] - p[a], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 2] - p[a + 2]];
      const whole = bx * cz - cx * bz;
      const u = ((x - p[a]) * cz - cx * (z - p[a + 2])) / whole;
      const v = (bx * (z - p[a + 2]) - (x - p[a]) * bz) / whole;
      // The one of the two it is in, or on the edge of.
      const inside = Math.min(u, v, 1 - u - v);
      if (inside > best) [best, high] = [inside, p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1])];
    }
    return high;
  };
}

/** What feet leave behind. Each print is made of the very earth it is in, see `Scenery`. */
export class Tracks {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private n = 0;
  private readonly m = new THREE.Matrix4();

  constructor(shape: ModelPart, earth: THREE.Material, private readonly high: (x: number, z: number) => number) {
    const { position, normal, index, paint } = shape;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    // The shader works these out from the place.
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    // The sole has a paint of its own, and the origin is in the middle of it.
    let middle = 0;
    for (let i = 0; i < position.length; i += 3) if (Math.hypot(position[i], position[i + 2]) < Math.hypot(position[middle], position[middle + 2])) middle = i;
    g.setAttribute('pressed', new THREE.BufferAttribute(Float32Array.from(paint, (c) => +(c === paint[middle / 3])), 1));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    // A copy: Three works out a shader anew whenever a material goes from one thing to many alike, and here that would be several times in every picture.
    const own = earth.clone();
    own.onBeforeCompile = earth.onBeforeCompile;
    own.customProgramCacheKey = earth.customProgramCacheKey;
    this.mesh = new THREE.InstancedMesh(g, own, MOST);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** A foot has been here, on its way towards `yaw`. At a run it slips as it pushes off, which makes the print longer and a little wider. */
  press(x: number, z: number, yaw: number, fast = false) {
    const { high, mesh } = this;
    const e = 0.12;
    // It lies as the ground does.
    const [dx, dz] = [(high(x + e, z) - high(x - e, z)) / (2 * e), (high(x, z + e) - high(x, z - e)) / (2 * e)];
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const [wide, long] = fast ? [1.2, 1.5] : [1, 1];
    this.m.set(c * wide, 0, s * long, x, (dx * c - dz * s) * wide, 1, (dx * s + dz * c) * long, high(x, z), -s * wide, 0, c * long, z, 0, 0, 0, 1);
    mesh.setMatrixAt(this.n++ % MOST, this.m);
    mesh.count = Math.min(this.n, MOST);
    mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.n = this.mesh.count = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
