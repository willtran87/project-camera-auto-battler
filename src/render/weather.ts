import type { MoodId, SetId } from '../data/choices';
import type { Figure, ModelBatch } from './batch';

/** How wide and high a clump of drops or seeds is, as built by blender/build_life.py. */
const WIDE = 15;
const RAIN_HIGH = 5;
const GLITTER_HIGH = 4.6;

export type Weather = 'rain' | 'fireflies' | 'seeds' | 'glitter' | 'dust' | null;

/** What is in the air, going by where a round is shot and in what light. */
export function weatherFor(set: SetId, mood: MoodId | 'morning'): Weather {
  if (mood === 'storm') return 'rain';
  if (set === 'concert' || (set === 'studio' && mood === 'night')) return 'glitter';
  if (set === 'safari') return 'seeds';
  if (set === 'street' && (mood === 'dusk' || mood === 'night')) return 'fireflies';
  return set === 'studio' ? 'dust' : null;
}

/** Rain, fireflies, grass seeds, glitter and the dust in the light of a lamp. A few clumps of each, going round and round. */
export class Air {
  private figures: { f: Figure; step: (o: Figure['root'], t: number) => void }[] = [];
  private t = 0;
  private now: Weather = null;

  constructor(private readonly batch: ModelBatch) {}

  get count() {
    return this.figures.length;
  }

  show(what: Weather) {
    if (what === this.now) return;
    const ids = { rain: ['air_rain', 'air_splash', 'air_puddles'], fireflies: ['air_firefly'], seeds: ['air_seeds'], glitter: ['air_glitter'], dust: ['air_dust'] };
    // Not everything may have been downloaded yet. Ask again next time.
    if (what && !ids[what].every((id) => this.batch.has(id))) return;
    this.clear();
    this.now = what;
    if (!what) return;
    this[what]();
    this.update(0);
  }

  clear() {
    for (const { f } of this.figures) f.dispose();
    this.figures = [];
    this.now = null;
  }

  update(dt: number) {
    if (!this.figures.length) return;
    this.t += dt;
    for (const { f, step } of this.figures) {
      step(f.root, this.t);
      f.sync();
    }
  }

  private add(id: string, step: (o: Figure['root'], t: number) => void) {
    this.figures.push({ f: this.batch.spawn(id), step });
  }

  private rain() {
    // Two clumps side by side, and two more above them that arrive as those go through the floor.
    for (const x of [-4.4, 4.4]) for (const row of [0, 1]) {
      this.add('air_rain', (o, t) => {
        const y = (((row + (x > 0 ? 0.5 : 0)) * RAIN_HIGH - t * 12) % (2 * RAIN_HIGH) + 2 * RAIN_HIGH) % (2 * RAIN_HIGH) - RAIN_HIGH;
        // Slanting a little, so they also move sideways on their way down.
        o.position.set(x + y * 0.09, y, -0.4);
        o.scale.set(1.05, 1, 1.55);
      });
    }
    for (const i of [0, 1]) {
      this.add('air_splash', (o, t) => {
        const k = (t * 2.3 + i * 0.5) % 1;
        o.rotation.y = i * Math.PI;
        o.position.y = 0.012;
        o.scale.set(1, Math.max(0.001, Math.sin(Math.PI * k)), 1);
      });
    }
    this.add('air_puddles', (o) => o.position.setY(0.004));
  }

  /** Clumps drifting past one after another. */
  private drift(id: string, speed: number, bob: number) {
    for (const i of [0, 1]) {
      this.add(id, (o, t) => {
        o.position.set((((t * speed + i * WIDE) % (2 * WIDE)) + 2 * WIDE) % (2 * WIDE) - WIDE, 0.2 + Math.sin(t * 0.7 + i * 2) * bob, 0);
      });
    }
  }

  private seeds() {
    this.drift('air_seeds', 0.62, 0.24);
  }

  private dust() {
    this.drift('air_dust', 0.11, 0.12);
  }

  private fireflies() {
    for (const i of [0, 1]) {
      this.add('air_firefly', (o, t) => {
        o.rotation.y = i * Math.PI;
        o.position.set(Math.sin(t * 0.31 + i * 2) * 0.8, Math.sin(t * 0.7 + i) * 0.2 - 0.1 * i, Math.cos(t * 0.23 + i) * 0.5);
      });
    }
  }

  private glitter() {
    for (const i of [0, 1]) {
      this.add('air_glitter', (o, t) => {
        o.position.set(Math.sin(t * 0.4 + i) * 0.35, ((i * GLITTER_HIGH - t * 0.42) % (2 * GLITTER_HIGH) + 2 * GLITTER_HIGH) % (2 * GLITTER_HIGH) - GLITTER_HIGH, 0);
        o.rotation.y = i * Math.PI;
      });
    }
  }
}
