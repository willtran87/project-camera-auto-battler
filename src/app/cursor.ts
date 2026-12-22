import * as THREE from 'three';
import { sound } from '../audio';
import { ITEM_BY_ID } from '../data/items';
import { unitDef } from '../data/units';
import type { Spot } from '../game/state';
import type { Figure } from '../render/batch';
import { benchPos, boardPos } from '../render/stage';
import { HALF, colOf, rowOf } from '../sim/hex';
import { say } from '../voices';
import type { App } from './app';
import { sameSpot } from './table';

const place = (s: Spot) => ('cell' in s ? boardPos(s.cell) : benchPos(s.bench));
const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** Plays the table from the keyboard: a focus frame that arrow keys move, and Enter to pick up and put down. */
export class Cursor {
  at: Spot | null = null;
  /** The camera being carried, or the piece of kit. */
  holding: number | null = null;
  kit: number | null = null;
  private frame: Figure | null = null;
  /** Going up and down keeps to a line, though every other row is shifted. */
  private x = 0;
  private t = 0;
  private readonly spot = new THREE.Vector3();

  constructor(private readonly app: App) {}

  /** What to do with a key, or false if it means nothing here. */
  key(k: string): boolean {
    const { table } = this.app;
    const way = ARROWS[k];
    if (!table.canAct) return false;
    if (way) {
      (document.activeElement as HTMLElement | null)?.blur();
      this.move(...way);
      return true;
    }
    if (!this.at || !this.frame) return false;
    // While a button has the focus, Enter is for the button.
    if (k === 'enter' && document.activeElement === document.body) {
      this.act();
      return true;
    }
    if (k === 'escape' && (this.holding !== null || this.kit !== null)) {
      this.letGo();
      return true;
    }
    if (k === 'e') {
      const uid = this.holding ?? table.unitAt(this.at)?.uid;
      if (uid === undefined) return false;
      this.holding = null;
      table.sell(uid);
      this.look();
      return true;
    }
    return false;
  }

  private show() {
    const { cameras } = this.app.stage;
    if (!this.frame && cameras.has('table_frame')) this.frame = cameras.spawn('table_frame');
  }

  /** Put the frame away, along with whatever it held. */
  hide() {
    if (this.holding !== null || this.kit !== null) this.letGo(false);
    this.frame?.dispose();
    this.frame = null;
  }

  private move(dx: number, dz: number) {
    const spots = this.app.table.spots();
    if (!this.frame || !this.at || !spots.some((s) => sameSpot(s, this.at!))) {
      // Starts on a camera if there is one.
      this.at = spots.find((s) => this.app.table.unitAt(s)) ?? spots[0];
      this.show();
    } else {
      const from = place(this.at);
      let best = Infinity;
      let to: Spot | null = null;
      for (const s of spots) {
        const p = place(s);
        const along = (p.x - from.x) * dx + (p.z - from.z) * dz;
        if (along < 0.2 || (dx && Math.abs(p.z - from.z) > 0.3)) continue;
        const cost = along + (dz ? Math.abs(p.x - this.x) * 1.6 : 0);
        if (cost < best) [best, to] = [cost, s];
      }
      if (!to) return;
      this.at = to;
    }
    if (dx || !this.t) this.x = place(this.at).x;
    this.look();
  }

  /** Say and show what the frame is on. */
  private look() {
    const { table, hud } = this.app;
    const u = this.at && table.unitAt(this.at);
    if (this.holding === null && this.kit === null) table.select(u ? u.uid : null);
    hud.say([`${this.where()}.`, u ? `${unitDef(u.id).name}, ${u.star === 1 ? '1 star' : `${u.star} stars`}.` : 'Empty.'].join(' '));
  }

  private where() {
    const s = this.at!;
    if ('bench' in s) return `Case, place ${s.bench + 1}`;
    const [row, column] = [rowOf(s.cell) + 1, (colOf(s.cell) % HALF) + 1];
    if (!this.app.test.on) return `Row ${row}, column ${column}`;
    return colOf(s.cell) < HALF ? `Left team, row ${row}, column ${column}` : `Right team, row ${row}, column ${column}`;
  }

  /** Enter: pick up, put down, or hand over kit. */
  private act() {
    const { table, hud, hands } = this.app;
    const u = table.unitAt(this.at!);
    if (this.kit !== null) {
      if (!u) return hud.toast('Move to a camera to give it the kit.');
      const { kit } = this;
      this.kit = null;
      hands.giveKit(kit, u.uid);
      return;
    }
    if (this.holding === null) {
      if (!u) return;
      this.holding = u.uid;
      const v = this.app.views.get(u.uid);
      if (v) v.held = true;
      table.select(null);
      sound.focus();
      return hud.say(`Picked up the ${unitDef(u.id).name}. Move it with the arrow keys and press Enter to put it down.`);
    }
    const uid = this.holding;
    const wrong = table.move(uid, this.at!);
    if (wrong) return this.app.shop.refuse(wrong);
    this.release();
    sound.place();
    const moved = table.unit(uid)!;
    say(moved.id, 'hello');
    table.changed();
    hud.say([`Put the ${unitDef(moved.id).name} down.`, `${this.where()}.`].join(' '));
  }

  private release() {
    const v = this.holding === null ? undefined : this.app.views.get(this.holding);
    if (v) v.held = false;
    this.holding = null;
  }

  private letGo(aloud = true) {
    this.release();
    this.kit = null;
    this.app.table.refresh();
    if (aloud) this.app.hud.say('Let go.');
  }

  /** Take a piece of kit in hand, to give to a camera. */
  take(kit: number) {
    const { table, hud, me } = this.app;
    if (!table.canAct || !me.kit[kit]) return;
    if (!me.units.length) return hud.toast('Buy a camera first.');
    this.kit = kit;
    const first = me.units.find((u) => u.cell !== null) ?? me.units[0];
    this.at = first.cell !== null ? { cell: first.cell } : { bench: first.bench! };
    this.x = place(this.at).x;
    this.show();
    (document.activeElement as HTMLElement | null)?.blur();
    hud.hideCard();
    hud.toast(`${ITEM_BY_ID[me.kit[kit]].name}: choose a camera with the arrow keys, then press Enter.`, 'plain');
    this.look();
  }

  update(dt: number) {
    if (!this.frame) return;
    // Battles and pages have no use for it.
    if (this.app.arena.battle || !this.at || !this.app.game) return this.hide();
    this.t += dt;
    const carrying = this.holding !== null || this.kit !== null;
    const { root } = this.frame;
    this.spot.copy(place(this.at));
    root.position.lerp(this.spot, root.position.lengthSq() ? 1 - Math.exp(-dt * 22) : 1);
    root.scale.setScalar(carrying ? 0.92 + Math.sin(this.t * 9) * 0.05 : 1);
    this.frame.sync();
    if (this.holding === null) return;
    const v = this.app.views.get(this.holding);
    if (v) v.put(this.spot.copy(root.position).setY(this.spot.y + 0.55));
  }
}
