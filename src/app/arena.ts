import * as THREE from 'three';
import { sound } from '../audio';
import { RIVAL_BY_ID } from '../data/rivals';
import type { RivalDef } from '../data/rivals';
import { beginBattles, keepWatching, resolveRound } from '../game/round';
import type { Battle } from '../game/round';
import { MASTERY } from '../data/mastery';
import { unitDef } from '../data/units';
import { sceneFor } from '../render/mood';
import { paperFor } from '../render/stage';
import { WILD_NAMES, alivePlayers, baseDamage, boardUnits, combatOf, foeName, newGame, teamSize } from '../game/state';
import type { Fight, Game } from '../game/state';
import { featuresFor, isBoss } from '../game/schedule';
import type { Wild } from '../game/schedule';
import { music } from '../music';
import { BattleView } from '../render/battleView';
import type { Combat, Team } from '../sim/combat';
import { liveCard } from '../ui/cards';
import { payoff } from '../ui/payoff';
import { rehearsal } from '../ui/rehearsal';
import { keepReport, keepStory } from '../ui/report';
import { escape } from '../ui/text';
import { whyLost } from '../ui/why';
import type { App } from './app';
import { buzz } from './buzz';
import { develop as toImage, saveRunPrints } from './photos';
import { noteRound, saveProfile } from './profile';
import { DANGER, pick } from './util';

/** What is said when each of the special opponents turns up, and when it is beaten. */
const WILD_LINES: Record<Wild, string> = {
  treasure: 'Catch them for gold and a piece of kit.',
  sinnar: 'It has no legs to stand on. It has a monorail.',
  obscura: 'Older than film. It turns everything upside down, your front row included.',
  durzt: 'Everything on it weighs too much, and it throws all of it.',
  panopticam: 'It has been watching this table since round 1.',
  double: 'Your own team, with your own kit. Beat it and keep a copy of one camera.',
  paparazzi: 'Small, quick and everywhere. They pay well for a good picture.',
};
const WILD_WON: Record<Wild, string> = {
  treasure: 'All rolls accounted for. Your gold and kit are waiting.',
  sinnar: 'The big one is down. Your kit is waiting.',
  obscura: 'Lights on. Your kit is waiting.',
  durzt: 'The rig is in pieces. Your kit is waiting.',
  panopticam: 'Nobody is watching now. Your kit is waiting.',
  double: 'You know yourself best. Choose a camera to copy.',
  paparazzi: 'No more pictures. That earned you 8 gold.',
};

/** Runs the battles of a round, shows one of them, and settles the result. */
export class Arena {
  list: Battle[] = [];
  battle: BattleView | null = null;
  /** Which of the battles is on show, and how far the others have followed it. */
  watching = 0;
  followed = 0;
  photo: { around: THREE.Vector3[]; in: number } | null = null;
  developed: HTMLCanvasElement | null = null;
  reportIn = 0;
  /** Whether the browser has had a chance to work out how to draw what comes with a battle. */
  private rehearsed = false;
  /** Cuts short whatever is being shown between battle and shop. */
  hurry: (() => void) | null = null;
  /** Showing a battle that is long over. */
  replaying = false;
  /** The battle that was played back last. */
  lastSeen: Combat | null = null;
  /** The camera whose numbers are on show, and when to look at them again. */
  inspected: number | null = null;
  private inspectIn = 0;

  /** Round in which something was said about kit that nobody carries. */
  private nudged = 0;

  constructor(private readonly app: App) {}

  get mine(): Battle | undefined {
    return this.list.find((b) => b.pair.home === this.app.me.id);
  }

  /** Whether the team can go, and a word about it if not. */
  private ready(g: Game): boolean {
    const { shop, me, hud } = this.app;
    if (!shop.canAct) return false;
    if (!me.units.length) {
      shop.refuse('Buy at least one camera first.');
      return false;
    }
    if (boardUnits(me).length > teamSize(me)) {
      shop.crowded();
      return false;
    }
    // Once a round is enough: whoever presses again means it.
    const idle = shop.unusedKit();
    if (!idle || this.nudged === g.round) return true;
    this.nudged = g.round;
    sound.nope();
    hud.toast(`${idle} Press again to start without it.`, 'plain', { label: 'Start anyway', act: 'fight' });
    return false;
  }

  /** Seconds spent in the shop before this battle. */
  private shopped = 0;

  /** `forced` when the time at a shared table is up. */
  async fight(forced = false) {
    const g = this.app.game!;
    this.shopped = Math.round((performance.now() - this.app.shop.opened) / 1000);
    if (forced) {
      if (this.app.busy || g.phase !== 'shop') return;
      this.app.hands.cancelDrag();
      this.app.hud.closeSheet();
    } else if (!this.ready(g)) return;
    this.app.shop.select(null);
    this.app.shop.twin = null;
    this.app.busy = true;
    this.app.shop.undoable = null;
    this.app.hud.hideToast();
    if (g.live && !await this.app.live.teams()) {
      if (this.app.game === g && !this.app.hud.stopped) this.app.busy = false;
      return;
    }
    sound.focus();
    sound.iris();
    await this.app.hud.wipe(() => {
      this.list = beginBattles(g);
      this.app.shop.refresh();
      this.app.hud.setScreen('battle');
      this.app.stage.setGrid(true, true);
      this.app.stage.frame(this.app.hud.insets(), 'battle');
      music.play('battle', this.app.me.hp <= DANGER);
      this.show(this.list.indexOf(this.mine!));
    }, this.rehearsed ? '' : rehearsal());
    this.rehearsed = true;
    this.app.busy = false;
    const { pair } = this.mine!;
    const foe = this.rivalOf(pair.away);
    const pairs = this.mine!.combat.pairs[0].filter((p) => !this.app.profile.pairs.includes(p.id));
    if (pairs.length) {
      sound.secret();
      for (const p of pairs) this.app.hud.award(`Secret pair: ${p.name}`, p.text, 'secret');
    }
    if (pair.wild) this.app.hud.strip(WILD_NAMES[pair.wild], WILD_LINES[pair.wild]);
    else if (foe && !pair.ghost && (g.round < 4 || Math.random() < 0.55 || pair.away === g.nemesis)) this.app.hud.quip(foe.avatar, foe.name, pick(foe.meet));
  }

  rivalOf(id: number): RivalDef | null {
    const r = this.app.game?.players[id]?.rival;
    return r ? RIVAL_BY_ID[r] : null;
  }

  names(b: Battle): [string, string] {
    const g = this.app.game!;
    return [foeName(g, b.pair.home), b.pair.ghost && !g.endless ? `${foeName(g, b.pair.away)} (copy)` : foeName(g, b.pair.away)];
  }

  /** Put one of the round's battles on the table, from wherever it has got to. */
  show(index: number) {
    const g = this.app.game!;
    const b = this.list[index];
    const own = b === this.mine;
    if (this.battle) {
      this.battle.dispose();
      for (const v of this.app.views.values()) v.dispose();
      this.app.views.clear();
      this.app.overlay.keep(new Set());
      this.app.hud.clutch(false);
    }
    this.watching = index;
    this.followed = 0;
    this.inspect(null);
    this.app.shop.select(null);
    const names = this.names(b);
    this.battle = new BattleView(this.app.stage, this.app.assets, this.app.overlay, b.combat, this.app.views, {
      signature: (f) => {
        this.app.hud.signature(f.def.id, f.def.ability.name, f.team === 1);
        this.app.hud.say(f.team ? `Their ${f.def.name} uses ${f.def.ability.name}.` : `Your ${f.def.name} uses ${f.def.ability.name}.`);
      },
      overtime: () => this.app.hud.strip('Overtime', 'Every hit lands harder and harder from now on.'),
      clutch: (on) => this.app.hud.clutch(on),
      felt: (what, team, where) => {
        this.app.company.felt(what, team, where);
        if (what === 'down') this.tell(b.combat, team);
      },
      finale: (winner, around) => {
        if (own && !this.replaying && winner === 0 && around.length) this.photo = { around, in: 0.42 };
      },
    }, own ? 0 : null, own ? this.app.profile.looks : undefined);
    const foe = this.rivalOf(b.pair.away);
    if (this.replaying) this.app.company.clear();
    else this.app.company.seat(foe && !b.pair.wild ? foe.id : null, sceneFor(g.round, g.assignment).set);
    const [a, z] = [0, 1].map((team) => b.combat.fighters.filter((f) => f.team === team && f.alive).length);
    this.app.hud.say([`${names[0]} against ${names[1]}.`, `${a} cameras against ${z}.`].join(' '));
    // The case is put away during a battle, along with what is in it.
    for (const [uid, v] of this.app.views) {
      if (this.battle.views.has(uid)) continue;
      v.dispose();
      this.app.views.delete(uid);
    }
    this.battle.speed = this.replaying ? 1 : this.app.settings.speed;
    this.app.hud.hideQuip();
    if (this.replaying) this.app.hud.renderReplay(g.last!, this.app.test.on, this.app.puzzles.on ? this.app.puzzles.now.name : '');
    else if (own) this.app.hud.render(g, this.app.me, names[1]);
    else this.app.hud.renderWatching(g, g.players[b.pair.home], names);
    if (this.replaying) this.controls();
    else this.app.hud.renderPlayback(this.app.settings.speed, g.spectating);
    this.app.hud.renderReport(b.combat, own ? undefined : names);
    this.listBattles();
  }

  listBattles() {
    const wild = this.list[0]?.pair.wild;
    this.app.hud.renderElsewhere(this.list.map((b, index) => {
      const alive = (team: Team) => b.combat.fighters.filter((f) => f.alive && f.team === team).length;
      return { index, names: this.names(b), alive: [alive(0), alive(1)] as [number, number], watching: index === this.watching, over: b.combat.over };
    }).filter((b) => !wild || b.index === this.watching));
  }

  /** Take the picture that was asked for, while the frame it is of is still there. */
  shoot() {
    const p = this.photo;
    if (!p) return;
    this.photo = null;
    this.developed = this.app.stage.snapshot(p.around);
    this.app.hud.flash();
    sound.shutter(true);
    const g = this.app.game!;
    const { pair } = this.mine!;
    const caption = `${g.endless ? `Wave ${g.endless}` : `Round ${g.round}`}, ${pair.wild === 'treasure' ? 'the loose rolls' : `beat ${foeName(g, pair.away)}`}`;
    this.app.roll.push({ id: Date.now(), at: Date.now(), caption, src: toImage(this.developed) });
    if (this.app.roll.length > 24) this.app.roll.shift();
    saveRunPrints(this.app.roll);
  }

  /** Wait, unless the player is in a hurry. */
  linger(ms: number) {
    return new Promise<void>((r) => {
      const t = setTimeout(done, ms);
      function done() {
        clearTimeout(t);
        r();
      }
      this.hurry = done;
    });
  }

  async endBattle() {
    if (this.app.busy) return;
    this.app.busy = true;
    const g = this.app.game!;
    const b = this.battle!;
    if (g.spectating) return this.nextWatched();
    const { pair, combat } = this.mine!;
    const watchedOwn = b.combat === combat;
    const before = g.players.map((p) => p.hp);
    this.app.hud.renderReport(b.combat, watchedOwn ? undefined : this.names(this.list[this.watching]));
    const fielded = combat.fighters.filter((f) => f.team === 0).map((f) => f.def.id);
    resolveRound(g, this.list);
    const why = combat.winner === 1 && pair.wild !== 'treasure' ? whyLost(combat) : '';
    this.app.shop.kept = { rows: keepReport(combat), open: false, why, story: keepStory(combat, foeName(g, pair.away, g.log.at(-1)!.round)) };
    const kills: Record<string, number> = {};
    for (const f of combat.fighters) if (f.team === 0 && f.kills) kills[f.def.id] = (kills[f.def.id] ?? 0) + f.kills;
    const { earned, risen } = noteRound(this.app.profile, g, fielded, Date.now(), kills);
    saveProfile(this.app.profile);
    const mine = g.lastResults.find((r) => r.playerId === this.app.me.id)!;
    const foeId = pair.away;
    const foe = foeName(g, foeId, g.log.at(-1)!.round);
    const { me } = this.app;
    this.app.notes.add(`Round ${g.log.at(-1)!.round}: ${mine.won ? 'won' : 'lost'} against ${pair.wild ?? 'a rival'} after ${this.shopped} s in the shop. Health ${me.hp}, gold ${me.gold}, level ${me.level}, ${me.units.filter((u) => u.cell !== null).length} cameras out`);
    const print = this.developed ?? undefined;
    this.developed = null;
    buzz(mine.won ? 'won' : 'lost');
    if (mine.won) {
      music.end(isBoss(pair.wild) ? 'down' : 'won');
      this.app.hud.banner('Nailed it', pair.wild ? WILD_WON[pair.wild] : `You beat ${escape(foe)}.`, 'won', print);
    } else {
      music.end(mine.won === null ? 'draw' : 'lost');
      const what = mine.won === null ? `You and ${escape(foe)} knocked each other out` : pair.wild === 'treasure' ? 'They got away' : `${escape(foe)} won`;
      this.app.hud.banner(mine.won === null ? 'Double exposure' : 'Out of focus', `${what}. ${mine.hpLost ? `You lose ${mine.hpLost} health.` : ''}`, mine.won === null ? 'draw' : 'lost', undefined, why);
    }
    this.app.award(earned);
    for (const { id, level } of risen) this.app.hud.award(`${unitDef(id).name}: ${MASTERY[level - 1].name.toLowerCase()}`, `You know it well enough now for a finish of its own, ${MASTERY[level - 1].finish.name.toLowerCase()}. It is in your album, under Mastery.`, 'secret');
    this.app.hud.say([mine.won ? `You won against ${foe}.` : mine.won === null ? `You and ${foe} drew.` : `You lost to ${foe}.`, mine.hpLost ? `You lose ${mine.hpLost} health.` : '', `You have ${this.app.me.hp} health left.`].filter(Boolean).join(' '));
    // Longer when there is something to read. A click moves on.
    await this.linger(print ? 2100 : why ? 1500 + why.length * 28 : 1300);
    this.app.hud.clearBanner();
    if (watchedOwn) await this.settleUp(before, mine.won, mine.hpLost, foeId);
    this.hurry = null;
    if (this.app.game !== g) return;
    if (g.phase === 'over') return this.app.finishRun();
    sound.iris();
    await this.app.hud.wipe(() => {
      this.app.clearTable();
      this.list = [];
      this.app.busy = false;
      this.app.shop.toShop();
    });
  }

  /** The winner's surviving cameras shoot at the loser's portrait. */
  async settleUp(before: number[], won: boolean | null, lost: number, foeId: number) {
    const g = this.app.game!;
    const rival = this.rivalOf(foeId);
    const result = g.lastResults.find((r) => r.playerId === foeId && r.foeId === this.app.me.id);
    const mine = !won;
    const taken = mine ? lost : result?.hpLost ?? 0;
    if (!taken || won === null) return;
    const loser = mine ? this.app.me : g.players[foeId];
    const quip = rival && (mine ? pick(rival.win) : loser.hp <= 0 ? rival.out : pick(rival.lose));
    const base = Math.min(taken, baseDamage(g, g.log.at(-1)!.round));
    const guns = this.battle!.combat.fighters.filter((f) => f.alive && f.team === (mine ? 1 : 0));
    const hits = [{ x: innerWidth / 2, y: innerHeight / 2, n: base }];
    let left = taken - base;
    for (const f of guns) {
      const n = Math.min(left, f.star + (f.def.cost >= 4 ? 1 : 0));
      if (n <= 0) break;
      left -= n;
      const v = this.battle!.views.get(f.uid);
      if (!v) continue;
      hits.push({ ...this.app.stage.toScreen(v.muzzleWorld()), n });
    }
    if (left > 0) hits[0].n += left;
    if (mine && quip) this.app.hud.quip(rival!.avatar, rival!.name, quip);
    const show = payoff(this.app.hud.root, { name: loser.name, avatar: loser.avatar, hp: before[loser.id], hits, mine, quip: mine ? undefined : quip ?? undefined, speed: Math.min(2, this.app.settings.speed) }, (i) => {
      sound.hurt(i);
      if (mine) this.app.stage.jolt(0.25);
      guns[i - 1] && this.battle?.views.get(guns[i - 1].uid)?.recoil();
    });
    this.hurry = show.skip;
    await show.done;
    this.app.hud.hideQuip();
  }

  /** For whoever listens: how it stands after a knockout. */
  private tell(c: Combat, team: Team | null) {
    const left = ([0, 1] as const).map((t) => c.fighters.filter((f) => f.alive && f.team === t).length);
    const last = c.falls.at(-1);
    const who = c.fighters.find((f) => f.uid === last?.uid);
    if (who) this.app.hud.say([team ? `Their ${who.def.name} is out.` : `Your ${who.def.name} is out.`, `${left[0]} against ${left[1]}.`].join(' '));
  }

  /** Watch a battle that somebody sent. */
  async watchSent(f: Fight) {
    if (this.app.busy || this.app.game || !await this.app.unpacked()) return;
    const g = newGame(1, 'program');
    g.phase = 'watch';
    g.last = f;
    g.assignment = f.scene.rule ?? null;
    this.app.game = g;
    this.app.stage.setPaper(paperFor(f.round, 'paper-studio'));
    await this.replay();
  }

  /** Look at one camera's numbers while it fights, or stop looking. */
  inspect(uid: number | null) {
    const was = this.inspected;
    this.inspected = uid;
    if (this.battle) this.battle.inspected = uid;
    this.inspectIn = 0;
    if (uid === null && was !== null) this.app.hud.hideCard();
    else if (uid !== null) this.readOut();
  }

  /** Look at the next camera along, from the keyboard. */
  cycle(step: 1 | -1) {
    const list = this.battle!.combat.fighters.filter((f) => f.alive).sort((a, b) => a.team - b.team || a.cell - b.cell);
    const i = list.findIndex((f) => f.uid === this.inspected);
    const f = list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length];
    if (f) this.inspect(f.uid);
  }

  private readOut() {
    const c = this.battle!.combat;
    const f = c.fighters.find((x) => x.uid === this.inspected);
    if (!f?.alive) return this.inspect(null);
    this.app.hud.showLive(liveCard(f, c.time));
  }

  /** Show the last battle again, exactly as it went. */
  async replay() {
    const g = this.app.game!;
    if (!g.last || this.app.busy || this.battle) return;
    this.app.busy = true;
    sound.iris();
    await this.app.hud.wipe(() => {
      this.app.clearTable();
      this.app.hud.closeSheet();
      this.app.shop.select(null);
      this.replaying = true;
      this.app.stage.setFeatures(g.last!.scene.features ?? []);
      this.app.hud.setScreen('battle');
      this.app.stage.setGrid(true, true);
      this.app.stage.frame(this.app.hud.insets(), 'battle');
      music.play('battle');
      this.rewind();
    });
    this.app.busy = false;
  }

  /** From the start. */
  rewind() {
    const g = this.app.game!;
    this.battle?.dispose();
    this.battle = null;
    this.list = [{ pair: { home: this.app.me.id, away: -1, ghost: false, seed: g.last!.seed }, combat: combatOf(g.last!) }];
    this.show(0);
  }

  /** Buttons for a battle you can stop and slow down. */
  controls() {
    const b = this.battle!;
    this.app.hud.renderTape(b.speed, b.paused, b.finished);
  }

  pause(on = !this.battle!.paused) {
    if (this.battle!.finished) return this.rewind();
    this.battle!.paused = on;
    this.controls();
  }

  tempo(speed: number) {
    this.battle!.speed = speed;
    this.battle!.paused = false;
    this.controls();
  }

  async endReplay() {
    const g = this.app.game!;
    if (this.app.busy) return;
    this.app.busy = true;
    this.lastSeen = this.battle?.combat ?? null;
    sound.iris();
    await this.app.hud.wipe(() => {
      this.app.clearTable();
      this.list = [];
      this.app.busy = false;
      if (g.phase === 'over') return this.app.showResults();
      if (g.phase === 'test') return this.app.test.done();
      if (g.phase === 'puzzle') return this.app.puzzles.done();
      if (g.phase === 'watch') return this.app.toTitle();
      this.app.stage.setFeatures(featuresFor(g, g.round));
      this.app.shop.toShop(false);
    });
  }

  /** Watch the rivals settle the rest of the run. */
  async watchOn() {
    const g = this.app.game!;
    this.app.busy = true;
    keepWatching(g);
    this.app.hud.closeSheet();
    await this.nextWatchedRound();
  }

  async nextWatchedRound() {
    const g = this.app.game!;
    // The others have to hand in their teams first.
    if (g.live && !await this.app.live.teams()) return;
    sound.iris();
    await this.app.hud.wipe(() => {
      this.app.clearTable();
      this.list = beginBattles(g);
      this.app.shop.dress();
      this.app.hud.setScreen('battle');
      this.app.stage.setGrid(true, true);
      this.app.stage.frame(this.app.hud.insets(), 'battle');
      music.play('battle');
      this.show(0);
    });
    this.app.busy = false;
  }

  async nextWatched() {
    const g = this.app.game!;
    const b = this.list[this.watching];
    resolveRound(g, this.list);
    const [home, away] = this.names(b);
    const { winner } = b.combat;
    this.app.hud.banner(winner === null ? 'Double exposure' : `${escape(winner ? away : home)} won`, `${alivePlayers(g).length} still in.`, 'draw');
    await this.linger(1200);
    this.hurry = null;
    if (this.app.game !== g) return;
    if ((g.phase as string) === 'over') return this.app.showResults();
    await this.nextWatchedRound();
  }

  /** Play the battle on show a little further. Returns how fast it is running. */
  update(dt: number): number {
    const battle = this.battle!;
    const { busy, hud, time } = this.app;
    battle.update(dt);
    battle.tick(dt, time);
    this.follow();
    this.reportIn -= dt;
    if (this.reportIn <= 0 && !busy) {
      this.reportIn = 0.4;
      const b = this.list[this.watching];
      hud.renderReport(battle.combat, b === this.mine ? undefined : this.names(b));
      this.listBattles();
    }
    if (this.inspected !== null && (this.inspectIn -= dt) <= 0) {
      this.inspectIn = 0.15;
      this.readOut();
    }
    if (battle.finished && !busy) this.battleDone();
    return battle.rate;
  }

  /** Take the picture of the last knockout when the moment comes. Call it straight after drawing. */
  develop(dt: number) {
    if (this.photo && (this.photo.in -= dt) <= 0) this.shoot();
  }

  /** Every other battle keeps pace with the one on show. */
  private follow() {
    const n = this.battle!.steps - this.followed;
    this.followed = this.battle!.steps;
    for (const { combat } of this.list) {
      if (combat === this.battle!.combat) continue;
      for (let i = 0; i < n && !combat.over; i++) combat.step();
    }
  }

  battleDone() {
    const { mine } = this;
    if (this.replaying) {
      if (!this.battle!.paused) {
        this.battle!.paused = true;
        this.controls();
        // A puzzle wants to be told whether that was it.
        if (this.app.puzzles.on) setTimeout(() => this.app.puzzles.on && this.battle?.finished && void this.endReplay(), 1100);
      }
      return;
    }
    // Watching someone else's, and your own is still going: back to it.
    if (mine && !mine.combat.over && this.battle!.combat !== mine.combat) return this.show(this.list.indexOf(mine));
    void this.endBattle();
  }
}
