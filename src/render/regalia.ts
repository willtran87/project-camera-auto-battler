import * as THREE from 'three';
import type { Figure, ModelBatch } from './batch';
import type { UnitView } from './unitView';

/** Where each side's standards go: in the back corners of the paper, clear of the marks. */
const CORNER = [new THREE.Vector3(-7.15, 0, -4.75), new THREE.Vector3(7.15, 0, -4.75)];
const APART = 1.1;

export interface Rare {
  team: 0 | 1;
  color: string;
  members: UnitView[];
}

/** What a team gets for the rarest levels of a trait: gold plinths to stand on, and a standard in the colours of the trait. */
export class Regalia {
  private plates: { f: Figure; on: UnitView }[] = [];
  private banners: { pole: Figure; cloth: Figure; up: number }[] = [];
  private key = '';
  private t = 0;

  constructor(private readonly batch: ModelBatch) {}

  /** Say who has earned what. Nothing happens if that is what is there already. */
  set(list: readonly Rare[]) {
    if (list.length && !['rare_plate', 'rare_banner', 'rare_cloth'].every((id) => this.batch.has(id))) return;
    const key = list.map((r) => `${r.team}${r.color}`).join();
    const now = new Set(list.flatMap((r) => r.members));
    this.plates = this.plates.filter((p) => {
      if (now.delete(p.on)) return true;
      p.f.dispose();
      return false;
    });
    for (const on of now) this.plates.push({ f: this.batch.spawn('rare_plate'), on });
    if (key === this.key) return;
    this.key = key;
    for (const b of this.banners) [b.pole, b.cloth].forEach((f) => f.dispose());
    const nth = [0, 0];
    this.banners = list.map((r) => {
      const pole = this.batch.spawn('rare_banner');
      const cloth = this.batch.spawn('rare_cloth');
      cloth.tint(new THREE.Color(r.color));
      const side = r.team ? 1 : -1;
      pole.root.position.copy(CORNER[r.team]);
      pole.root.position.x -= side * APART * nth[r.team]++;
      pole.root.rotation.y = -side * 0.22;
      cloth.root.position.set(0, 2.92, 0.03);
      pole.root.add(cloth.root);
      return { pole, cloth, up: 0 };
    });
  }

  update(dt: number) {
    if (!this.plates.length && !this.banners.length) return;
    this.t += dt;
    for (const { f, on } of this.plates) {
      const { x, z } = on.root.position;
      f.root.position.set(x, Math.max(0, on.root.position.y - 0.04), z);
      f.root.scale.setScalar(on.size);
      f.nodes.Rim.rotation.y = this.t * 0.7;
      f.sync(!on.gone && !on.held);
    }
    this.banners.forEach((b, i) => {
      b.up = Math.min(1, b.up + dt * 1.6);
      const k = 1 + 2.4 * (b.up - 1) ** 3 + 1.4 * (b.up - 1) ** 2;
      b.pole.root.scale.setScalar(Math.max(0.001, 0.78 * k));
      b.cloth.root.rotation.x = Math.sin(this.t * 1.6 + i) * 0.07 + 0.04;
      b.cloth.root.rotation.y = Math.sin(this.t * 1.1 + i * 2) * 0.09;
      b.pole.root.updateMatrixWorld();
      b.pole.follow(true);
      b.cloth.follow(true);
    });
  }

  clear() {
    this.set([]);
  }
}
