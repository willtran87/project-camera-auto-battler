import * as THREE from 'three';
import './ui/style.css';
import { dailySeed, today } from './app/daily';
import { Pad } from './app/gamepad';
import { develop, loadPrints, loadRunPrints, savePrints, saveRunPrints } from './app/photos';
import type { Print } from './app/photos';
import { loadProfile, looksFrom, nemesisOf, noteRound, noteRun, saveProfile, unlocked } from './app/profile';
import { loadSettings, saveSettings } from './app/settings';
import type { Settings } from './app/settings';
import { dailyText, decodeRun, encodeRun } from './app/share';
import { sound } from './audio';
import type { AchievementDef } from './data/achievements';
import { ASSIGNMENT_BY_ID, PAIRS } from './data/choices';
import { ALL_ITEMS, ITEM_BY_ID } from './data/items';
import { LOOK_BY_ID, lookPhrase } from './data/looks';
import { RIVAL_BY_ID } from './data/rivals';
import type { RivalDef } from './data/rivals';
import { TRAITS } from './data/traits';
import type { TraitId } from './data/types';
import { UNITS, UNIT_BY_ID, unitDef } from './data/units';
import { pickMarket } from './game/ai';
import { beginBattles, keepWatching, resolveRound, startEndless } from './game/round';
import type { Battle } from './game/round';
import { featuresFor } from './game/schedule';
import {
  alivePlayers, baseDamage, boardUnits, buy, buyXp, combo, equip, foeName, moveUnit, newGame, playerTraits, remember, reroll, sell, sellValue,
  takeAssignment, takeKit, takePerk, teamSize, undo, upgradeSave,
} from './game/state';
import type { Game, Mode, OwnedUnit, Player, RunOptions, Undo } from './game/state';
import { music } from './music';
import { Assets, itemUrl } from './render/assets';
import { BattleView, lightOf } from './render/battleView';
import { sceneFor } from './render/mood';
import { pause } from './render/pace';
import { Stage, benchPos, boardPos, paperFor } from './render/stage';
import { UnitView } from './render/unitView';
import type { Team } from './sim/combat';
import { isHomeCell } from './sim/hex';
import { choiceCard, featureCard, unitCard } from './ui/cards';
import { Coach } from './ui/coach';
import { Hud } from './ui/hud';
import { isBrand } from './ui/icons';
import { Overlay } from './ui/overlay';
import { payoff } from './ui/payoff';
import { keepReport } from './ui/report';
import type { KeptRow } from './ui/report';
import * as sheets from './ui/sheets';
import type { AlbumTab } from './ui/sheets';
import { escape } from './ui/text';

const SAVE = 'autofocus.run';
/** Health at which it starts to feel close. */
const DANGER = 25;
const CONFETTI = ['#d4322c', '#f7c51e', '#2c6fc4', '#46944a', '#fdfefe', '#b04797'];

type Drag =
  | { kind: 'unit'; uid: number; x: number; y: number; moved: boolean }
  | { kind: 'kit'; index: number; id: string; x: number; y: number; moved: boolean; ghost: HTMLElement | null };

const shuffle = <T>(list: T[]): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const PEEKABLE = '[data-buy],[data-trait],[data-player],[data-kit],[data-note],[data-purse]';

class App {
  private stage!: Stage;
  private assets!: Assets;
  private overlay!: Overlay;
  private readonly hud = new Hud(document.getElementById('hud')!);
  private readonly pad = new Pad();
  private readonly settings: Settings = loadSettings();
  private readonly profile = loadProfile();
  /** The album, and the frames shot during this run. */
  private prints: Print[] = loadPrints();
  private roll: Print[] = [];
  private readonly views = new Map<number, UnitView>();
  private lineup: UnitView[] = [];
  /** The cameras on the title screen, chosen up front so they can be loaded first. */
  private cast = shuffle(UNITS.map((u) => u.id)).slice(0, 9);
  /** Settles when every camera has been loaded. */
  private loading: Promise<void> | null = null;
  private ready = false;
  private game: Game | null = null;
  private friend: RunOptions['friend'];
  private battles: Battle[] = [];
  private battle: BattleView | null = null;
  /** Which of the battles is on show, and how far the others have followed it. */
  private watching = 0;
  private followed = 0;
  private kept: { rows: KeptRow[]; open: boolean } | null = null;
  private undoable: Undo | null = null;
  private coach: Coach | null = null;
  private drag: Drag | null = null;
  private selected: number | null = null;
  /** Camera whose slide is being looked at, so its copies on the table light up. */
  private twin: string | null = null;
  private traitLevels = new Map<TraitId, number>();
  private photo: { around: THREE.Vector3[]; in: number } | null = null;
  private developed: HTMLCanvasElement | null = null;
  private hoverX = -1;
  private hoverY = -1;
  private tab: AlbumTab = 'prints';
  private time = 0;
  private reportIn = 0;
  private coachIn = 0;
  private stuntIn = 3;
  private busy = false;
  private starting = false;
  /** Cuts short whatever is being shown between battle and shop. */
  private hurry: (() => void) | null = null;

  async start() {
    this.applySettings();
    this.hud.setScreen('loading');
    this.hud.loading(0);
    // Let the loading screen appear before starting on the heavy work.
    await pause();
    try {
      this.stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
      this.stage.shakes = this.settings.shake;
      this.assets = new Assets((id, m) => this.stage.define(id, m), (image) => this.stage.paint.setGrain(image));
      // Shaders compile while the first models download.
      await Promise.all([this.stage.prepare(), this.assets.first(this.cast, (s) => {
        this.hud.loading(s);
        this.stage.upload();
      })]);
    } catch (e) {
      return this.failed(e);
    }
    this.overlay = new Overlay(document.getElementById('plates')!, this.stage);
    this.bind();
    this.hud.root.dataset.fresh = '';
    this.toTitle();
    setTimeout(() => delete this.hud.root.dataset.fresh, 1600);
    this.stage.frame(this.hud.insets(), 'title', true);
    let last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
    });
    this.loading = this.loadRest();
    this.loading.catch(() => {});
  }

  /** What the title screen can do without. */
  private async loadRest() {
    await this.stage.prepareEffects();
    await this.assets.rest(this.cast);
    this.ready = true;
    // Prints work without portraits, so nobody waits for these.
    void this.assets.loadPortraits((t) => this.stage.renderer.initTexture(t)).catch((e) => console.warn(e));
  }

  private failed(e: unknown) {
    console.error(e);
    this.hud.failure('Check your connection and that this browser supports WebGL 2, then reload. If you are running the game from its source, npm run pack makes the files in public/models.');
  }

  private get me(): Player {
    return this.game!.players[0];
  }

  private get mine(): Battle | undefined {
    return this.battles.find((b) => b.pair.home === this.me.id);
  }

  // ------------------------------------------------------------ settings and saves

  private applySettings() {
    const s = this.settings;
    const root = document.documentElement;
    root.style.setProperty('--text', String(s.text));
    root.classList.toggle('safe-colours', s.safeColours);
    root.toggleAttribute('data-large', s.text > 1);
    sound.setVolumes(s.effects, s.music);
    sound.muted = s.muted;
    if (this.stage) this.stage.shakes = s.shake;
    saveSettings(s);
  }

  private save() {
    if (this.game?.phase === 'shop' && !this.game.spectating) localStorage.setItem(SAVE, JSON.stringify(this.game));
  }

  private saved(): Game | null {
    try {
      const g = upgradeSave(JSON.parse(localStorage.getItem(SAVE) ?? 'null'));
      const known = g?.players.every((p) => [...p.units.map((u) => u.id), ...p.shop].every((id) => !id || UNIT_BY_ID[id]) && p.kit.every((i) => ITEM_BY_ID[i]));
      return g?.phase === 'shop' && known ? g : null;
    } catch {
      return null;
    }
  }

  private award(list: AchievementDef[]) {
    if (!list.length) return;
    sound.achieve();
    // A good run can earn a lot at once. Name a few and leave the rest for the album.
    const named = list.length > 4 ? list.slice(0, 3) : list;
    for (const a of named) {
      const gives = looksFrom(a.id).map(lookPhrase);
      this.hud.award(a.name, `${a.text}${gives.length ? ` You can now use the ${gives.join(' and ')}.` : ''}`);
    }
    if (named.length < list.length) this.hud.award(`And ${list.length - named.length} more`, 'See them all in your album.');
  }

  // ------------------------------------------------------------ title and pages

  private toTitle() {
    this.clearTable();
    this.coach?.finish();
    this.game = null;
    this.battles = [];
    this.stage.setFeatures([]);
    this.hud.setScreen('title');
    this.showTitle();
    music.play('title');
    this.stage.setGrid(false, false);
    this.stage.goTo('studio', (id) => this.assets.place(id));
    this.stage.setMood('day');
    this.stage.setPaper(paperFor(1, this.profile.looks.paper));
    this.stage.frame(this.hud.insets(), 'title');
    // A group portrait: a random pick, tall ones at the back. The first pick was made before loading.
    if (this.ready) this.cast = shuffle(UNITS.map((u) => u.id)).slice(0, 9);
    for (const id of this.cast) this.lineup.push(new UnitView(id, this.stage.cameras, 1, this.ready ? this.profile.looks : undefined));
    this.pose();
  }

  /** Two rows across a wide screen, three short ones on an upright one. */
  private pose() {
    const upright = innerWidth < innerHeight;
    this.lineup.forEach((v, i) => {
      const back = i < 4;
      const x = upright ? ((i % 3) - 1) * 1.95 + (Math.floor(i / 3) % 2 ? 0.2 : -0.2) : back ? (i - 1.5) * 2.05 : (i - 6) * 1.95;
      v.put(new THREE.Vector3(x, 0, upright ? Math.floor(i / 3) * 2.9 - 3 : back ? 0.4 : 2.6));
      v.face(-x * 0.07, true);
    });
  }

  private showTitle() {
    this.hud.sheet('title', sheets.titlePage(this.settings, this.saved(), this.profile, this.profile.daily[today()] ?? null));
  }

  private showAlbum() {
    this.hud.sheet('page album', sheets.albumPage(this.tab, this.profile, this.prints));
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
        this.stage.fx.pop(v.muzzleWorld(), 1.1, '#ffffff', 0.2);
        other.perform();
        setTimeout(() => v.face(-v.root.position.x * 0.07), 700);
      }, 420);
    } else v.perform();
  }

  /** Clicking someone in the line-up makes them show off. */
  private poke(x: number, y: number) {
    const v = this.stage.pick(x, y, this.lineup.map((value) => ({ at: value.centre(), r: 0.75 * value.size, value })));
    if (!v) return;
    v.cast();
    v.perform('hop');
    sound.shot(unitDef(v.id).brand);
    this.stage.fx.pop(v.muzzleWorld(), 1.5, '#ffffff', 0.24);
    this.overlay.float(v.centre().add(new THREE.Vector3(0, 0.9, 0)), unitDef(v.id).name, 'name');
  }

  // ------------------------------------------------------------ starting a run

  private clearTable() {
    for (const v of this.lineup) v.dispose();
    this.lineup = [];
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.overlay.keep(new Set());
    this.battle?.dispose();
    this.battle = null;
    this.photo = null;
    this.hud.clearBanner();
    this.hud.hideQuip();
    this.hud.clutch(false);
  }

  private newRun(options: RunOptions = {}) {
    const s = this.settings;
    const push = s.mode === 'manual' ? Math.min(s.push, this.profile.push) : 0;
    this.friend = options.friend;
    void this.startRun(newGame((Math.random() * 2 ** 31) | 0, s.mode, 'You', false, { push, nemesis: nemesisOf(this.profile), ...options }));
  }

  private dailyRun() {
    this.friend = undefined;
    const date = today();
    void this.startRun(newGame(dailySeed(date), 'program', 'You', false, { daily: date }));
  }

  /** Start playing, after waiting for any cameras that are still on their way. */
  private async startRun(g: Game) {
    if (!this.ready) {
      if (this.starting) return;
      this.starting = true;
      const show = setInterval(() => this.hud.loading(this.assets.share), 80);
      this.hud.loading(this.assets.share);
      try {
        await this.loading;
      } catch (e) {
        return this.failed(e);
      } finally {
        clearInterval(show);
        this.starting = false;
      }
    }
    this.coach?.finish();
    this.kept = null;
    this.roll = g.round > 1 ? loadRunPrints() : [];
    if (!this.roll.length) saveRunPrints([]);
    await this.hud.wipe(() => {
      this.clearTable();
      this.game = g;
      this.hud.closeSheet();
      this.toShop(false);
    });
    if (!this.settings.coached) this.teach();
  }

  private teach() {
    this.coach?.finish();
    this.settings.coached = false;
    this.coach = new Coach(this.hud.root, (at) => this.stage.toScreen(at === 'case' ? benchPos(1).setY(0.8) : boardPos(43).add(new THREE.Vector3(0, 0, 0.5))), () => {
      this.coach = null;
      this.settings.coached = true;
      saveSettings(this.settings);
    });
  }

  // ------------------------------------------------------------ the shop

  /** Set the place, light, paper and marks for the round. */
  private dress() {
    const g = this.game!;
    const { set, mood } = sceneFor(g.round, g.assignment);
    this.stage.goTo(set, (id) => this.assets.place(id));
    this.stage.setMood(mood);
    this.stage.setPaper(paperFor(g.round, this.profile.looks.paper));
    this.stage.setFeatures(featuresFor(g.seed, g.round));
  }

  /** `paid` drops the last round's earnings into the purse. */
  private toShop(paid = true) {
    const g = this.game!;
    this.undoable = null;
    this.dress();
    this.hud.setScreen('shop');
    this.traitLevels = new Map(playerTraits(this.me).map((t) => [t.id, t.level]));
    this.refresh(true);
    this.stage.setGrid(true, false);
    this.stage.frame(this.hud.insets(), 'shop');
    music.play('shop', this.me.hp <= DANGER);
    this.hud.dealSlides();
    this.welcomeRare([]);
    if (paid && g.pay) {
      const { base, interest, streak, extra, win, before } = g.pay;
      this.hud.payday([['Pay', base], ['Win', win], ['Interest', interest], ['Streak', streak], ['Perks', extra]], before, (n) => sound.clink(n));
    }
    this.save();
    this.nextChoice();
  }

  /** Show the next thing there is to choose, or clear the way for shopping. */
  private nextChoice() {
    const g = this.game!;
    const p = this.me;
    if (p.kitOffers.length) this.hud.sheet('choice', sheets.kitChoice(p.kitOffers[0], new Set([...p.kit, ...p.units.flatMap((u) => u.items)])), true);
    else if (p.perkOffers.length) this.hud.sheet('choice', sheets.perkChoice(p.perkOffers[0]), true);
    else if (g.assignmentOffer) this.hud.sheet('choice', sheets.jobChoice(g.assignmentOffer, this.hud.assignmentEnds(g)), true);
    else if (g.market) this.hud.sheet('choice market', sheets.marketPage(g), true);
    else this.hud.closeSheet();
  }

  /** Bring the table and interface in line with the game state. */
  private refresh(instant = false) {
    const g = this.game!;
    const p = this.me;
    const live = new Set(p.units.map((u) => u.uid));
    for (const [uid, v] of this.views) {
      if (live.has(uid)) continue;
      v.dispose();
      this.views.delete(uid);
    }
    this.overlay.keep(live);
    for (const u of p.units) {
      const at = u.cell !== null ? boardPos(u.cell) : benchPos(u.bench!);
      let v = this.views.get(u.uid);
      if (!v) {
        v = new UnitView(u.id, this.stage.cameras, u.star, this.profile.looks);
        this.views.set(u.uid, v);
        v.put(at);
        if (!instant) v.cast();
      } else if (this.drag?.kind !== 'unit' || this.drag.uid !== u.uid) v.hopTo(at);
      v.setStar(u.star);
      v.wear(u.items);
      v.face(u.cell !== null ? 0.6 : 0.3, instant);
    }
    this.hud.render(g, p, undefined, this.kept);
  }

  private changed(sold = false) {
    if (!sold) {
      this.undoable = null;
      this.hud.hideToast();
    }
    this.hud.stopCounting();
    this.switchTraits();
    this.refresh();
    this.save();
  }

  /** Celebrate traits that have just gone up a level. */
  private switchTraits() {
    const now = playerTraits(this.me);
    const up = now.filter((t) => t.level > (this.traitLevels.get(t.id) ?? 0));
    this.traitLevels = new Map(now.map((t) => [t.id, t.level]));
    this.hud.switchedOn(up.map((t) => t.id));
    up.forEach((t, i) => setTimeout(() => {
      if (this.game?.phase !== 'shop' || this.battle) return;
      const rare = TRAITS[t.id].levels[t.level - 1].rare;
      if (rare) sound.fanfare();
      else sound.trait(t.level);
      const color = isBrand(t.id) ? lightOf(t.id) : '#ffffff';
      for (const u of boardUnits(this.me)) {
        const d = unitDef(u.id);
        const v = this.views.get(u.uid);
        if (!v || (d.brand !== t.id && !(d.classes as string[]).includes(t.id))) continue;
        v.perform('hop');
        this.stage.fx.ring(v.root.position, 1.15, color, 0.55);
        if (rare) this.stage.fx.confetti(v.centre(), 6, [color, '#ffffff']);
      }
    }, i * 260));
  }

  private get canAct() {
    return this.game?.phase === 'shop' && !this.busy && (this.hud.sheetKind === null);
  }

  private buySlot(slot: number) {
    if (!this.canAct || !this.me.shop[slot]) return;
    const { result, upgraded } = buy(this.game!, this.me, slot);
    if (result === 'gold') this.refuse('Not enough gold for that camera.');
    else if (result === 'bench') this.refuse('Your case is full. Sell a camera or put one on the table.');
    if (result !== 'ok') return;
    sound.coin();
    this.twin = null;
    this.hud.hideCard();
    this.changed();
    if (upgraded) this.celebrate(upgraded);
  }

  private celebrate(u: OwnedUnit) {
    const v = this.views.get(u.uid);
    if (!v) return;
    v.cast();
    this.stage.fx.pop(v.centre(), 3, '#ffffff', 0.4);
    this.stage.fx.ring(v.root.position, 1.7, '#ffffff', 0.6);
    if (u.star < 3) return sound.upgrade();
    // Three stars doesn't happen often. Stop and look at it.
    sound.fanfare();
    this.hud.flash();
    this.hud.strip('Three stars', unitDef(u.id).name);
    this.stage.focus(v.root.position, 0.62);
    this.stage.dim(0.6);
    this.stage.fx.spotlight(v.root.position, 1.7, 2);
    this.stage.fx.confetti(v.centre(), unitDef(u.id).cost >= 4 ? 36 : 22, CONFETTI);
    v.perform('spin');
    setTimeout(() => {
      this.stage.focus();
      this.stage.dim(0);
    }, 1700);
  }

  private refuse(text: string) {
    sound.nope();
    this.hud.toast(text);
  }

  /** Five-gold cameras announce themselves, unless they were on the table already. */
  private welcomeRare(before: (string | null)[]) {
    if (this.me.shop.some((id) => id && unitDef(id).cost === 5 && !before.includes(id))) setTimeout(() => sound.shimmer(), 240);
  }

  private doReroll() {
    if (!this.canAct) return;
    if (!reroll(this.game!, this.me)) return this.refuse('Not enough gold for new slides.');
    sound.slide();
    this.changed();
    this.hud.dealSlides();
    this.welcomeRare([]);
  }

  private doXp() {
    if (!this.canAct) return;
    const before = this.me.level;
    if (!buyXp(this.me)) return this.refuse(this.me.level >= 9 ? 'You are at the top level.' : 'Not enough gold for experience.');
    if (this.me.level > before) sound.upgrade();
    else sound.coin();
    this.changed();
  }

  private doSell(uid: number) {
    if (!this.canAct) return;
    const u = this.me.units.find((x) => x.uid === uid);
    if (!u) return;
    this.undoable = remember(this.game!, this.me);
    const got = sell(this.game!, this.me, uid);
    sound.coin();
    this.select(null);
    this.changed(true);
    this.hud.toast(`Sold ${unitDef(u.id).name} for ${got} gold.`, 'plain', { label: 'Undo', act: 'undo' });
  }

  private doUndo() {
    if (!this.canAct || !this.undoable) return;
    undo(this.game!, this.me, this.undoable);
    sound.place();
    this.changed();
  }

  private select(uid: number | null) {
    this.selected = uid;
    if (uid === null) return this.hud.hideCard();
    const u = this.me.units.find((x) => x.uid === uid);
    const v = this.views.get(uid);
    if (!u || !v) return;
    const s = this.stage.toScreen(v.centre());
    const button = this.game!.phase === 'shop' ? `<button class="sell" data-sell="${uid}">Sell for ${sellValue(u)} gold <kbd>E</kbd></button>` : '';
    this.hud.showCard(unitCard(u, button), new DOMRect(s.x - 40, s.y - 40, 80, 80));
  }

  // ------------------------------------------------------------ battle

  private async fight() {
    if (!this.canAct) return;
    const g = this.game!;
    if (!this.me.units.length) return this.refuse('Buy at least one camera first.');
    if (boardUnits(this.me).length > teamSize(this.me)) return this.refuse('Too many cameras on the table. Move one to your case or sell one.');
    this.select(null);
    this.twin = null;
    this.busy = true;
    this.undoable = null;
    this.hud.hideToast();
    sound.focus();
    sound.iris();
    await this.hud.wipe(() => {
      this.battles = beginBattles(g);
      this.refresh();
      this.hud.setScreen('battle');
      this.stage.setGrid(true, true);
      this.stage.frame(this.hud.insets(), 'battle');
      music.play('battle', this.me.hp <= DANGER);
      this.show(this.battles.indexOf(this.mine!));
    });
    this.busy = false;
    const { pair } = this.mine!;
    const foe = this.rivalOf(pair.away);
    const pairs = this.mine!.combat.pairs[0].filter((p) => !this.profile.pairs.includes(p.id));
    if (pairs.length) {
      sound.secret();
      for (const p of pairs) this.hud.award(`Secret pair: ${p.name}`, p.text, 'secret');
    }
    if (pair.wild === 'boss') this.hud.strip('The Sinnar 8x10', 'It has no legs to stand on. It has a monorail.');
    else if (pair.wild) this.hud.strip('Loose rolls', 'Catch them for gold and a piece of kit.');
    else if (foe && !pair.ghost && (g.round < 4 || Math.random() < 0.55 || pair.away === g.nemesis)) this.hud.quip(foe.avatar, foe.name, pick(foe.meet));
  }

  private rivalOf(id: number): RivalDef | null {
    const r = this.game?.players[id]?.rival;
    return r ? RIVAL_BY_ID[r] : null;
  }

  private names(b: Battle): [string, string] {
    const g = this.game!;
    return [foeName(g, b.pair.home), `${foeName(g, b.pair.away)}${b.pair.ghost && !g.endless ? ' (copy)' : ''}`];
  }

  /** Put one of the round's battles on the table, from wherever it has got to. */
  private show(index: number) {
    const g = this.game!;
    const b = this.battles[index];
    const own = b === this.mine;
    if (this.battle) {
      this.battle.dispose();
      for (const v of this.views.values()) v.dispose();
      this.views.clear();
      this.overlay.keep(new Set());
      this.hud.clutch(false);
    }
    this.watching = index;
    this.followed = 0;
    this.select(null);
    const names = this.names(b);
    this.battle = new BattleView(this.stage, this.assets, this.overlay, b.combat, this.views, {
      signature: (f) => this.hud.signature(f.def.id, f.def.ability.name, f.team === 1),
      overtime: () => this.hud.strip('Overtime', 'Every hit lands harder and harder from now on.'),
      clutch: (on) => this.hud.clutch(on),
      finale: (winner, around) => {
        if (own && winner === 0 && around.length) this.photo = { around, in: 0.42 };
      },
    }, own ? 0 : null, own ? this.profile.looks : undefined);
    this.battle.speed = this.settings.speed;
    this.hud.hideQuip();
    if (own) this.hud.render(g, this.me, names[1]);
    else this.hud.renderWatching(g, g.players[b.pair.home], names);
    this.hud.renderPlayback(this.settings.speed, g.spectating);
    this.hud.renderReport(b.combat, own ? undefined : names);
    this.listBattles();
  }

  private listBattles() {
    const wild = this.battles[0]?.pair.wild;
    this.hud.renderElsewhere(this.battles.map((b, index) => {
      const alive = (team: Team) => b.combat.fighters.filter((f) => f.alive && f.team === team).length;
      return { index, names: this.names(b), alive: [alive(0), alive(1)] as [number, number], watching: index === this.watching, over: b.combat.over };
    }).filter((b) => !wild || b.index === this.watching));
  }

  /** Take the picture that was asked for, while the frame it is of is still there. */
  private shoot() {
    const p = this.photo;
    if (!p) return;
    this.photo = null;
    this.developed = this.stage.snapshot(p.around);
    this.hud.flash();
    sound.shutter(true);
    const g = this.game!;
    const { pair } = this.mine!;
    const caption = `${g.endless ? `Wave ${g.endless}` : `Round ${g.round}`}, ${pair.wild === 'treasure' ? 'the loose rolls' : `beat ${foeName(g, pair.away)}`}`;
    this.roll.push({ id: Date.now(), at: Date.now(), caption, src: develop(this.developed) });
    if (this.roll.length > 24) this.roll.shift();
    saveRunPrints(this.roll);
  }

  /** Wait, unless the player is in a hurry. */
  private linger(ms: number) {
    return new Promise<void>((r) => {
      const t = setTimeout(done, ms);
      function done() {
        clearTimeout(t);
        r();
      }
      this.hurry = done;
    });
  }

  private async endBattle() {
    if (this.busy) return;
    this.busy = true;
    const g = this.game!;
    const b = this.battle!;
    if (g.spectating) return this.nextWatched();
    const { pair, combat } = this.mine!;
    const watchedOwn = b.combat === combat;
    const before = g.players.map((p) => p.hp);
    this.hud.renderReport(b.combat, watchedOwn ? undefined : this.names(this.battles[this.watching]));
    const fielded = combat.fighters.filter((f) => f.team === 0).map((f) => f.def.id);
    resolveRound(g, this.battles);
    this.kept = { rows: keepReport(combat), open: false };
    const { earned } = noteRound(this.profile, g, fielded);
    saveProfile(this.profile);
    const mine = g.lastResults.find((r) => r.playerId === this.me.id)!;
    const foeId = pair.away;
    const foe = foeName(g, foeId, g.log.at(-1)!.round);
    const print = this.developed ?? undefined;
    this.developed = null;
    if (mine.won) {
      sound.won();
      this.hud.banner('Nailed it', pair.wild === 'boss' ? 'The big one is down. Your kit is waiting.' : pair.wild ? 'All rolls accounted for. Your gold and kit are waiting.' : `You beat ${escape(foe)}.`, 'won', print);
    } else {
      sound.lost();
      const what = mine.won === null ? `You and ${escape(foe)} knocked each other out` : pair.wild ? 'They got away' : `${escape(foe)} won`;
      this.hud.banner(mine.won === null ? 'Double exposure' : 'Out of focus', `${what}. ${mine.hpLost ? `You lose ${mine.hpLost} health.` : ''}`, mine.won === null ? 'draw' : 'lost');
    }
    this.award(earned);
    await this.linger(print ? 2100 : 1300);
    this.hud.clearBanner();
    if (watchedOwn) await this.settleUp(before, mine.won, mine.hpLost, foeId);
    this.hurry = null;
    if (this.game !== g) return;
    if (g.phase === 'over') return this.finishRun();
    sound.iris();
    await this.hud.wipe(() => {
      this.clearTable();
      this.battles = [];
      this.busy = false;
      this.toShop();
    });
  }

  /** The winner's surviving cameras shoot at the loser's portrait. */
  private async settleUp(before: number[], won: boolean | null, lost: number, foeId: number) {
    const g = this.game!;
    const rival = this.rivalOf(foeId);
    const result = g.lastResults.find((r) => r.playerId === foeId && r.foeId === this.me.id);
    const mine = !won;
    const taken = mine ? lost : result?.hpLost ?? 0;
    if (!taken || won === null) return;
    const loser = mine ? this.me : g.players[foeId];
    const quip = rival && (mine ? pick(rival.win) : loser.hp <= 0 ? rival.out : pick(rival.lose));
    const base = Math.min(taken, baseDamage(g.log.at(-1)!.round));
    const guns = this.battle!.combat.fighters.filter((f) => f.alive && f.team === (mine ? 1 : 0));
    const hits = [{ x: innerWidth / 2, y: innerHeight / 2, n: base }];
    let left = taken - base;
    for (const f of guns) {
      const n = Math.min(left, f.star + (f.def.cost >= 4 ? 1 : 0));
      if (n <= 0) break;
      left -= n;
      const v = this.battle!.views.get(f.uid);
      if (!v) continue;
      hits.push({ ...this.stage.toScreen(v.muzzleWorld()), n });
    }
    if (left > 0) hits[0].n += left;
    if (mine && quip) this.hud.quip(rival!.avatar, rival!.name, quip);
    const show = payoff(this.hud.root, { name: loser.name, avatar: loser.avatar, hp: before[loser.id], hits, mine, quip: mine ? undefined : quip ?? undefined, speed: Math.min(2, this.settings.speed) }, (i) => {
      sound.hurt(i);
      if (mine) this.stage.jolt(0.25);
      guns[i - 1] && this.battle?.views.get(guns[i - 1].uid)?.recoil();
    });
    this.hurry = show.skip;
    await show.done;
    this.hud.hideQuip();
  }

  // ------------------------------------------------------------ the end, and after it

  private finishRun() {
    const g = this.game!;
    localStorage.removeItem(SAVE);
    const { earned } = noteRun(this.profile, g);
    saveProfile(this.profile);
    this.award(earned);
    // The last win and any boss go in the album by themselves.
    const last = this.roll.at(-1);
    for (const p of this.roll) if (p === last || p.caption.includes('Sinnar')) this.keep(p, true);
    this.showResults(!g.endless && this.me.place !== 1 && alivePlayers(g).length > 1);
  }

  private showResults(canWatch = false) {
    const g = this.game!;
    this.clearTable();
    this.battles = [];
    this.busy = false;
    this.hud.setScreen('over');
    this.hud.hideStrip();
    this.hud.sheet('results', sheets.resultsPage({ g, me: this.me, prints: this.roll, kept: this.keptIds(), canWatch }));
    music.play('over');
    this.stage.setFeatures([]);
    this.stage.setGrid(false, false);
    this.stage.frame(this.hud.insets(), 'over');
    this.curtainCall();
  }

  private keptIds() {
    return new Set(this.prints.map((p) => p.id));
  }

  private keep(p: Print, on: boolean) {
    const rest = this.prints.filter((x) => x.id !== p.id);
    this.prints = savePrints(on ? [p, ...rest] : rest);
  }

  /** The player's last team lines up beside the results, celebrating if they won. */
  private curtainCall() {
    const team = this.me.units.filter((u) => u.cell !== null);
    const front = Math.ceil(team.length / 2);
    team.forEach((u, i) => {
      const v = new UnitView(u.id, this.stage.cameras, u.star, this.profile.looks);
      v.wear(u.items);
      const [slot, n, z] = i < front ? [i, front, 2.6] : [i - front, team.length - front, 0.2];
      v.put(new THREE.Vector3((slot - (n - 1) / 2) * 1.5, 0, z));
      v.cheer(this.me.place === 1);
      this.lineup.push(v);
    });
    if (this.me.place === 1) this.stage.fx.confetti(new THREE.Vector3(0, 1, 1.4), 40, CONFETTI);
  }

  /** Watch the rivals settle the rest of the run. */
  private async watchOn() {
    const g = this.game!;
    this.busy = true;
    keepWatching(g);
    this.hud.closeSheet();
    await this.nextWatchedRound();
  }

  private async nextWatchedRound() {
    const g = this.game!;
    sound.iris();
    await this.hud.wipe(() => {
      this.clearTable();
      this.battles = beginBattles(g);
      this.dress();
      this.hud.setScreen('battle');
      this.stage.setGrid(true, true);
      this.stage.frame(this.hud.insets(), 'battle');
      music.play('battle');
      this.show(0);
    });
    this.busy = false;
  }

  private async nextWatched() {
    const g = this.game!;
    const b = this.battles[this.watching];
    resolveRound(g, this.battles);
    const [home, away] = this.names(b);
    const { winner } = b.combat;
    this.hud.banner(winner === null ? 'Double exposure' : `${escape(winner ? away : home)} won`, `${alivePlayers(g).length} still in.`, 'draw');
    await this.linger(1200);
    this.hurry = null;
    if (this.game !== g) return;
    if ((g.phase as string) === 'over') return this.showResults();
    await this.nextWatchedRound();
  }

  // ------------------------------------------------------------ menu

  private get paused() {
    return this.game !== null && this.hud.sheetKind === 'menu';
  }

  private openMenu() {
    // Too much is moving between a battle and the shop.
    if (this.busy || this.hud.screen === 'loading' || this.hud.screen === 'over') return;
    this.cancelDrag();
    this.hud.sheet('menu', sheets.menuPage(this.settings, this.game !== null, this.game?.spectating ?? false), true);
  }

  private closeMenu() {
    this.hud.closeSheet();
    if (!this.game) return this.showTitle();
    if (this.game.phase === 'shop' && !this.game.spectating) this.nextChoice();
  }

  private async copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.hud.toast(done, 'plain');
    } catch {
      // Without permission for the clipboard, put it where it can be copied by hand.
      const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, className: 'by-hand' });
      this.hud.part('sheet').querySelector('.share')?.append(box);
      box.select();
      this.hud.toast('Press Ctrl and C to copy the selected text.', 'plain');
    }
  }

  // ------------------------------------------------------------ input

  private act(name: string) {
    const g = this.game;
    switch (name) {
      case 'new': return this.newRun();
      case 'daily': return this.dailyRun();
      case 'continue': { const s = this.saved(); return s ? void this.startRun(s) : this.toTitle(); }
      case 'title': return this.toTitle();
      case 'guide': return this.hud.sheet('page guide', sheets.guidePage());
      case 'album': return this.showAlbum();
      case 'friend': return this.hud.sheet('page friends', sheets.friendPage(), true);
      case 'close-page': this.hud.hideCard(); return this.showTitle();
      case 'menu': return this.openMenu();
      case 'resume': return this.closeMenu();
      case 'restart':
        this.hud.closeSheet();
        return g?.daily ? this.dailyRun() : this.newRun(this.friend ? { friend: this.friend } : {});
      case 'leave': return this.toTitle();
      case 'coach':
        this.settings.coached = false;
        saveSettings(this.settings);
        if (g) {
          this.closeMenu();
          this.teach();
        } else this.hud.toast('The guide will start with your next run.', 'plain');
        return;
      case 'xp': return this.doXp();
      case 'reroll': return this.doReroll();
      case 'undo': return this.doUndo();
      case 'lock':
        if (!this.canAct) return;
        this.me.locked = !this.me.locked;
        return this.changed();
      case 'report':
        if (this.kept) this.kept.open = !this.kept.open;
        return this.hud.render(g!, this.me, undefined, this.kept);
      case 'peek': return this.hud.peek();
      case 'leave-market': g!.market = null; this.save(); return this.nextChoice();
      case 'fight': return void this.fight();
      case 'skip': if (!this.busy) this.battle?.skip(); return;
      case 'endless': startEndless(g!); this.kept = null; return void this.hud.wipe(() => { this.clearTable(); this.hud.closeSheet(); this.toShop(false); });
      case 'watch': return void this.watchOn();
      case 'copy-daily': return void this.copy(dailyText(g!), 'Copied. Paste it wherever you like.');
      case 'copy-team': return void this.copy(encodeRun(this.hud.root.querySelector<HTMLInputElement>('#name')?.value ?? '', g!.tape), 'Copied. Send the code to a friend.');
    }
  }

  private choose(d: DOMStringMap) {
    const g = this.game!;
    const p = this.me;
    if (d.take) {
      takeKit(p, +d.take);
      sound.clip();
    } else if (d.perk) {
      takePerk(g, p, +d.perk);
      sound.upgrade();
    } else if (d.job) {
      const id = takeAssignment(g, +d.job);
      sound.shutter(true);
      this.hud.flash();
      this.dress();
      if (id) this.hud.strip(ASSIGNMENT_BY_ID[id].name, ASSIGNMENT_BY_ID[id].text);
    } else if (d.pick) {
      const u = pickMarket(g, p, +d.pick);
      sound.coin();
      this.changed();
      if (u && u.star > 1) this.celebrate(u);
      return this.nextChoice();
    }
    this.changed();
    this.nextChoice();
  }

  private setting(d: DOMStringMap) {
    const s = this.settings;
    if (d.toggle === 'sound') s.muted = !s.muted;
    else if (d.toggle === 'shake') s.shake = !s.shake;
    else if (d.toggle === 'safeColours') s.safeColours = !s.safeColours;
    else if (d.text) s.text = +d.text as Settings['text'];
    this.applySettings();
    sound.place();
    const key = d.toggle ? `[data-toggle="${d.toggle}"]` : `[data-text="${d.text}"]`;
    this.hud.sheet('menu', sheets.menuPage(s, this.game !== null, this.game?.spectating ?? false));
    this.hud.root.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
    if (d.text) this.reframe();
  }

  private reframe() {
    const s = this.hud.screen;
    this.stage.frame(this.hud.insets(), s === 'loading' ? 'title' : s);
  }

  /** Show details for whatever is under the pointer, or has keyboard focus. */
  private peek(target: Element) {
    const t = target.closest<HTMLElement>(PEEKABLE);
    if (!t || !this.game || this.drag?.moved) return;
    const g = this.game;
    const r = t.getBoundingClientRect();
    const { buy: slot, trait, player, kit, note } = t.dataset;
    if ((slot || kit) && !this.canAct) return;
    this.selected = null;
    if (slot) {
      const id = this.me.shop[+slot];
      if (!id) return;
      this.twin = id;
      this.hud.showCard(unitCard({ id, star: 1, items: [] }), r, 'above');
    } else if (trait) this.hud.traitCard(this.me, trait as TraitId, r);
    else if (player) this.scout(+player, r);
    else if (kit) this.hud.itemCard(this.me.kit[+kit], r, new Set([...this.me.kit.filter((_, i) => i !== +kit), ...this.me.units.flatMap((u) => u.items)]));
    else if (note) this.hud.showCard(choiceCard(note, this.hud.assignmentEnds(g)), r);
    else this.hud.purseCard(g, this.me, r);
  }

  private scout(id: number, near: DOMRect) {
    const q = this.game!.players[id];
    this.hud.scoutCard(this.game!, q, near, q.rival ? this.profile.rivals[q.rival] : undefined);
  }

  private bind() {
    const { root } = this.hud;
    /** A long press already showed the details, so letting go shouldn't also buy. */
    let pressed = false;
    root.addEventListener('click', (e) => {
      if (this.busy && this.hurry) return this.hurry();
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      if (pressed) return void (pressed = false);
      const d = t.dataset;
      if (d.act) this.act(d.act);
      else if (d.buy) this.buySlot(+d.buy);
      else if (d.sell) this.doSell(+d.sell);
      else if (d.speed) {
        this.settings.speed = +d.speed as Settings['speed'];
        if (this.battle) this.battle.speed = this.settings.speed;
        saveSettings(this.settings);
        this.hud.renderPlayback(this.settings.speed, this.game?.spectating);
      } else if (d.take || d.perk || d.job || d.pick) this.choose(d);
      else if (d.toggle || d.text) this.setting(d);
      else if (d.watch) {
        if (!this.busy && +d.watch !== this.watching) this.show(+d.watch);
      } else if (d.setMode || d.push) {
        if (d.setMode) this.settings.mode = d.setMode as Mode;
        else this.settings.push = +d.push!;
        sound.place();
        saveSettings(this.settings);
        this.showTitle();
        root.querySelector<HTMLElement>(d.setMode ? `[data-set-mode="${d.setMode}"]` : `[data-push="${d.push}"]`)?.focus();
      } else if (d.tab) {
        this.tab = d.tab as AlbumTab;
        this.showAlbum();
        root.querySelector<HTMLElement>(`[data-tab="${d.tab}"]`)?.focus();
      } else if (d.look) {
        const look = LOOK_BY_ID[d.look];
        if (!unlocked(this.profile, look.id)) return;
        this.profile.looks[look.kind] = look.id;
        saveProfile(this.profile);
        sound.clip();
        this.showAlbum();
        root.querySelector<HTMLElement>(`[data-look="${d.look}"]`)?.focus();
      } else if (d.bin) {
        this.prints = savePrints(this.prints.filter((p) => p.id !== +d.bin!));
        this.showAlbum();
      } else if (d.keep) {
        const p = this.roll.find((x) => x.id === +d.keep!)!;
        this.keep(p, !this.keptIds().has(p.id));
        sound.place();
        const on = this.keptIds().has(p.id);
        t.setAttribute('aria-pressed', String(on));
        const again = document.createElement('div');
        again.innerHTML = sheets.resultsPage({ g: this.game!, me: this.me, prints: [p], kept: this.keptIds(), canWatch: false });
        t.innerHTML = again.querySelector(`[data-keep="${p.id}"]`)!.innerHTML;
      } else if (d.player) this.scout(+d.player, t.getBoundingClientRect());
      else if (d.trait) this.hud.traitCard(this.me, d.trait as TraitId, t.getBoundingClientRect());
      else if (d.note || 'purse' in d) this.peek(t);
      else if (d.guide) this.hud.guideCard(d.guide, t.getBoundingClientRect());
    });
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = String(new FormData(e.target as HTMLFormElement).get('code') ?? '');
      const friend = decodeRun(code);
      if (friend) return this.newRun({ friend });
      this.hud.sheet('page friends', sheets.friendPage("That isn't a team code. It should start with AF1 and be copied in one piece."));
      root.querySelector<HTMLTextAreaElement>('#code')!.value = code;
    });
    root.addEventListener('input', (e) => {
      const v = (e.target as HTMLInputElement).dataset.volume as 'music' | 'effects' | undefined;
      if (!v) return;
      this.settings[v] = +(e.target as HTMLInputElement).value;
      this.applySettings();
      if (v === 'effects') sound.shutter();
    });

    // Details on hover and on keyboard focus, and on a long press where there is no hovering.
    root.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && this.peek(e.target as Element));
    root.addEventListener('focusin', (e) => (e.target as HTMLElement).matches(':focus-visible') && this.peek(e.target as Element));
    root.addEventListener('pointerout', (e) => {
      const from = (e.target as HTMLElement).closest(PEEKABLE);
      if (!from || from.contains(e.relatedTarget as Node | null)) return;
      this.twin = null;
      if (this.selected === null && e.pointerType === 'mouse') this.hud.hideCard();
    });
    let press = 0;
    root.addEventListener('pointerdown', (e) => {
      pressed = false;
      const kit = (e.target as HTMLElement).closest<HTMLElement>('[data-kit]');
      if (e.pointerType !== 'mouse' && !kit) {
        clearTimeout(press);
        press = window.setTimeout(() => {
          this.peek(e.target as Element);
          pressed = this.hud.cardOpen;
        }, 420);
      }
      if (!kit || !this.canAct || e.button !== 0) return;
      e.preventDefault();
      // Touch would otherwise keep sending everything to the button.
      if (kit.hasPointerCapture?.(e.pointerId)) kit.releasePointerCapture(e.pointerId);
      const index = +kit.dataset.kit!;
      this.drag = { kind: 'kit', index, id: this.me.kit[index], x: e.clientX, y: e.clientY, moved: false, ghost: null };
    });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, () => clearTimeout(press));

    const canvas = this.stage.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (this.busy && this.hurry) return this.hurry();
      if (!this.game) return this.poke(e.clientX, e.clientY);
      if (this.paused) return;
      const uid = this.pickUnit(e.clientX, e.clientY);
      if (uid === null) return this.select(null);
      if (this.canAct) this.drag = { kind: 'unit', uid, x: e.clientX, y: e.clientY, moved: false };
      else if (this.battle && this.me.units.some((u) => u.uid === uid)) this.select(uid);
    });
    addEventListener('pointermove', (e) => {
      this.hoverX = e.clientX;
      this.hoverY = e.clientY;
      if (this.drag) return this.dragTo(e.clientX, e.clientY);
      if (e.target !== canvas) return;
      const over = this.game && this.pickUnit(e.clientX, e.clientY) !== null;
      canvas.style.cursor = over ? 'grab' : '';
      if (this.selected === null && this.game?.phase === 'shop') this.explainMark(over ? null : this.stage.groundAt(e.clientX, e.clientY), e);
    });
    addEventListener('pointerup', (e) => this.drop(e.clientX, e.clientY));
    addEventListener('pointercancel', () => this.cancelDrag());
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => {
      if (this.hud.screen === 'title') this.pose();
      this.reframe();
    });
    root.addEventListener('pointermove', (e) => {
      const svg = (e.target as Element).closest?.<SVGSVGElement>('svg[data-chart]');
      if (svg && this.game) sheets.chartHover(svg, e.clientX, this.game, this.me);
    });
    root.addEventListener('pointerout', (e) => {
      const svg = (e.target as Element).closest?.<SVGSVGElement>('svg[data-chart]');
      if (svg && this.game && !svg.contains(e.relatedTarget as Node | null)) sheets.chartHover(svg, null, this.game, this.me);
    });
    // Browsers hold sound back until the first of these.
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => setTimeout(() => sound.wake()), { once: true });
    document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  }

  /** What a mark on the table does, while the pointer is over it. */
  private explainMark(p: THREE.Vector3 | null, at: { clientX: number; clientY: number }) {
    const g = this.game!;
    const spot = p && this.stage.spotAt(p);
    const mark = spot && 'cell' in spot ? featuresFor(g.seed, g.round).find((f) => f.cell === spot.cell) : undefined;
    if (mark) this.hud.showCard(featureCard(mark.kind), { x: at.clientX, y: at.clientY });
    else this.hud.hideCard();
  }

  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = (e.target as HTMLElement).matches?.('textarea, input:not([type="range"])');
    if (typing && e.key !== 'Escape') return;
    const k = e.key.toLowerCase();
    // On the table, Space is always the shutter, even with a button in focus; Enter presses buttons.
    // This has to come first, because holding a key would otherwise press the button as well.
    const table = this.game !== null && this.hud.sheetKind === null;
    if (k === ' ' && table) e.preventDefault();
    if (e.repeat) return;
    if (this.busy && this.hurry && (k === ' ' || k === 'enter' || k === 'escape')) {
      e.preventDefault();
      return this.hurry();
    }
    if (k === 'm') {
      this.settings.muted = !this.settings.muted;
      this.applySettings();
      this.hud.toast(this.settings.muted ? 'Sound off' : 'Sound on', 'plain');
      if (this.hud.sheetKind === 'menu') this.openMenu();
      return;
    }
    if (k === 'escape') {
      const dragging = this.drag !== null;
      this.cancelDrag();
      if (dragging) return;
      if (this.selected !== null) return this.select(null);
      this.hud.hideCard();
      if (this.hud.sheetKind === 'menu') return this.closeMenu();
      if (this.hud.sheetKind === 'page') return this.act('close-page');
      if (this.game && this.hud.peeking) return this.hud.peek(false);
      return this.game ? this.openMenu() : undefined;
    }
    if (!this.game) return;
    if (this.hud.sheetKind === 'choice' && /^[1-9]$/.test(k)) return void this.hud.part('sheet').querySelectorAll<HTMLElement>('.offers button, .stall button')[+k - 1]?.click();
    if (!table) return;
    if (k === ' ') void this.fight();
    else if (k === 'd') this.doReroll();
    else if (k === 'f') this.doXp();
    else if (k === 'z') this.doUndo();
    else if (k === 'e') {
      const uid = this.pickUnit(this.hoverX, this.hoverY) ?? this.selected;
      if (uid !== null) this.doSell(uid);
    } else if (/^[1-6]$/.test(k)) this.buySlot(+k - 1);
  }

  private pickUnit(x: number, y: number): number | null {
    if (!this.game) return null;
    const source = this.battle ? this.battle.views : this.views;
    return this.stage.pick(x, y, [...source].filter(([, v]) => !v.dead).map(([value, v]) => ({ at: v.centre(), r: 0.72 * v.size, value })));
  }

  private dragTo(x: number, y: number) {
    const d = this.drag!;
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 6) return;
    if (!d.moved) {
      d.moved = true;
      this.select(null);
      document.body.classList.add('dragging');
      if (d.kind === 'unit') this.views.get(d.uid)!.held = true;
      else {
        d.ghost = document.createElement('div');
        d.ghost.className = 'ghost';
        d.ghost.innerHTML = `<img src="${itemUrl(d.id)}" alt="" /><span></span>`;
        document.body.append(d.ghost);
      }
    }
    if (d.kind === 'kit') {
      d.ghost!.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      const over = this.pickUnit(x, y);
      const u = over !== null ? this.me.units.find((q) => q.uid === over) : undefined;
      const makes = u && combo(u.items, d.id);
      d.ghost!.querySelector('span')!.textContent = makes ? `Makes a ${ALL_ITEMS.find((i) => i.id === makes.makes)!.name.toLowerCase()}` : '';
      if (u) this.stage.mark(u.cell, u.bench, u.items.length < 3 || Boolean(makes));
      else this.stage.mark(null, null);
      return;
    }
    const u = this.me.units.find((q) => q.uid === d.uid)!;
    const selling = this.hud.overTable(y);
    this.hud.sellZone(`Drop here to sell for ${sellValue(u)} gold`, selling);
    const p = this.stage.groundAt(x, y, 0.5);
    if (p) this.views.get(d.uid)!.put(p.setY(0.5));
    const g = this.stage.groundAt(x, y);
    const spot = g && !selling ? this.stage.spotAt(g) : null;
    if (!spot) this.stage.mark(null, null);
    else if ('cell' in spot) this.stage.mark(spot.cell, null, isHomeCell(spot.cell));
    else this.stage.mark(null, spot.bench);
  }

  private drop(x: number, y: number) {
    const d = this.drag;
    if (!d) return;
    const g = this.stage.groundAt(x, y);
    const overUnit = d.kind === 'kit' && d.moved ? this.pickUnit(x, y) : null;
    this.cancelDrag();
    if (d.kind === 'kit') {
      if (!d.moved) return;
      if (overUnit === null) return;
      const u = this.me.units.find((q) => q.uid === overUnit)!;
      const makes = combo(u.items, d.id)?.makes;
      if (!equip(this.me, d.index, overUnit)) return this.refuse('That camera already carries three pieces of kit.');
      const v = this.views.get(overUnit)!;
      v.cast();
      this.stage.fx.ring(v.root.position, 1.2, makes ? '#ffd451' : '#ffffff');
      if (makes) {
        sound.upgrade();
        this.stage.fx.pop(v.centre(), 2, '#ffe9a8', 0.35);
        this.hud.strip(ITEM_BY_ID[makes].name, ITEM_BY_ID[makes].text);
      } else sound.clip();
      return this.changed();
    }
    if (!d.moved) return this.select(d.uid);
    if (this.hud.overTable(y)) return this.doSell(d.uid);
    const spot = g ? this.stage.spotAt(g) : null;
    if (!spot) return;
    const result = moveUnit(this.me, d.uid, spot);
    const size = teamSize(this.me);
    if (result === 'full') return this.refuse(`You can field ${size} cameras. Buy experience to add more.`);
    if (result === 'invalid') return this.refuse('Place cameras on your half, the left side of the paper.');
    sound.place();
    this.changed();
  }

  private cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    document.body.classList.remove('dragging');
    this.stage.mark(null, null);
    this.hud.sellZone(null);
    if (d.kind === 'kit') d.ghost?.remove();
    else {
      const v = this.views.get(d.uid);
      if (v) v.held = false;
      if (d.moved) this.refresh();
    }
  }

  // ------------------------------------------------------------ frame

  private frame(dt: number) {
    this.pad.update(dt);
    if (this.paused) return this.stage.render(dt);
    this.time += dt;
    let rate = 1;
    if (this.battle) {
      this.battle.update(dt);
      this.battle.tick(dt, this.time);
      ({ rate } = this.battle);
      this.follow();
      this.reportIn -= dt;
      if (this.reportIn <= 0 && !this.busy) {
        this.reportIn = 0.4;
        this.hud.renderReport(this.battle.combat, this.battles[this.watching] === this.mine ? undefined : this.names(this.battles[this.watching]));
        this.listBattles();
      }
      // Cameras left in the case carry on as normal.
      for (const [uid, v] of this.views) if (!this.battle.views.has(uid)) v.update(dt, this.time);
      if (this.battle.finished && !this.busy) this.battleDone();
    } else {
      const { halos } = this.stage.fx;
      const p = this.hoverX >= 0 ? this.stage.groundAt(this.hoverX, this.hoverY, 0.5) : null;
      halos.begin();
      if (this.game?.phase === 'shop') {
        for (const u of this.me.units) {
          const v = this.views.get(u.uid);
          if (!v) continue;
          v.watch(p && p.distanceTo(v.root.position) < 3.6 ? p : null);
          if (this.twin === u.id) halos.lay(v.root.position, 0.72 + Math.sin(this.time * 7) * 0.05, u.star === 1 ? '#ffffff' : '#ffd451', 0.06);
          this.overlay.sync(u.uid, v, u);
        }
      } else if (this.hud.screen === 'title') {
        this.stunts(dt);
        for (const v of this.lineup) v.watch(p && p.distanceTo(v.root.position) < 5 ? p : null);
      }
      halos.end();
      for (const v of this.views.values()) v.update(dt, this.time);
    }
    for (const v of this.lineup) v.update(dt, this.time);
    this.stage.fx.update(dt * rate);
    this.stage.debris.update(dt * rate);
    this.stage.render(dt);
    if (this.photo && (this.photo.in -= dt) <= 0) this.shoot();
    if (this.coach && (this.coachIn -= dt) <= 0 && this.game) {
      this.coachIn = 0.1;
      this.coach.update({ g: this.game, me: this.me, battle: this.battle !== null }, this.hud.sheetKind !== null || this.busy || this.drag !== null || this.game.phase === 'over');
    }
  }

  /** Every other battle keeps pace with the one on show. */
  private follow() {
    const n = this.battle!.steps - this.followed;
    this.followed = this.battle!.steps;
    for (const { combat } of this.battles) {
      if (combat === this.battle!.combat) continue;
      for (let i = 0; i < n && !combat.over; i++) combat.step();
    }
  }

  private battleDone() {
    const { mine } = this;
    // Watching someone else's, and your own is still going: back to it.
    if (mine && !mine.combat.over && this.battle!.combat !== mine.combat) return this.show(this.battles.indexOf(mine));
    void this.endBattle();
  }

  /** Handles for automated checks and for poking around in development. */
  get debug() {
    return { game: this.game, battle: this.battle, stage: this.stage, views: this.views, alive: this.game ? alivePlayers(this.game).length : 0, unitDef, profile: this.profile, settings: this.settings, PAIRS };
  }
}

const app = new App();
if (import.meta.env.DEV) Object.assign(window, { autofocus: app });
void app.start();
