import * as THREE from 'three';
import { sound } from '../audio';
import type { Figure } from '../render/batch';
import { UnitView } from '../render/unitView';
import { say } from '../voices';
import type { App } from './app';

/** Where the open case stands on its trolley, and how high the foam in it is. */
const CASE = new THREE.Vector3(0, 0, -1.7);
const FOAM = 1.12;
/** Seats in the case, and when each is taken, in seconds. */
const SEATS = [{ x: 0.05, at: 2.4 }, { x: -0.95, at: 6.2 }, { x: 0.95, at: 10.4 }];
const LAMP = new THREE.Vector3(2.75, 0, -0.3);

/** The end of a run that somebody else won: the lights go down and the team starts to pack. All built in Blender. */
export class Packing {
  private props: Figure[] = [];
  private lamp: Figure | null = null;
  private leaving: { v: UnitView; at: number; step: number; x: number }[] = [];
  private t = 0;
  private sighIn = 1;

  constructor(private readonly app: App) {}

  get on() {
    return this.props.length > 0;
  }

  start(team: { id: string; star: number; items: string[] }[], place: number): UnitView[] {
    const { stage, profile } = this.app;
    this.clear();
    this.t = 0;
    this.sighIn = 1;
    const put = (id: string, x: number, z: number, turn = 0, size = 1) => {
      if (!stage.cameras.has(id)) return null;
      const f = stage.cameras.spawn(id);
      f.root.position.set(x, 0, z);
      f.root.rotation.y = turn;
      f.root.scale.setScalar(size);
      f.sync();
      this.props.push(f);
      return f;
    };
    put('lose_case', CASE.x, CASE.z);
    // The lid leans well back, and it has something to say.
    stage.sharpTo = CASE.z - 2.2;
    // Its arm reaches in over the team.
    this.lamp = put('lose_lamp', LAMP.x, LAMP.z, Math.PI);
    // Far enough back and to the front for the team to hide neither sign, and for nobody to have a cup before its lens.
    put('lose_box', -3.2, -2, 0.3);
    put('lose_film', -1.6, 4.2, 0.1, 0.85);
    // Just missed it is still something.
    if (place <= 4) put('lose_second', 2.2, 4.75, -0.2, 0.8);
    stage.dim(0.55);
    if (this.lamp) stage.fx.spotlight(new THREE.Vector3(LAMP.x - 1.02, 0, LAMP.z + 1.1), 2.3, 3600, '#ffe2ae', 5000);
    // A few of them fit in one row, which leaves the case in sight.
    const front = team.length <= 4 ? team.length : Math.ceil(team.length / 2);
    const views = team.map((u, i) => {
      const v = new UnitView(u.id, stage.cameras, u.star, profile.looks);
      v.wear(u.items);
      const [slot, n, z] = i < front ? [i, front, 2.7] : [i - front, team.length - front, 0.75];
      const gap = Math.min(1.45, 5.6 / Math.max(1, n));
      v.put(new THREE.Vector3((slot - (n - 1) / 2) * gap, 0, z));
      v.idle(false);
      return v;
    });
    // Those at the back go first, and somebody always stays to see it through.
    const going = views.slice(front).reverse().concat(views.slice(0, front).reverse()).slice(0, Math.min(SEATS.length, team.length - 1));
    this.leaving = this.lamp ? going.map((v, i) => ({ v, at: SEATS[i].at, x: SEATS[i].x, step: 0 })) : [];
    return views;
  }

  update(dt: number, team: readonly UnitView[]) {
    if (!this.on) return;
    this.t += dt;
    const { t } = this;
    if (this.lamp) {
      const { Shade } = this.lamp.nodes;
      Shade.rotation.z = Math.sin(t * 1.35) * 0.16;
      Shade.rotation.x = Math.cos(t * 0.9) * 0.05;
      this.lamp.sync();
    }
    for (const l of this.leaving) {
      if (t < l.at) continue;
      const seat = new THREE.Vector3(CASE.x + l.x, FOAM, CASE.z + 0.05);
      if (l.step === 0) {
        // One last look round, then off to the case.
        l.step = 1;
        l.v.perform('shake');
        say(l.v.id, 'bye');
      } else if (l.step === 1 && t > l.at + 0.8) {
        l.step = 2;
        l.v.walkTo(seat.clone().setY(0).setZ(CASE.z + 1.5), 1.1);
      } else if (l.step === 2 && t > l.at + 1.95) {
        l.step = 3;
        // Over the edge of the case.
        l.v.hopTo(seat, 1.3, 0.45);
      } else if (l.step === 3 && t > l.at + 2.5) {
        l.step = 4;
        l.v.face(0);
        sound.place();
      }
    }
    if ((this.sighIn -= dt) > 0) return;
    this.sighIn = 2.6 + Math.random() * 2.6;
    const here = team.filter((v) => !this.leaving.some((l) => l.v === v && l.step));
    const v = here[Math.floor(Math.random() * here.length)];
    v?.perform(Math.random() < 0.5 ? 'shake' : 'tilt');
  }

  clear() {
    for (const f of this.props) f.dispose();
    this.props = [];
    this.lamp = null;
    this.leaving = [];
    this.app.stage.sharpTo = null;
  }
}
