import * as THREE from 'three';

/** Some triangles of a model, and how far they are from where it is measured from. */
export interface Shell {
  position: ArrayLike<number>;
  /** Corners, three to a triangle, from `from` up to `to`. */
  index: ArrayLike<number>;
  from: number;
  to: number;
  at: readonly [number, number, number];
}

/** How fine it is worked out. */
const CELL = 0.04;
/** Cells of air around it. */
const AIR = 4;
const FAR = 1e9;

/**
 * A model as something that can be bumped into: how far any place is from its surface, and which way is out. Worked out once,
 * from its real triangles. Whatever is between the front and the back of a camera counts as camera.
 */
export class Solid {
  private readonly low: [number, number, number];
  private readonly n: [number, number, number];
  private readonly far: Float32Array;

  constructor(shells: readonly Shell[]) {
    const low = [FAR, FAR, FAR];
    const high = [-FAR, -FAR, -FAR];
    for (const s of shells) {
      for (let i = s.from; i < s.to; i++) {
        for (let a = 0; a < 3; a++) {
          const v = s.position[s.index[i] * 3 + a] + s.at[a];
          low[a] = Math.min(low[a], v);
          high[a] = Math.max(high[a], v);
        }
      }
    }
    this.low = low.map((v) => v - AIR * CELL) as [number, number, number];
    this.n = high.map((v, a) => Math.ceil((v - low[a]) / CELL) + 2 * AIR + 1) as [number, number, number];
    this.far = this.measure(this.fill(shells));
  }

  /** Which cells are inside: for every place seen from the front, all from the first to the last there is of it. */
  private fill(shells: readonly Shell[]): Uint8Array {
    const { low, n } = this;
    const front = new Float32Array(n[0] * n[1]).fill(-FAR);
    const back = new Float32Array(n[0] * n[1]).fill(FAR);
    const p = new Float64Array(9);
    for (const { position, index, from, to, at } of shells) {
      for (let i = from; i < to; i += 3) {
        for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) p[c * 3 + a] = (position[index[i + c] * 3 + a] + at[a] - low[a]) / CELL;
        // Dots all over the triangle, close enough together that none of the cells it covers is missed.
        const long = Math.max(Math.hypot(p[3] - p[0], p[4] - p[1]), Math.hypot(p[6] - p[0], p[7] - p[1]), Math.hypot(p[6] - p[3], p[7] - p[4]));
        const steps = Math.ceil(long * 1.5) || 1;
        for (let u = 0; u <= steps; u++) {
          for (let v = 0; v <= steps - u; v++) {
            const [k, l] = [u / steps, v / steps];
            const m = 1 - k - l;
            const cell = Math.round(p[0] * m + p[3] * k + p[6] * l) + n[0] * Math.round(p[1] * m + p[4] * k + p[7] * l);
            const z = p[2] * m + p[5] * k + p[8] * l;
            if (z > front[cell]) front[cell] = z;
            if (z < back[cell]) back[cell] = z;
          }
        }
      }
    }
    const full = new Uint8Array(n[0] * n[1] * n[2]);
    front.forEach((to, cell) => {
      for (let z = Math.round(back[cell]); z <= Math.round(to); z++) full[cell + n[0] * n[1] * z] = 1;
    });
    return full;
  }

  /** How far every cell is from the surface, in metres, and less than nothing inside. */
  private measure(full: Uint8Array): Float32Array {
    const out = this.nearest(full, 1);
    const inside = this.nearest(full, 0);
    return out.map((d, i) => (Math.sqrt(d) - Math.sqrt(inside[i]) + (d ? -0.5 : 0.5)) * CELL);
  }

  /** The square of how many cells it is to the nearest one that is `what`: along one axis, then the next (Felzenszwalb and Huttenlocher). */
  private nearest(full: Uint8Array, what: number): Float32Array {
    const { n } = this;
    const d = Float32Array.from(full, (v) => (v === what ? 0 : 1e6));
    const step = [1, n[0], n[0] * n[1]];
    const most = Math.max(...n);
    const [f, z] = [new Float64Array(most), new Float64Array(most + 1)];
    const v = new Int32Array(most);
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      for (let i = 0; i < n[b]; i++) {
        for (let j = 0; j < n[c]; j++) {
          const at = i * step[b] + j * step[c];
          for (let q = 0; q < n[a]; q++) f[q] = d[at + q * step[a]];
          let k = 0;
          v[0] = 0;
          z[0] = -FAR;
          z[1] = FAR;
          for (let q = 1; q < n[a]; q++) {
            let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
            while (s <= z[k]) {
              k--;
              s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
            }
            v[++k] = q;
            z[k] = s;
            z[k + 1] = FAR;
          }
          k = 0;
          for (let q = 0; q < n[a]; q++) {
            while (z[k + 1] < q) k++;
            d[at + q * step[a]] = (q - v[k]) ** 2 + f[v[k]];
          }
        }
      }
    }
    return d;
  }

  /** How far a place is from the surface, and the way out in `out` if it is given. Too far away to matter is Infinity. */
  distance(x: number, y: number, z: number, out?: THREE.Vector3): number {
    const { low, n, far } = this;
    const u = (x - low[0]) / CELL;
    const v = (y - low[1]) / CELL;
    const w = (z - low[2]) / CELL;
    if (!(u >= 0 && v >= 0 && w >= 0 && u < n[0] - 1 && v < n[1] - 1 && w < n[2] - 1)) return Infinity;
    const i = u | 0;
    const j = v | 0;
    const k = w | 0;
    const a = u - i;
    const b = v - j;
    const c = w - k;
    const at = i + n[0] * (j + n[1] * k);
    const dy = n[0];
    const dz = n[0] * n[1];
    // Between the eight cells around it.
    const p = far[at];
    const q = far[at + dy];
    const r = far[at + dz];
    const s = far[at + dy + dz];
    const px = far[at + 1] - p;
    const qx = far[at + dy + 1] - q;
    const rx = far[at + dz + 1] - r;
    const sx = far[at + dy + dz + 1] - s;
    const e = p + px * a;
    const f = q + qx * a;
    const g = r + rx * a;
    const h = s + sx * a;
    const near = e + (f - e) * b;
    const back = g + (h - g) * b;
    if (out) {
      out.set((px + (qx - px) * b) * (1 - c) + (rx + (sx - rx) * b) * c, (f - e) * (1 - c) + (h - g) * c, back - near);
      const l = out.length();
      if (l > 1e-6) out.divideScalar(l);
      else out.set(0, 1, 0);
    }
    return near + (back - near) * c;
  }
}
