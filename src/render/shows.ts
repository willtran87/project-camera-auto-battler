import * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';
import type { UnitView } from './unitView';

/** Enough for a camera spraying frames next to everybody else's props. */
const MOST = 56;
/** Seconds to spring up and to shrink away. Nothing here is see-through. */
const IN = 0.15;
const OUT = 0.14;
/** Turns the face of a prop up towards the viewer, who looks down on the table. */
const LEAN = -0.55;

/** Moves a prop. `t` is its age in seconds. May return how much bigger or smaller to draw it. */
type Step = (o: THREE.Object3D, t: number, nodes: Figure['nodes']) => number | void;

interface Act {
  figure: Figure;
  t: number;
  life: number;
  size: number;
  step: Step;
  stays: () => boolean;
}

/** Springs a little past its size on the way in. */
const spring = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

/** The props that abilities bring on, modelled in Blender by blender/build_fx.py. */
export class Shows {
  private live: Act[] = [];

  constructor(private readonly batch: ModelBatch) {}

  /** Bring a prop on for `life` seconds. It leaves early once `stays` says no. */
  play(id: string, life: number, size: number, step: Step, stays: () => boolean = () => true) {
    if (this.live.length >= MOST || !this.batch.has(id)) return;
    const act: Act = { figure: this.batch.spawn(id), t: 0, life, size, step, stays };
    this.live.push(act);
    this.draw(act);
  }

  private draw(a: Act) {
    const o = a.figure.root;
    const grow = a.step(o, a.t, a.figure.nodes) ?? 1;
    // Short acts have less time for coming and going.
    const share = Math.min(1, a.life / (3 * (IN + OUT)));
    const k = spring(Math.min(1, (a.t + 0.03) / (IN * share))) * Math.min(1, (a.life - a.t) / (OUT * share));
    o.scale.setScalar(Math.max(0.001, a.size * grow * k));
    a.figure.sync();
  }

  update(dt: number) {
    if (!this.live.length) return;
    this.live = this.live.filter((a) => {
      a.t += dt;
      if (!a.stays()) a.life = Math.min(a.life, a.t + OUT);
      if (a.t >= a.life) {
        a.figure.dispose();
        return false;
      }
      this.draw(a);
      return true;
    });
  }

  clear() {
    for (const a of this.live) a.figure.dispose();
    this.live = [];
  }

  get count() {
    return this.live.length;
  }
}

/** Who is involved in an ability, and a way to bring its prop on. */
export interface Moment {
  me: UnitView;
  them: UnitView;
  play(life: number, size: number, step: Step, stays?: () => boolean): void;
  /** How often it had been used before. */
  turn?: number;
}

export interface Look {
  /** The light that goes with it. */
  light: string;
  /** As soon as the ability is used. */
  cast?(s: Moment): void;
  /** For everything it sends at another camera. Takes the place of the ball of light unless `lit`. */
  thrown?(s: Moment, to: UnitView, dur: number): void;
  lit?: boolean;
  /** Something is going to happen on a spot on the table, `dur` seconds from now or for as long. */
  aim?(s: Moment, at: THREE.Vector3, dur: number): void;
  /** Around a camera. */
  ring?(s: Moment, on: UnitView): void;
  /** Straight across the table. */
  line?(s: Moment, from: THREE.Vector3, dir: THREE.Vector3, dur: number): void;
  /** On every camera its damage reaches. */
  hit?(s: Moment, on: UnitView): void;
  /** Round a camera that can't get out. */
  fence?(s: Moment, on: UnitView, dur: number): void;
}

const v = new THREE.Vector3();
const up = (o: THREE.Object3D, on: UnitView, gap: number) => {
  on.top(o.position);
  o.position.y += gap;
};
const here = (on: UnitView) => () => !on.gone;

/** Floats over a camera while something lasts. `turn` is what makes it more than a sign. */
const over = (life: number, size: number, turn: Step, gap = 1.05) => (s: Moment, on = s.me) =>
  s.play(life, size, (o, t, nodes) => {
    up(o, on, gap * Math.max(1, size * 0.8) + Math.sin(t * 5) * 0.05);
    o.rotation.set(LEAN, 0, 0);
    return turn(o, t, nodes);
  }, here(on));

/** Comes down on the target's head after `at` seconds, bounces and topples off. */
const bonk = (at: number, size: number, gap: number) => (s: Moment) =>
  s.play(at + 0.65, size, (o, t) => {
    const fall = Math.min(1, t / at);
    const off = Math.max(0, (t - at) / 0.65);
    up(o, s.them, gap + 1.7 * (1 - fall * fall) + Math.sin(Math.PI * Math.min(1, off * 1.4)) * 0.4 - off * 0.3);
    o.position.x += off * 0.55;
    o.rotation.set(LEAN * 0.7, 0, 0.7 * (1 - fall) - off * 1.5);
  });

/** Flies from the caster to whoever it is meant for. */
const fly = (size: number, arc: number, spin: readonly [number, number, number], grow = 0) => (s: Moment, to: UnitView, dur: number) => {
  const from = s.me.centre(new THREE.Vector3());
  // Long enough on the way to be seen, even when the shot itself is quick.
  s.play(dur + 0.1, size, (o, t) => {
    const k = Math.min(1, t / dur);
    o.position.lerpVectors(from, to.centre(v), k);
    o.position.y += Math.sin(Math.PI * k) * arc;
    o.rotation.set(LEAN + spin[0] * t, spin[1] * t, spin[2] * t);
    return 1 + grow * k;
  });
};

/** Lies or stands on the table. */
const lay = (o: THREE.Object3D, at: THREE.Vector3, y = 0.03) => {
  o.position.set(at.x, at.y + y, at.z);
  o.rotation.set(0, 0, 0);
};
/** Between the marks, where no camera stands. */
const beside = (at: THREE.Vector3) => new THREE.Vector3(at.x, at.y, at.z + 0.98);

const wobble = (speed: number, by: number): Step => (o, t) => void (o.rotation.z = Math.sin(t * speed) * by);
const wheel = (speed: number): Step => (o, t) => void (o.rotation.z = -t * speed);
const twirl = (speed: number): Step => (o, t) => void (o.rotation.y = t * speed);

/** One slide after another: the volcano, the family, the dog. `turn` counts them, starting with 0. */
const slides = (s: Moment) => {
  const now = (s.turn ?? 0) % 3;
  s.play(1.9, 1.9, (o, t, nodes) => {
    up(o, s.me, 1.25);
    o.rotation.set(LEAN, 0, 0);
    // The one before is still in the gate until the tray has moved on.
    const on = t < 0.28 ? (now + 2) % 3 : now;
    for (const i of [0, 1, 2]) nodes[`Slide${i + 1}`].scale.setScalar(i === on ? 1 : 0.0001);
  }, here(s.me));
};

/** What every camera's ability looks like. The props are called fx_<camera id>. */
export const LOOKS: Record<string, Look> = {
  // One gold
  aewon: { light: '#ffcf5a', cast: over(4, 1, (o, t) => void (o.rotation.z = -Math.floor(t * 5) * 0.55 - Math.min(1, ((t * 5) % 1) * 4) * 0.55)) },
  rxhundo: { light: '#ff9d5c', thrown: fly(0.95, 0.15, [0, 0, 14]) },
  instacks: { light: '#ff7fa8', thrown: fly(1.25, 1.1, [0, 0, 0]) },
  onestepp: { light: '#ffffff', thrown: (s, to, dur) => fly(1.15, 0.9, [0, 0, Math.sin(dur) * 20])(s, to, dur) },
  zero12: {
    light: '#58c4ff',
    cast: (s) => s.play(4, 1.75 * s.me.size, (o, t) => {
      s.me.centre(o.position);
      o.rotation.set(Math.sin(t * 2.1) * 0.5, t * 1.8, Math.cos(t * 1.7) * 0.4);
    }, here(s.me)),
  },
  kay1000: { light: '#ffe08a', cast: bonk(0.2, 1.35, 0.35) },
  brownee: { light: '#ffd24a', cast: bonk(0.2, 1.4, 0.3) },
  rolly: { light: '#f0a35e', thrown: fly(1.2, 0.25, [0, 0, 24]), lit: true },
  see920: { light: '#ff5a5a', lit: true, thrown: (_s, to) => over(3.2, 0.95, wobble(3, 0.16))(_s, to) },
  funsavior: { light: '#ffb3d1', thrown: fly(1.1, 1.1, [0, 5, 0]) },

  // Two gold
  coolpicks: { light: '#fff2b8', thrown: fly(0.9, 2.5, [0, 2, 0.8], 0.8) },
  eff3: { light: '#ffcf5a', cast: over(0.95, 1.25, (o, t) => void (o.rotation.z = -Math.floor(Math.max(0, t - 0.1) / 0.12) * 0.52)) },
  queue2: {
    light: '#8fe0ff',
    cast: (s) => s.play(0.95, 1.9, (o, t) => {
      const k = Math.min(1, t / 0.18);
      s.me.centre(o.position).lerp(s.them.centre(v), k);
      o.position.x += 0.12;
      o.position.y += 0.35;
      o.position.z += 0.85 * k;
      o.rotation.set(LEAN, 0, Math.sin(t * 9) * 0.12);
    }),
  },
  tuff: {
    light: '#ff8a3c',
    cast: (s) => s.play(4, 1.05 * s.me.size, (o, t) => {
      o.position.copy(s.me.root.position).setY(s.me.root.position.y + 0.5 * s.me.size + Math.sin(t * 3.4) * 0.07);
      o.rotation.set(Math.sin(t * 2.6) * 0.1, t * 0.7, Math.cos(t * 2.2) * 0.1);
    }, here(s.me)),
  },
  tripp35: {
    light: '#ffe169',
    ring: (s, on) => s.play(0.75, 1.15, (o, t) => {
      up(o, on, Math.max(0.05, 1.5 - (t / 0.5) ** 2 * 1.45));
      o.rotation.set(LEAN * 0.5, t * 9, 0);
    }, here(on)),
  },
  miny4: {
    light: '#6fb4ff',
    cast: (s) => s.play(3, 1.05, (o, t) => {
      s.me.centre(o.position);
      o.rotation.set(0.16, -t * 7, 0.1);
    }, here(s.me)),
  },
  soffort: { light: '#8ff0cf', thrown: fly(1.2, 1, [0, 6, 0]) },
  zee9: { light: '#ffd23c', thrown: fly(0.72, 0.12, [0, 0, 0]) },

  // Three gold
  alfa7: { light: '#58f08c', cast: over(4, 1.25, (o, t) => void (o.rotation.y = Math.sin(t * 2.2) * 0.35)) },
  komoodo: {
    light: '#ff4a4a',
    line: (s, from, dir, dur) => s.play(dur, 1.25, (o, t) => {
      o.position.copy(from).setY(0).addScaledVector(dir, (t / dur) * 9);
      o.lookAt(v.copy(o.position).add(dir));
    }),
  },
  six7: {
    light: '#bfe9ff',
    cast: (s) => {
      // Lies flat under the target, then slams up behind it.
      const at = s.them.root.position.clone();
      s.play(0.95, 1.7, (o, t) => {
        const k = Math.min(1, t / 0.3);
        lay(o, at, 0.05);
        o.position.z -= 0.75;
        o.rotation.x = 1.5 * (1 - k ** 4) - (k === 1 ? Math.sin((t - 0.3) * 30) * 0.12 * Math.exp((0.3 - t) * 9) : 0) - 0.12;
      });
    },
  },
  x100vee: { light: '#7ad48c', cast: over(1.7, 1.45, wobble(6, 0.22)) },
  maxx: {
    light: '#58c4ff',
    ring: (s, on) => s.play(0.75, 3.1, (o, t) => {
      lay(o, on.root.position, 0.05);
      o.rotation.y = t * 7;
      return 0.35 + 0.65 * (1 - (1 - Math.min(1, t / 0.35)) ** 3);
    }),
  },
  sxseventea: { light: '#ffd9a0', cast: over(1.5, 1.5, (o, t) => void (o.rotation.z = -0.75 * Math.sin(Math.PI * Math.min(1, t / 1.3)))) },
  fxtree: { light: '#e9edf0', aim: (s, at, dur) => { const spot = beside(at); s.play(dur, 1.1, (o, t) => { lay(o, spot); o.rotation.z = Math.sin(t * 38) * 0.015; }); } },
  ohem1: {
    light: '#5b86ff', lit: true,
    thrown: (s, to) => s.play(0.5, 1.7, (o, t) => {
      up(o, to, 0.55 + 1.9 * (1 - Math.min(1, t / 0.12)));
      o.rotation.set(LEAN * 0.7, 0, 0.1);
    }),
  },
  eyetoi: {
    light: '#ff9b4a',
    cast: (s) => {
      const at = s.them.root.position.clone();
      s.play(0.85, 2.3, (o, t) => {
        // A wave back and forth, the first swing being the one that lands.
        const x = Math.cos((t / 0.25) * Math.PI * 0.5) * 1.5;
        o.position.set(at.x + x, 1.7, at.z + 0.35);
        o.rotation.set(LEAN, 0, -x * 0.4);
      });
    },
  },
  mavick: { light: '#8fd0ff', thrown: fly(1.25, 0.35, [0, 0, 16]) },
  quiksnapp: { light: '#7be07b', cast: over(1.55, 1.55, (o, t) => void (o.position.y += Math.abs(Math.sin((t * Math.PI) / 0.12)) * 0.09)) },
  xpann: {
    light: '#ffb24a',
    ring: (s, on) => s.play(0.85, 2.5, (o, t) => {
      lay(o, on.root.position, 0.55);
      o.rotation.y = -t * 7.5;
      return 0.4 + 0.6 * (1 - (1 - Math.min(1, t / 0.4)) ** 3);
    }),
  },

  // Four gold
  x2dee: {
    light: '#a6d14a',
    line: (s, from, dir) => s.play(0.55, 1.9, (o, t) => {
      o.position.copy(from).addScaledVector(dir, 0.6 + t * 22);
      o.lookAt(v.copy(o.position).add(dir));
      o.rotateZ(t * 16);
    }),
  },
  eozarr5: { light: '#ff7a2e', cast: over(5, 1.15, (o, t) => { o.rotation.y = t * 2; return 1 + t * 0.09 + Math.sin(t * 23) * 0.05; }) },
  eoz5dee: {
    light: '#ffcf5a',
    cast: (s) => s.play(0.85, 1, (o, t) => {
      const k = Math.min(1, t / 0.2);
      lay(o, s.me.root.position, 0.04 + 3.4 * (1 - k * k));
      if (k === 1) o.position.y += Math.abs(Math.sin((t - 0.2) * 18)) * 0.16 * Math.exp((0.2 - t) * 8);
    }),
  },
  emm6: { light: '#ff5a4a', cast: bonk(0.2, 1.3, 0.55) },
  superate: { light: '#ffc47a', cast: over(3.2, 1.25, wheel(7)) },
  bryo: { light: '#6fd6ff', cast: over(1.6, 1.15, twirl(0)) },
  karmah: { light: '#ffb84a', aim: (s, at, dur) => s.play(dur + 0.75, 1.25, (o) => lay(o, at, 0.02)) },
  inspyre: { light: '#ff6a5a', hit: (s, on) => over(4, 1, (o, t) => { up(o, on, 0.45 + Math.max(0, 1.6 - t * 9) + Math.abs(Math.sin(t * 3.2)) * 0.12); o.rotation.set(LEAN * 0.4, t * 1.6, 0); })(s, on) },

  // Five gold
  geefx: {
    light: '#ffe27a',
    aim: (s, at, dur) => s.play(dur + 0.4, 2.9, (o, t) => {
      const k = Math.min(1, t / dur);
      o.position.set(at.x, 1.2 + 1.9 * k, at.z);
      o.rotation.set(LEAN, 0, t * 2.4);
      return 0.35 + 0.65 * k * k + Math.max(0, t - dur) * 1.6;
    }),
  },
  seeem500: { light: '#9fb4ff', aim: (s, at, dur) => { const spot = beside(at); s.play(dur + 0.4, 1.2, (o, t) => { lay(o, spot, 0.03 + Math.max(0, 1 - t * 5) * 1.4); o.rotation.y = Math.sin(t * 2) * 0.12; }); } },
  vrapture: {
    light: '#ffffff',
    cast: (s) => s.play(1.1, 2.7, (o, t, nodes) => {
      up(o, s.me, 1.7);
      const shut = Math.max(0, Math.min(1, (t - 0.28) / 0.12));
      o.rotation.set(LEAN, 0, t > 0.4 ? Math.sin((t - 0.4) * 34) * 0.07 * Math.exp((0.4 - t) * 8) : 0);
      nodes.Arm.rotation.z = 0.62 * (1 - shut ** 3);
    }),
  },
  twentybye: {
    light: '#fff2cf',
    aim: (s, at, dur) => s.play(dur + 1, 1, (o, t) => {
      const k = Math.min(1, t / dur);
      lay(o, at, 9 * (1 - k * k) + 0.05);
      o.rotation.y = (1 - k) * 0.6;
    }),
  },

  six45: {
    light: '#ffd9a0',
    // The mirror hangs over it, trembling, and slams down when the wait is over.
    ring: (s) => s.play(3, 1.7, (o, t, nodes) => {
      up(o, s.me, 1);
      const shut = Math.max(0, Math.min(1, (t - 2.38) / 0.12));
      o.rotation.set(LEAN, 0, t > 1.6 && t < 2.4 ? Math.sin(t * 60) * 0.03 : 0);
      nodes.Arm.rotation.x = -1.25 * (1 - shut ** 3);
    }, here(s.me)),
  },
  meetupp: {
    light: '#7fd0ff', lit: true,
    thrown: (s, to) => s.play(1.5, 1.05, (o, t, nodes) => {
      up(o, to, 0.95 + Math.sin(t * 5) * 0.04);
      o.rotation.set(LEAN, 0, 0);
      // An hour a second. It only feels longer.
      nodes.Hand.rotation.z = -t * 6.28;
    }, here(to)),
  },
  nikkonoss: {
    light: '#6fd6ff',
    aim: (s, at, dur) => s.play(dur, 1.45, (o, t, nodes) => {
      lay(o, at, 0.02);
      nodes.Fish.rotation.y = -t * 1.7;
      nodes.Fish.position.y = Math.max(0, Math.sin(t * 3.3)) * 0.34;
      return 0.4 + 0.6 * (1 - (1 - Math.min(1, t / 0.4)) ** 3);
    }),
  },
  wundx: { light: '#ffcf5a', cast: over(1.5, 1.35, wobble(8, 0.26)) },
  karousel: { light: '#ffe6b0', cast: (s) => slides(s) },
  mewtwo: {
    light: '#ffffff',
    cast: (s) => s.play(0.95, 1.7, (o, t) => {
      up(o, s.me, 1.1);
      o.rotation.set(LEAN, 0, Math.sin(t * 40) * 0.05 * Math.max(0, 0.4 - t));
      return t < 0.3 ? 0.55 + t * 0.5 : 1 + 0.5 * Math.exp((0.3 - t) * 9);
    }),
  },

  // Never for sale
  sinnar: {
    light: '#ffe08a',
    cast: (s) => s.play(1.35, 3, (o, t) => {
      up(o, s.me, 1.2);
      const k = Math.min(1, t / 0.6);
      o.rotation.set(LEAN, 0, Math.sin(k * Math.PI * 1.5) * 0.7 * (t < 0.6 ? 1 : Math.exp((0.6 - t) * 10)));
    }),
  },
  obscura: {
    light: '#ffcf7a',
    cast: (s) => s.play(1.7, 2.6, (o, t) => {
      up(o, s.me, 1.5);
      const k = Math.max(0, Math.min(1, (t - 0.35) / 0.55));
      o.rotation.set(LEAN, 0, Math.PI * k * k * (3 - 2 * k));
    }),
  },
  durzt: {
    light: '#ff6a4a',
    cast: (s) => s.play(1.9, 2.3, (o, t) => {
      up(o, s.me, 1.2);
      o.rotation.set(LEAN, 0, 0);
      // The picture on the paper grows with whoever it is of.
      return 0.55 + 0.65 * Math.max(0, Math.min(1, (t - 0.5) / 0.6)) ** 0.6;
    }),
  },
  panopticam: {
    light: '#ffd23c',
    fence: (s, on, dur) => s.play(dur, 1.02 * on.size, (o, t) => {
      lay(o, on.root.position, Math.max(0, 1 - t * 6) * 2.4);
      o.rotation.y = 0.5;
    }, here(on)),
  },
};
