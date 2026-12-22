import * as THREE from 'three';
import { sound } from '../audio';
import { say } from '../voices';
import { UNITS, unitDef } from '../data/units';
import { UnitView } from '../render/unitView';
import type { App } from './app';
import { pick, shuffle } from './util';

/** The cameras that pose behind the title and beside the results. */
export class TitleGroup {
  lineup: UnitView[] = [];
  /** The cameras on the title screen, chosen up front so they can be loaded first. */
  cast = shuffle(UNITS.map((u) => u.id)).slice(0, 9);

  stuntIn = 3;

  constructor(private readonly app: App) {}

  /** A group portrait: a random pick, tall ones at the back. The first pick was made before loading. */
  assemble() {
    const { app } = this;
    this.clear();
    if (app.ready) this.cast = shuffle(UNITS.map((u) => u.id)).slice(0, 9);
    for (const id of this.cast) this.lineup.push(new UnitView(id, app.stage.cameras, 1, app.ready ? app.profile.looks : undefined));
    this.pose();
  }

  clear() {
    for (const v of this.lineup) v.dispose();
    this.lineup = [];
  }

  /** Two rows across a wide screen, three short ones on an upright one. */
  pose() {
    const upright = innerWidth < innerHeight;
    this.lineup.forEach((v, i) => {
      const back = i < 4;
      const x = upright ? ((i % 3) - 1) * 1.95 + (Math.floor(i / 3) % 2 ? 0.2 : -0.2) : back ? (i - 1.5) * 2.05 : (i - 6) * 1.95;
      v.put(new THREE.Vector3(x, 0, upright ? Math.floor(i / 3) * 2.9 - 3 : back ? 0.4 : 2.6));
      v.face(-x * 0.07, true);
    });
  }

  /** `at` is where the pointer is on the table. */
  update(dt: number, at: THREE.Vector3 | null) {
    this.stunts(dt);
    for (const v of this.lineup) v.watch(at && at.distanceTo(v.root.position) < 5 ? at : null);
  }

  /** The cast of the title screen can't stand still for a photo. */
  private stunts(dt: number) {
    if ((this.stuntIn -= dt) > 0) return;
    this.stuntIn = 1.6 + Math.random() * 2.4;
    const v = pick(this.lineup);
    if (!v) return;
    if (Math.random() < 0.4) {
      // Takes a picture of whoever is next to it.
      const other = pick(this.lineup.filter((o) => o !== v));
      v.faceTowards(other.root.position.x - v.root.position.x, 1.5);
      setTimeout(() => {
        if (!this.lineup.includes(v)) return;
        v.recoil();
        this.app.stage.fx.pop(v.muzzleWorld(), 1.1, '#ffffff', 0.2);
        other.perform();
        setTimeout(() => v.face(-v.root.position.x * 0.07), 700);
      }, 420);
    } else v.perform();
  }

  /** Clicking someone in the line-up makes them show off. */
  poke(x: number, y: number) {
    const v = this.app.stage.pick(x, y, this.lineup.map((value) => ({ at: value.centre(), r: 0.75 * value.size, value })));
    if (!v) return;
    v.cast();
    v.perform('hop');
    sound.shot(unitDef(v.id).brand);
    say(v.id, 'hello');
    this.app.stage.fx.pop(v.muzzleWorld(), 1.5, '#ffffff', 0.24);
    this.app.overlay.float(v.centre().add(new THREE.Vector3(0, 0.9, 0)), unitDef(v.id).name, 'name');
  }

  /** The player's last team lines up beside the results, or on the podium if it won. */
  curtainCall() {
    const team = this.app.me.units.filter((u) => u.cell !== null);
    if (this.app.me.place === 1) return void (this.lineup = this.app.winners.start(team));
    // Everybody else packs up, if what they need for that has arrived.
    if (team.length && this.app.stage.cameras.has('lose_case')) return void (this.lineup = this.app.packing.start(team, this.app.me.place ?? 8));
    const front = Math.ceil(team.length / 2);
    team.forEach((u, i) => {
      const v = new UnitView(u.id, this.app.stage.cameras, u.star, this.app.profile.looks);
      v.wear(u.items);
      const [slot, n, z] = i < front ? [i, front, 2.6] : [i - front, team.length - front, 0.2];
      v.put(new THREE.Vector3((slot - (n - 1) / 2) * 1.5, 0, z));
      this.lineup.push(v);
    });
  }
}
