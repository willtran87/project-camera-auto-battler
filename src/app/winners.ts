import * as THREE from 'three';
import { sound } from '../audio';
import type { Figure } from '../render/batch';
import { UnitView } from '../render/unitView';
import type { App } from './app';
import { CONFETTI } from './util';

/** Where the front edge of the podium is, and how high its two steps are. */
const EDGE = 3.7;
const LOW = 0.4;
const HIGH = 0.95;
/** When the cup lands, in seconds from the start. */
const LANDS = 1.15;

/** The prize-giving: the team on a podium, a golden cup out of the sky, confetti and a row of photographers. All built in Blender. */
export class Winners {
  private props: Figure[] = [];
  private cup: Figure | null = null;
  private crowd: { f: Figure; next: number; up: number }[] = [];
  private t = 0;
  private landed = false;
  private volley = 0;

  constructor(private readonly app: App) {}

  /** Set the scene, and put the team in its places. */
  start(team: { id: string; star: number; items: string[] }[]): UnitView[] {
    const { stage, profile } = this.app;
    this.clear();
    this.t = 0;
    this.volley = 0;
    this.landed = false;
    const put = (id: string, x: number, y: number, z: number, turn = 0, size = 1) => {
      const f = stage.cameras.spawn(id);
      f.root.position.set(x, y, z);
      f.root.rotation.y = turn;
      f.root.scale.setScalar(size);
      f.sync();
      this.props.push(f);
      return f;
    };
    put('win_podium', 0, 0, EDGE);
    put('win_cannon', -4.75, 0, EDGE - 0.6);
    // Turned right round, so that both fire inwards.
    put('win_cannon', 4.75, 0, EDGE - 0.6, Math.PI);
    this.cup = put('win_cup', 0, 30, EDGE - 4.3, 0, 1.12);
    for (const [i, [x, z]] of ([[-3.5, 7.1], [-4.9, 6.2], [3.5, 7.1], [4.9, 6.2]] as const).entries()) {
      const id = i % 2 ? 'move_tourist2' : 'move_tourist';
      if (!stage.side.has(id)) continue;
      const f = stage.side.spawn(id);
      f.root.position.set(x, 0, z);
      f.root.rotation.y = Math.atan2(-x, EDGE - 3 - z);
      f.root.scale.setScalar(0.95);
      f.sync();
      this.crowd.push({ f, next: LANDS + 0.2 + i * 0.23, up: 0 });
    }
    // The front row stands on the low step. The back row leaves room in the middle for the cup.
    const front = Math.ceil(team.length / 2);
    stage.dim(0.85);
    return team.map((u, i) => {
      const v = new UnitView(u.id, stage.cameras, u.star, profile.looks);
      v.wear(u.items);
      const back = i >= front;
      const n = back ? team.length - front : front;
      const slot = (back ? i - front : i) - (n - 1) / 2;
      const gap = Math.min(1.5, 7.4 / Math.max(1, n));
      // Side by side in front, either side of the cup behind.
      const x = back ? (slot < 0 || (slot === 0 && team.length % 4 > 1) ? -1 : 1) * (1.55 + (Math.ceil(Math.abs(slot) + 0.01) - 1) * 1.25) : slot * gap;
      v.put(new THREE.Vector3(x, back ? HIGH : LOW, EDGE - (back ? 4.2 : 1.3)));
      v.face(-x * 0.06, true);
      return v;
    });
  }

  get on() {
    return this.props.length > 0;
  }

  update(dt: number, team: readonly UnitView[]) {
    if (!this.on) return;
    const { stage } = this.app;
    this.t += dt;
    const { t } = this;
    const cup = this.cup!.root;
    const fall = Math.min(1, Math.max(0, (t - LANDS + 0.55) / 0.55));
    const since = t - LANDS;
    cup.position.y = HIGH + 12 * (1 - fall * fall) + (since > 0 ? Math.abs(Math.sin(since * 9)) * 0.35 * Math.exp(-since * 5) : 0);
    cup.rotation.y = since > 0 ? Math.sin(since * 0.7) * 0.5 : 0;
    this.cup!.sync();
    if (since > 0 && !this.landed) {
      this.landed = true;
      sound.smash();
      stage.jolt(0.9);
      stage.dim(0);
      stage.fx.blast(new THREE.Vector3(0, HIGH, cup.position.z), 1.9, '#ffd36b');
      stage.fx.pop(new THREE.Vector3(0, HIGH + 1.9, cup.position.z + 0.6), 4.2, '#fff1c2', 0.5);
      for (const v of team) v.cheer();
    }
    if (since > 0.15 + this.volley * 1.25 && this.volley < 5) {
      for (const s of [-1, 1]) {
        const at = new THREE.Vector3(s * 4.5, 1.05, EDGE - 0.6);
        stage.fx.pop(at, 1.3, '#ffffff', 0.2);
        stage.fx.confetti(at, 26, CONFETTI, new THREE.Vector3(-s * 2.6, 3.4, 0.4));
      }
      sound.thump();
      this.volley++;
    }
    for (const c of this.crowd) {
      c.up += ((t > c.next - 0.7 ? 1 : 0) - c.up) * Math.min(1, dt * 8);
      c.f.nodes.Arm.rotation.x = -0.75 * c.up;
      c.f.root.position.y = this.landed ? Math.abs(Math.sin(t * 4 + c.f.root.position.x)) * 0.05 : 0;
      c.f.sync();
      if (t < c.next) continue;
      stage.fx.pop(c.f.root.localToWorld(new THREE.Vector3(0.07, 1.3, 0.45)), 1.25, '#ffffff', 0.26);
      if (t < 9) sound.shutter();
      c.next = t + (t < 9 ? 0.5 + Math.random() * 1.1 : 3 + Math.random() * 5);
    }
  }

  clear() {
    for (const f of [...this.props, ...this.crowd.map((c) => c.f)]) f.dispose();
    this.props = [];
    this.crowd = [];
    this.cup = null;
  }
}
