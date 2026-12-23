import type * as THREE from 'three';
import { listenTo } from '../ambience';
import { sound } from '../audio';
import { ITEM_BY_ID } from '../data/items';
import { TEAM_BY_ID } from '../data/teams';
import type { Star } from '../data/types';
import { UNIT_BY_ID, unitDef } from '../data/units';
import { autoFill, boardUnits, combatOf, fit, newGame } from '../game/state';
import type { Fight, OwnedUnit, Player, Spot } from '../game/state';
import { music } from '../music';
import { pause } from '../render/pace';
import { boardPos } from '../render/stage';
import { UnitView } from '../render/unitView';
import { CELLS, HALF, colOf, rotateCell } from '../sim/hex';
import type { FighterSpec } from '../sim/combat';
import { pickPage } from '../ui/catalogue';
import { deskMarkup, kitPage, tweakCard } from '../ui/desk';
import { say } from '../voices';
import type { App } from './app';
import { get, put } from './store';
import type { Table } from './table';

const KEY = 'autofocus.test';
/** Cameras to a side. */
export const MOST = 10;
/** Battles in a row, for a fair idea of who is stronger. */
const RUNS = 40;

export type Side = 0 | 1;
export const SIDES = ['left', 'right'] as const;
const sideOf = (cell: number): Side => (colOf(cell) < HALF ? 0 : 1);

/** A table to try teams out on. Nothing costs anything and nothing counts. Both halves are yours. */
export class TestShoot implements Table {
  units: OwnedUnit[] = [];
  selected: number | null = null;
  /** Side that cameras are being added to. */
  private adding: Side = 0;
  private uid = 1;
  private result = '';
  /** Goes up whenever the teams change, so a count under way knows to stop. */
  private version = 0;
  private counting = false;

  constructor(private readonly app: App) {}

  get on() {
    return this.app.game?.phase === 'test';
  }

  get canAct() {
    return this.on && !this.app.busy && !this.app.arena.replaying && this.app.hud.sheetKind === null;
  }

  async open() {
    if (this.app.busy) return;
    if (!await this.app.unpacked()) return;
    this.app.busy = true;
    sound.iris();
    await this.app.hud.wipe(() => {
      this.app.clearTable();
      const g = newGame(1, 'program');
      g.phase = 'test';
      this.app.game = g;
      this.load();
      this.app.stage.setFeatures([]);
      this.app.stage.setMood('day');
      this.app.stage.goTo('studio', this.app.assets);
      music.place('studio');
      listenTo('studio');
      this.show();
    });
    this.app.busy = false;
  }

  /** Lay both teams out, ready to be changed. */
  show(result = this.result) {
    this.result = result;
    this.app.hud.closeSheet();
    this.app.hud.setScreen('test');
    this.app.stage.setGrid(true, true);
    this.refresh(true);
    this.app.reframe();
    music.play('shop');
  }

  // ---------------------------------------------------------- the teams

  team(side: Side) {
    return this.units.filter((u) => sideOf(u.cell!) === side);
  }

  private load() {
    this.units = [];
    this.result = '';
    try {
      const kept = JSON.parse(get(KEY) ?? '[]') as OwnedUnit[];
      for (const { id, star, items, cell } of kept) {
        if (!UNIT_BY_ID[id] || ![1, 2, 3].includes(star) || !Number.isInteger(cell) || cell! < 0 || cell! >= CELLS || this.unitAt({ cell: cell! }) || this.team(sideOf(cell!)).length >= MOST) continue;
        this.units.push({ uid: this.uid++, id, star, items: items.filter((i) => ITEM_BY_ID[i]).slice(0, 3), cell, bench: null });
      }
    } catch {
      this.units = [];
    }
    if (!this.units.length) {
      this.fill(0, TEAM_BY_ID.mirrors.units.slice(0, 7));
      this.fill(1, TEAM_BY_ID.pocket.units.slice(0, 7));
    }
  }

  /** Put a list of cameras on one half, each where a camera like it belongs. */
  private fill(side: Side, ids: readonly string[], star: Star = 1) {
    this.units = this.units.filter((u) => sideOf(u.cell!) !== side);
    const units: OwnedUnit[] = ids.slice(0, MOST).map((id, bench) => ({ uid: this.uid++, id, star, items: [], cell: null, bench }));
    const p = { ...this.app.me, units, level: MOST, extra: 0 } as Player;
    autoFill(p);
    this.place(side, boardUnits(p));
  }

  /** Add cameras that stand as they would on the left half. */
  private place(side: Side, list: readonly OwnedUnit[]) {
    for (const u of list) this.units.push({ ...u, uid: this.uid++, items: [...u.items], bench: null, cell: side ? rotateCell(u.cell!) : u.cell });
  }

  /** What the menus offer: a team from the book, the other side's, the one from your run, or nobody. */
  choose(side: Side, what: string) {
    if (!what) return;
    const other = this.team(side ? 0 : 1);
    if (what === 'none') this.units = other;
    else if (what === 'copy') {
      this.units = [...other];
      this.place(side, other.map((u) => ({ ...u, cell: side ? u.cell! : rotateCell(u.cell!) })));
    } else if (what === 'run') {
      const mine = this.app.saved();
      this.units = [...other];
      if (mine) this.place(side, boardUnits(mine.players[0]).slice(0, MOST));
    } else this.fill(side, TEAM_BY_ID[what].units);
    sound.slide();
    this.changed();
  }

  everyone(side: Side, star: Star) {
    for (const u of this.team(side)) u.star = star;
    sound.upgrade();
    this.changed();
  }

  // ---------------------------------------------------------- one camera

  unit(uid: number) {
    return this.units.find((u) => u.uid === uid);
  }

  unitAt(spot: Spot) {
    return 'cell' in spot ? this.units.find((u) => u.cell === spot.cell) : undefined;
  }

  spots(): Spot[] {
    return Array.from({ length: CELLS }, (_, cell) => ({ cell }));
  }

  move(uid: number, to: Spot): string | null {
    const u = this.unit(uid);
    if (!u || !('cell' in to)) return 'Put it on the paper.';
    const other = this.unitAt(to);
    if (!other && sideOf(to.cell) !== sideOf(u.cell!) && this.team(sideOf(to.cell)).length >= MOST) return `A team can have ${MOST} cameras.`;
    if (other) other.cell = u.cell;
    u.cell = to.cell;
    return null;
  }

  sell(uid: number) {
    const u = this.unit(uid);
    if (!u || !this.canAct) return;
    this.units = this.units.filter((x) => x !== u);
    this.select(null);
    say(u.id, 'bye');
    this.changed();
  }

  sellText = (uid: number) => `Drop here to put the ${unitDef(this.unit(uid)!.id).name} away`;

  setStar(star: Star) {
    const u = this.selected === null ? undefined : this.unit(this.selected);
    if (!u) return;
    const up = star > u.star;
    u.star = star;
    if (up) this.app.views.get(u.uid)?.cast();
    sound.place();
    this.changed();
    this.select(u.uid);
    this.app.hud.root.querySelector<HTMLElement>(`.card [data-star="${star}"]`)?.focus({ preventScroll: true });
  }

  select(uid: number | null) {
    this.selected = uid;
    const u = uid === null ? undefined : this.unit(uid);
    const v = uid === null ? undefined : this.app.views.get(uid);
    if (!u || !v) return this.app.hud.hideCard();
    const s = this.app.stage.toScreen(v.centre());
    this.app.hud.showCard(tweakCard(u), new DOMRect(s.x - 40, s.y - 40, 80, 80));
  }

  /** Choose what a camera carries. */
  kit(id?: string) {
    const u = this.selected === null ? undefined : this.unit(this.selected);
    if (!u) return;
    if (id) {
      if (u.items.includes(id)) u.items.splice(u.items.indexOf(id), 1);
      else if (!fit(u.items, id)) return this.app.hud.toast('That camera already carries three pieces of kit.');
      sound.clip();
      this.touched();
    }
    const { uid } = u;
    this.app.hud.sheet('page kit-page', kitPage(u));
    // Opening a sheet closes the details, and what is selected with them.
    this.selected = uid;
    if (id) this.app.hud.part('sheet').querySelector<HTMLElement>(`[data-wear="${id}"]`)?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------- adding

  pick(side: Side = this.adding) {
    this.adding = side;
    this.select(null);
    this.app.hud.sheet('page pick', pickPage(this.app.catalogue.sift, SIDES[side], this.team(side).length, MOST));
  }

  add(id: string) {
    const side = this.adding;
    const here = this.team(side);
    if (here.length >= MOST) return this.app.hud.toast(`A team can have ${MOST} cameras.`);
    // Found a place on the left half, then turned round for the right.
    const seen = here.map((u) => ({ ...u, cell: side ? rotateCell(u.cell!) : u.cell }));
    const p = { ...this.app.me, units: [...seen, { uid: this.uid++, id, star: 1, items: [], cell: null, bench: 0 }], level: MOST, extra: 0 } as Player;
    autoFill(p);
    this.place(side, p.units.slice(-1));
    say(id, 'hello');
    this.touched();
    this.pick();
    this.app.hud.toast(`${unitDef(id).name} is on the ${SIDES[side]} team.`, 'plain');
    this.app.hud.part('sheet').querySelector<HTMLElement>(`[data-guide="${id}"]`)?.focus({ preventScroll: true });
  }

  /** From a page back to the table. */
  back() {
    const { selected } = this;
    this.app.hud.closeSheet();
    this.refresh();
    if (selected !== null) this.select(selected);
  }

  // ---------------------------------------------------------- the table

  private touched() {
    this.version++;
    this.result = '';
    put(KEY, JSON.stringify(this.units.map(({ id, star, items, cell }) => ({ id, star, items, cell }))));
  }

  changed() {
    this.touched();
    this.refresh();
  }

  refresh(instant = false) {
    const { views, stage, overlay, hands, cursor } = this.app;
    const live = new Set(this.units.map((u) => u.uid));
    for (const [uid, v] of views) {
      if (live.has(uid)) continue;
      v.dispose();
      views.delete(uid);
    }
    overlay.keep(live);
    for (const u of this.units) {
      const at = boardPos(u.cell!);
      let v = views.get(u.uid);
      if (!v) {
        v = new UnitView(u.id, stage.cameras, u.star, this.app.profile.looks);
        views.set(u.uid, v);
        v.put(at);
        if (!instant) v.cast();
      } else if ((hands.drag?.kind !== 'unit' || hands.drag.uid !== u.uid) && cursor.holding !== u.uid) v.hopTo(at);
      v.setStar(u.star, instant);
      v.wear(u.items);
      v.face(sideOf(u.cell!) ? -0.6 : 0.6, instant);
    }
    this.draw();
  }

  private draw() {
    this.app.hud.renderTest([this.team(0), this.team(1)]);
    this.app.hud.renderDesk(deskMarkup([this.team(0).length, this.team(1).length], this.result, this.counting, this.app.saved() !== null));
    if (this.app.hud.screen === 'test') this.app.makeRoom();
  }

  update(at: THREE.Vector3 | null) {
    const { views, overlay, stage } = this.app;
    for (const u of this.units) {
      const v = views.get(u.uid);
      if (!v) continue;
      v.watch(at && at.distanceTo(v.root.position) < 3.6 ? at : null);
      overlay.sync(u.uid, v, u);
    }
    overlay.settle(1 / 60);
    stage.keepInSight([]);
  }

  // ---------------------------------------------------------- trying it out

  private specs(side: Side): FighterSpec[] {
    return this.team(side).map((u) => ({ uid: u.uid, id: u.id, star: u.star, items: [...u.items], cell: side ? rotateCell(u.cell!) : u.cell! }));
  }

  private setUp(seed: number): Fight | null {
    const [a, b] = [this.specs(0), this.specs(1)];
    if (a.length && b.length) return { a, b, seed, scene: {}, round: 0, foe: 'the right team' };
    this.app.hud.toast('Put at least one camera on each side.');
    return null;
  }

  /** Watch one battle, with everything the replay buttons can do. */
  async fight() {
    if (!this.canAct) return;
    const f = this.setUp((Math.random() * 2 ** 31) | 0);
    if (!f) return;
    this.version++;
    this.select(null);
    this.app.game!.last = f;
    await this.app.arena.replay();
  }

  /** Back from a battle that was watched. */
  done() {
    const c = this.app.arena.lastSeen;
    const left = c?.fighters.filter((f) => f.alive).length;
    this.show(!c?.over ? '' : c.winner === null ? 'Nobody was left standing.' : `The ${SIDES[c.winner]} team won in ${Math.round(c.time)} seconds, with ${left} left standing.`);
  }

  /** Fight it out many times over, without drawing any of it. */
  async many() {
    if (!this.canAct || this.counting) return;
    const f = this.setUp(1);
    if (!f) return;
    const mine = ++this.version;
    this.counting = true;
    const won = [0, 0, 0];
    let time = 0;
    let since = performance.now();
    const tell = (n: number, over: boolean) => {
      const even = won[2] ? ` ${won[2]} ended level.` : '';
      this.result = over ? `The left team wins ${won[0]} of ${n}, the right team ${won[1]}.${even} A battle takes about ${Math.round(time / n)} seconds.` : `${n} of ${RUNS} battles fought`;
      if (this.app.hud.screen === 'test') this.draw();
    };
    for (let i = 0; i < RUNS; i++) {
      const c = combatOf({ ...f, seed: 7919 * (i + 1) });
      while (!c.over) {
        c.step();
        if (performance.now() - since < 9) continue;
        await pause();
        if (mine !== this.version || !this.on) {
          this.counting = false;
          if (this.on) this.draw();
          return;
        }
        since = performance.now();
      }
      won[c.winner ?? 2]++;
      time += c.time;
      if (i % 4 === 3) tell(i + 1, false);
    }
    this.counting = false;
    tell(RUNS, true);
  }
}
