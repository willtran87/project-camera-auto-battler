import * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';
import type { Solid } from './solid';

/** How long one link is, and how wide the strap is where each begins, as built by blender/build_opening.py. */
export const LINK = 0.1;
export const WIDE = [0, 0.08, 0.08, 0.08, 0.115, ...Array<number>(20).fill(0.15)];
const ROWS = WIDE.length;
const LINKS = ROWS - 1;
/** The longest step it is worked out in, and how often each step is gone over. */
const STEP = 1 / 120;
const ROUNDS = 10;
/** How far its middle stays away from what it touches: half its own thickness, and some for the corners it is bent around. */
const APART = 0.032;
/** And the end of the ring, which hangs right beside the camera. */
const BESIDE = 0.036;
/** It lies flat on the ground. */
const FLOOR = 0.016;
/** How much of its speed along something it loses by rubbing against it, at every step. */
const RUB = 0.3;

/** What holds two dots together: which two, how far apart they belong, and how firmly. `least` only keeps them from getting closer. */
interface Bond {
  a: number;
  b: number;
  long: number;
  firm: number;
  least: boolean;
}

/** Two rows of dots, one along each edge. The first two are where the ring goes through the lug. */
const BONDS: readonly Bond[] = (() => {
  const all: Bond[] = [];
  for (let r = 0; r < LINKS; r++) {
    const [now, next] = [WIDE[r] / 2, WIDE[r + 1] / 2];
    for (const s of [0, 1]) {
      all.push({ a: 2 * r + s, b: 2 * r + 2 + s, long: Math.hypot(LINK, next - now), firm: 1, least: false });
      all.push({ a: 2 * r + s, b: 2 * r + 3 - s, long: Math.hypot(LINK, next + now), firm: 0.8, least: false });
    }
    all.push({ a: 2 * r + 2, b: 2 * r + 3, long: 2 * next, firm: 1, least: false });
    // It bends, but it doesn't fold.
    if (r) for (const s of [0, 1]) all.push({ a: 2 * r - 2 + s, b: 2 * r + 2 + s, long: LINK * 1.8, firm: 0.35, least: true });
  }
  return all;
})();

/** A camera the strap can't go through. */
export class Obstacle {
  private readonly was = new THREE.Matrix4();
  private readonly is = new THREE.Matrix4();
  /** Where it is at the step that is being worked out, how to get from the world to it, and how far it moves in one step. */
  private readonly now = new THREE.Matrix4();
  readonly inwards = new THREE.Matrix4();
  readonly drift = new Float64Array(16);

  constructor(readonly solid: Solid, private readonly node: THREE.Object3D) {
    this.move();
    this.move();
  }

  /** To where its camera is now. */
  move() {
    this.was.copy(this.is);
    this.is.copy(this.node.matrixWorld);
  }

  /** `k` of the way there, in steps of `each`. */
  pose(k: number, each: number) {
    for (let i = 0; i < 16; i++) {
      const by = this.is.elements[i] - this.was.elements[i];
      this.now.elements[i] = this.was.elements[i] + by * k;
      this.drift[i] = by * each;
    }
    this.inwards.copy(this.now).invert();
  }

  get outwards() {
    return this.now.elements;
  }
}

/** Half a camera strap in the wind: a ribbon that hangs from its ring, and lies on or against whatever is in its way. */
export class Strap {
  private readonly figure: Figure;
  private readonly links: THREE.Object3D[];
  /** Where the dots are, where they were a step ago, and how fast they go. */
  private readonly p = new Float64Array(ROWS * 6);
  private readonly q = new Float64Array(ROWS * 6);
  private readonly v = new Float64Array(ROWS * 6);
  private readonly m = new THREE.Matrix4();
  private readonly d = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  /** How it hung at the start of each shot, from where it is held, and what time it was. */
  private readonly known = new Map<string, { p: Float64Array; t: number }>();
  /** Whether it hangs still, and has to be taken along with whoever wears it. */
  private still = false;
  private t: number;

  constructor(batch: ModelBatch, private readonly phase: number) {
    this.figure = batch.spawn('open_strap');
    const { nodes } = this.figure;
    // The ring first, which is what the others hang from.
    this.links = [nodes.Kit, ...WIDE.slice(2).map((_, i) => nodes[`S${i + 1}`])];
    this.t = phase * 3;
  }

  /**
   * Let it hang the way the wind has it, all at once: for the start of a shot. It is laid out first, a little way out to the side
   * (`out`) and then along `along`, where nothing is in its way. That takes longer than there is between two pictures, so what
   * comes of it is remembered by the name of the `shot`.
   */
  settle(shot: string, at: THREE.Vector3, wind: THREE.Vector3, out: THREE.Vector3, along: THREE.Vector3, around: readonly Obstacle[] = []) {
    const { p } = this;
    const from = at.toArray();
    const known = this.known.get(shot);
    this.still = true;
    this.v.fill(0);
    if (known) {
      this.t = known.t;
      known.p.forEach((v, i) => (p[i] = v + from[i % 3]));
      this.lift();
      return this.place();
    }
    for (let r = 0; r < ROWS; r++) {
      const far = Math.max(0, r - 1) * LINK;
      for (let s = 0; s < 2; s++) {
        const k = (2 * r + s) * 3;
        p[k] = at.x + out.x * Math.min(r, 1) * LINK + along.x * far;
        p[k + 1] = Math.max(FLOOR, at.y + out.y * Math.min(r, 1) * LINK + along.y * far + (s - 0.5) * WIDE[r]);
        p[k + 2] = at.z + out.z * Math.min(r, 1) * LINK + along.z * far;
      }
    }
    for (const o of around) o.pose(1, 0);
    for (let i = 0; i < 130; i++) this.step(1 / 70, at.x, at.y, at.z, wind, around);
    this.v.fill(0);
    this.known.set(shot, { p: p.map((v, i) => v - from[i % 3]), t: this.t });
    this.place();
  }

  /** `around` has been told already where everybody is. */
  update(dt: number, at: THREE.Vector3, wind: THREE.Vector3, around: readonly Obstacle[] = []) {
    const { p, v } = this;
    const time = Math.min(0.1, dt);
    if (time > 0) {
      const [x, y, z] = p;
      const by = [at.x - x, at.y - y, at.z - z];
      if (this.still) {
        // All of it comes along at first, and then goes on at that speed. Less than a moment is too short to tell a speed from.
        for (let i = 6; i < p.length; i++) p[i] += by[i % 3];
        this.lift();
        if (time > 0.004) {
          for (let i = 6; i < p.length; i++) v[i] = by[i % 3] / time;
          this.still = false;
        }
        this.pin(at.x, at.y, at.z);
        return this.place();
      }
      const steps = Math.ceil(time / STEP - 0.01);
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        for (const o of around) o.pose(k, 1 / steps);
        this.step(time / steps, x + by[0] * k, y + by[1] * k, z + by[2] * k, wind, around);
      }
    }
    this.pin(at.x, at.y, at.z);
    this.place();
  }

  /** Taken along with somebody who sways, what lies on the ground stays on it. */
  private lift() {
    for (let i = 7; i < this.p.length; i += 3) this.p[i] = Math.max(FLOOR, this.p[i]);
  }

  /** The tip of the ring stays in the lug. */
  private pin(x: number, y: number, z: number) {
    const { p } = this;
    p[0] = p[3] = x;
    p[1] = p[4] = y;
    p[2] = p[5] = z;
  }

  private step(h: number, x: number, y: number, z: number, wind: THREE.Vector3, around: readonly Obstacle[]) {
    this.t += h;
    const { p, q, v, t, phase } = this;
    const strong = wind.length();
    const flat = Math.hypot(wind.x, wind.z) || 1;
    const [sx, sz] = [-wind.z / flat, wind.x / flat];
    const slow = 1 / (1 + 5 * h);
    q.set(p);
    for (let r = 1; r < ROWS; r++) {
      const s = r * LINK;
      // Gusts run along it from the held end to the loose one.
      const gust = 1 + 0.4 * Math.sin(t * 3.1 + phase) + 0.25 * Math.sin(t * 7.7 - s * 2.9);
      const lift = Math.sin(t * 9 - s * 4.1) * 0.22 * strong;
      for (let e = 0; e < 2; e++) {
        // One edge a little after the other, which is what makes it twist.
        const flap = Math.sin(t * 13 - s * 5 + phase - e * 0.55) * 0.55 * strong * (r / LINKS);
        const k = (2 * r + e) * 3;
        v[k] = (v[k] + h * 5 * (wind.x * gust + sx * flap)) * slow;
        v[k + 1] = (v[k + 1] + h * (5 * (wind.y * gust + lift) - 9)) * slow;
        v[k + 2] = (v[k + 2] + h * 5 * (wind.z * gust + sz * flap)) * slow;
        for (let a = 0; a < 3; a++) p[k + a] += v[k + a] * h;
      }
    }
    this.pin(x, y, z);
    for (let n = 1; n <= ROUNDS; n++) {
      this.hold();
      if (n % 2 === 0) this.touch(around, n === ROUNDS);
    }
    for (let i = 6; i < p.length; i++) v[i] = Math.min(16, Math.max(-16, (p[i] - q[i]) / h));
  }

  /** Every dot at the right distance from its neighbours. */
  private hold() {
    const { p } = this;
    for (let i = 0; i < BONDS.length; i++) {
      const { a, b, long, firm, least } = BONDS[i];
      const j = a * 3;
      const k = b * 3;
      const x = p[k] - p[j];
      const y = p[k + 1] - p[j + 1];
      const z = p[k + 2] - p[j + 2];
      const far = Math.sqrt(x * x + y * y + z * z) || 1e-6;
      if (least && far >= long) continue;
      const by = ((far - long) / far) * firm;
      // What goes through the lug doesn't give way.
      const [mine, other] = a < 2 ? [0, by] : [by / 2, by / 2];
      p[j] += x * mine;
      p[j + 1] += y * mine;
      p[j + 2] += z * mine;
      p[k] -= x * other;
      p[k + 1] -= y * other;
      p[k + 2] -= z * other;
    }
  }

  /** Out of the ground and out of every camera: both edges, the middle between them, and the middle of each link. */
  private touch(around: readonly Obstacle[], last: boolean) {
    const { p, q } = this;
    for (let k = 6; k < p.length; k += 3) {
      if (p[k + 1] >= FLOOR) continue;
      p[k + 1] = FLOOR;
      if (last) for (const a of [0, 2]) q[k + a] += (p[k + a] - q[k + a]) * RUB;
    }
    for (let i = 0; i < around.length; i++) {
      const o = around[i];
      const e = o.outwards;
      for (let r = 1; r < ROWS; r++) {
        const k = r * 6;
        // Too far away from the middle of it to matter.
        if (Math.abs(p[k] - e[12]) > 1.5 || Math.abs(p[k + 1] - e[13]) > 1.9 || Math.abs(p[k + 2] - e[14]) > 1.5) continue;
        this.push(o, k, k, k, k, last);
        this.push(o, k + 3, k + 3, k + 3, k + 3, last);
        this.push(o, k, k + 3, k, k + 3, last);
        if (r > 1) this.push(o, k, k + 3, k - 6, k - 3, last);
      }
    }
  }

  /** Push the middle of up to four dots out of it, and them along. */
  private push(o: Obstacle, a: number, b: number, c: number, d: number, last: boolean) {
    const { p, q, out } = this;
    const m = o.inwards.elements;
    const x = (p[a] + p[b] + p[c] + p[d]) / 4;
    const y = (p[a + 1] + p[b + 1] + p[c + 1] + p[d + 1]) / 4;
    const z = (p[a + 2] + p[b + 2] + p[c + 2] + p[d + 2]) / 4;
    const lx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const ly = m[1] * x + m[5] * y + m[9] * z + m[13];
    const lz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const by = (a < 12 ? BESIDE : APART) - o.solid.distance(lx, ly, lz, out);
    if (!(by > 0)) return;
    const w = o.outwards;
    const nx = w[0] * out.x + w[4] * out.y + w[8] * out.z;
    const ny = w[1] * out.x + w[5] * out.y + w[9] * out.z;
    const nz = w[2] * out.x + w[6] * out.y + w[10] * out.z;
    const f = o.drift;
    const gx = f[0] * lx + f[4] * ly + f[8] * lz + f[12];
    const gy = f[1] * lx + f[5] * ly + f[9] * lz + f[13];
    const gz = f[2] * lx + f[6] * ly + f[10] * lz + f[14];
    for (let n = 0; n < 4; n++) {
      const i = n === 0 ? a : n === 1 ? b : n === 2 ? c : d;
      if ((n === 1 && b === a) || (n === 2 && c === a) || (n === 3 && (d === a || d === b))) continue;
      p[i] += nx * by;
      p[i + 1] += ny * by;
      p[i + 2] += nz * by;
      if (!last) continue;
      // Taken along by what it lies on.
      const ex = p[i] - q[i] - gx;
      const ey = p[i + 1] - q[i + 1] - gy;
      const ez = p[i + 2] - q[i + 2] - gz;
      const into = ex * nx + ey * ny + ez * nz;
      q[i] += (ex - nx * into) * RUB;
      q[i + 1] += (ey - ny * into) * RUB;
      q[i + 2] += (ez - nz * into) * RUB;
    }
  }

  /** Lay the links along the ribbon. */
  private place() {
    const { p, d, side, up, m, links } = this;
    for (let i = 0; i < LINKS; i++) {
      const k = i * 6;
      const o = links[i];
      o.position.set((p[k] + p[k + 3]) / 2, (p[k + 1] + p[k + 4]) / 2, (p[k + 2] + p[k + 5]) / 2);
      // A link reaches back from its origin, which is -z. Its width is y.
      d.set((p[k + 6] + p[k + 9]) / 2, (p[k + 7] + p[k + 10]) / 2, (p[k + 8] + p[k + 11]) / 2);
      d.subVectors(o.position, d).normalize();
      up.set(p[k + 3] - p[k] + p[k + 9] - p[k + 6], p[k + 4] - p[k + 1] + p[k + 10] - p[k + 7], p[k + 5] - p[k + 2] + p[k + 11] - p[k + 8]);
      side.crossVectors(up, d).normalize();
      up.crossVectors(d, side);
      o.quaternion.setFromRotationMatrix(m.makeBasis(side, up, d));
    }
    this.figure.sync();
  }

  /** The middle of it, row by row, for the tests. */
  get middle(): THREE.Vector3[] {
    const { p } = this;
    return WIDE.map((_, r) => new THREE.Vector3((p[r * 6] + p[r * 6 + 3]) / 2, (p[r * 6 + 1] + p[r * 6 + 4]) / 2, (p[r * 6 + 2] + p[r * 6 + 5]) / 2));
  }

  hide() {
    this.figure.sync(false);
  }

  dispose() {
    this.figure.dispose();
  }
}
