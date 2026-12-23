import type * as THREE from 'three';
import { listenTo } from '../ambience';
import { sound } from '../audio';
import { PUZZLES } from '../data/puzzles';
import type { PuzzleDef } from '../data/puzzles';
import { unitDef } from '../data/units';
import { BENCH_SIZE, moveUnit, newGame, teamSize } from '../game/state';
import type { Fight, OwnedUnit, Spot } from '../game/state';
import { music } from '../music';
import { benchPos, boardPos, paperFor } from '../render/stage';
import { UnitView } from '../render/unitView';
import { CELLS, isHomeCell, rotateCell } from '../sim/hex';
import { unitCard } from '../ui/cards';
import { puzzleDesk, puzzleList } from '../ui/puzzles';
import { say } from '../voices';
import type { App } from './app';
import { saveProfile } from './profile';
import type { Table } from './table';

/** The far side's cameras count down from here, so they can't be mistaken for yours. */
const THEIRS = -200;

/** The battle for a set-up. Numbered by where they stand, so that what was put down first makes no difference. */
export function puzzleFight(p: PuzzleDef, at: number, units: readonly OwnedUnit[]): Fight {
  const a = units.filter((u) => u.cell !== null).sort((x, y) => x.cell! - y.cell!);
  return {
    a: a.map((u, i) => ({ uid: i + 1, id: u.id, star: u.star, items: [...u.items], cell: u.cell! })), b: p.theirs.map((u, i) => ({ ...u, uid: THEIRS - i })),
    seed: p.seed, scene: { rule: p.rule ?? null, features: p.features ?? [] }, round: at + 1, foe: p.name,
  };
}

/** Battles that can only be won one way or another: a team you are given, a team in the way, and no luck at all. */
export class Puzzles implements Table {
  selected: number | null = null;
  private at = 0;
  private tries = 0;
  private result = '';
  private hinted = false;

  constructor(private readonly app: App) {}

  get on() {
    return this.app.game?.phase === 'puzzle';
  }

  get canAct() {
    return this.on && !this.app.busy && !this.app.arena.replaying && this.app.hud.sheetKind === null;
  }

  get now(): PuzzleDef {
    return PUZZLES[this.at];
  }

  list() {
    this.app.hud.sheet('page puzzle-list', puzzleList(PUZZLES, new Set(this.app.profile.solved)), true);
  }

  async open(id: string) {
    const i = PUZZLES.findIndex((p) => p.id === id);
    if (i < 0 || this.app.busy || !await this.app.unpacked()) return;
    this.app.busy = true;
    sound.iris();
    await this.app.hud.wipe(() => {
      this.at = i;
      this.tries = 0;
      this.hinted = false;
      this.app.clearTable();
      const g = newGame(1, 'program');
      g.phase = 'puzzle';
      this.app.game = g;
      this.app.stage.setMood('day');
      this.app.stage.setPaper(paperFor(i + 2, 'paper-studio'));
      this.app.stage.goTo('studio', this.app.assets);
      music.place('studio');
      listenTo('studio');
      this.lay();
      this.show('');
    });
    this.app.busy = false;
  }

  /** Everything back where it came from. */
  private lay() {
    const { me } = this.app;
    const p = this.now;
    Object.assign(me, { units: p.yours.map(({ id, star }, bench): OwnedUnit => ({ uid: bench + 1, id, star, items: [], cell: null, bench })), kit: [...p.kit], level: p.slots, extra: 0, perks: [], kitOffers: [], perkOffers: [], copyOffers: [] });
  }

  reset() {
    if (!this.canAct) return;
    this.lay();
    sound.slide();
    this.show('');
  }

  show(result: string) {
    this.result = result;
    this.app.hud.closeSheet();
    this.app.hud.setScreen('test');
    this.app.stage.setFeatures(this.now.features ?? []);
    this.app.stage.setGrid(true, true);
    this.refresh(true);
    this.app.reframe();
    music.play('shop');
  }

  next() {
    const open = PUZZLES.findIndex((p, i) => i > this.at && !this.app.profile.solved.includes(p.id));
    void this.open(PUZZLES[open < 0 ? (this.at + 1) % PUZZLES.length : open].id);
  }

  hint() {
    this.hinted = true;
    this.draw();
  }

  // ---------------------------------------------------------- the table

  unit(uid: number) {
    return this.app.me.units.find((u) => u.uid === uid);
  }

  unitAt(spot: Spot) {
    return this.app.me.units.find((u) => ('cell' in spot ? u.cell === spot.cell : u.bench === spot.bench));
  }

  spots(): Spot[] {
    return [...Array.from({ length: CELLS }, (_, cell) => ({ cell })).filter((s) => isHomeCell(s.cell)), ...Array.from({ length: BENCH_SIZE }, (_, bench) => ({ bench }))];
  }

  fixed = (uid: number) => uid <= THEIRS;

  move(uid: number, to: Spot): string | null {
    const r = moveUnit(this.app.me, uid, to);
    if (r === 'full') return `Only ${teamSize(this.app.me)} may stand on the table here.`;
    return r === 'invalid' ? 'Place cameras on your half, the left side of the paper.' : null;
  }

  /** There is nothing to sell. Off the table means back in the case. */
  sell(uid: number) {
    const u = this.unit(uid);
    const bench = Array.from({ length: BENCH_SIZE }, (_, i) => i).find((i) => !this.unitAt({ bench: i }));
    if (!u || u.cell === null || bench === undefined || !this.canAct) return;
    Object.assign(u, { cell: null, bench });
    say(u.id, 'bye');
    this.changed();
  }

  sellText = (uid: number) => `Drop here to put the ${unitDef(this.unit(uid)!.id).name} back in the case`;

  select(uid: number | null) {
    this.selected = uid;
    const v = uid === null ? undefined : this.app.views.get(uid);
    if (uid === null || !v) return this.app.hud.hideCard();
    const u = this.fixed(uid) ? this.now.theirs[THEIRS - uid] : this.unit(uid)!;
    const s = this.app.stage.toScreen(v.centre());
    this.app.hud.showCard(unitCard(u), new DOMRect(s.x - 40, s.y - 40, 80, 80));
  }

  changed() {
    this.result = '';
    this.refresh();
  }

  refresh(instant = false) {
    const { views, stage, overlay, hands, cursor, me, profile } = this.app;
    const theirs = this.now.theirs.map((u, i) => ({ ...u, uid: THEIRS - i, bench: null }));
    const all = [...me.units, ...theirs];
    const live = new Set(all.map((u) => u.uid));
    for (const [uid, v] of views) {
      if (live.has(uid) && v.id === all.find((u) => u.uid === uid)!.id) continue;
      v.dispose();
      views.delete(uid);
    }
    overlay.keep(live);
    for (const u of all) {
      const foe = this.fixed(u.uid);
      const at = u.cell === null ? benchPos(u.bench!) : boardPos(foe ? rotateCell(u.cell) : u.cell);
      let v = views.get(u.uid);
      if (!v) {
        v = new UnitView(u.id, stage.cameras, u.star, foe ? undefined : profile.looks);
        views.set(u.uid, v);
        v.put(at);
        if (!instant) v.cast();
      } else if ((hands.drag?.kind !== 'unit' || hands.drag.uid !== u.uid) && cursor.holding !== u.uid) v.hopTo(at);
      v.setStar(u.star, instant);
      v.wear(u.items);
      v.face(foe ? -0.6 : u.cell === null ? 0.3 : 0.6, instant);
    }
    this.draw();
  }

  private draw() {
    const { hud, me, profile } = this.app;
    hud.renderPuzzle(me, this.now);
    hud.renderDesk(puzzleDesk(this.now, this.at, PUZZLES.length, {
      out: me.units.filter((u) => u.cell !== null).length, result: this.result, solved: profile.solved.includes(this.now.id), hint: this.hinted ? this.now.hint : null, mayHint: this.tries >= 2, kit: me.kit,
    }));
    if (hud.screen === 'test') this.app.makeRoom();
  }

  update(at: THREE.Vector3 | null) {
    const { views, overlay, stage, me } = this.app;
    for (const u of [...me.units, ...this.now.theirs.map((x, i) => ({ ...x, uid: THEIRS - i }))]) {
      const v = views.get(u.uid);
      if (!v) continue;
      v.watch(at && at.distanceTo(v.root.position) < 3.6 ? at : null);
      overlay.sync(u.uid, v, u);
    }
    overlay.settle(1 / 60);
    stage.keepInSight([]);
  }

  // ---------------------------------------------------------- trying it

  async fight() {
    if (!this.canAct) return;
    const f = puzzleFight(this.now, this.at, this.app.me.units);
    if (!f.a.length) return this.app.shop.refuse('Put at least one camera on the table first.');
    if (this.app.me.kit.length && this.result !== 'kit') {
      this.result = 'kit';
      return this.app.hud.toast('There is kit left that nobody carries. Press again to go without it.');
    }
    this.select(null);
    this.app.game!.last = f;
    await this.app.arena.replay();
  }

  /** The battle has been seen. */
  done() {
    const c = this.app.arena.lastSeen;
    if (!c?.over) return this.show('');
    this.tries++;
    if (c.winner !== 0) {
      const left = c.fighters.filter((f) => f.alive && f.team === 1);
      this.show(`Not this time. ${left.length} of theirs ${left.length === 1 ? 'was' : 'were'} still standing. Move something and try again.`);
      return;
    }
    const { profile } = this.app;
    const first = !profile.solved.includes(this.now.id);
    if (first) {
      profile.solved.push(this.now.id);
      saveProfile(profile);
      this.app.earned();
    }
    this.show('Solved.');
    sound.fanfare();
    for (const v of this.app.views.values()) v.perform('hop');
  }
}
