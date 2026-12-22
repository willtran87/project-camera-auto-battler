import * as THREE from 'three';
import { sound } from '../audio';
import type { AchievementDef } from '../data/achievements';
import type { SetId } from '../data/choices';
import { ITEM_BY_ID } from '../data/items';
import { lookPhrase } from '../data/looks';
import { UNIT_BY_ID } from '../data/units';
import { startEndless } from '../game/round';
import { alivePlayers, newGame, surplus, upgradeSave } from '../game/state';
import type { Game, Player, RunOptions } from '../game/state';
import { listenTo } from '../ambience';
import { music } from '../music';
import { Assets } from '../render/assets';
import { pause } from '../render/pace';
import { Stage, benchPos, boardPos, paperFor } from '../render/stage';
import type { Shot } from '../render/stage';
import type { UnitView } from '../render/unitView';
import { Coach } from '../ui/coach';
import { Hud } from '../ui/hud';
import { Overlay } from '../ui/overlay';
import * as sheets from '../ui/sheets';
import type { AlbumTab, Asking } from '../ui/sheets';
import { Arena } from './arena';
import { buzz, canBuzz, setBuzz } from './buzz';
import { Catalogue } from './catalogue';
import { Cursor } from './cursor';
import { dailySeed, today } from './daily';
import { Pad } from './gamepad';
import { Hands } from './hands';
import { renew } from './offline';
import { loadPrints, loadRunPrints, savePrints, saveRunPrints } from './photos';
import type { Print } from './photos';
import { loadProfile, looksFrom, nemesisOf, noteRun, saveProfile } from './profile';
import { loadSettings, saveSettings } from './settings';
import type { Settings } from './settings';
import { dailyText, encodeRun } from './share';
import { Shop } from './shop';
import { Steady } from './steady';
import { closeStore, drop, get, put } from './store';
import type { Table } from './table';
import { holdTable, takeTable } from './tabs';
import { TestShoot } from './testShoot';
import { TitleGroup } from './titleGroup';
import { download, makeCopy, readCopy, useCopy } from './transfer';
import type { Copy } from './transfer';
import { Winners } from './winners';

const SAVE = 'autofocus.run';
const PLAY_HERE = { label: 'Play here instead', run: () => void takeTable().then(() => location.reload()) };

/** The game as a whole: loading, screens, runs from start to finish, and the frame loop. The rest is in its four parts. */
export class App {
  stage!: Stage;
  assets!: Assets;
  overlay!: Overlay;
  readonly hud = new Hud(document.getElementById('hud')!);
  readonly pad = new Pad();
  readonly settings: Settings = loadSettings();
  readonly profile = loadProfile();
  /** The album, and the frames shot during this run. */
  prints: Print[] = loadPrints();

  roll: Print[] = [];
  /** The parts that do the work. */
  readonly title = new TitleGroup(this);
  readonly winners = new Winners(this);
  readonly shop = new Shop(this);
  readonly arena = new Arena(this);
  readonly hands = new Hands(this);
  readonly cursor = new Cursor(this);
  readonly catalogue = new Catalogue(this);
  readonly test = new TestShoot(this);
  readonly views = new Map<number, UnitView>();
  /** Settles when every camera has been loaded. */
  loading: Promise<void> | null = null;
  ready = false;
  game: Game | null = null;
  friend: RunOptions['friend'];
  coach: Coach | null = null;
  tab: AlbumTab = 'prints';
  time = 0;
  coachIn = 0;
  /** A run about to be thrown away, until the player says so. */
  asking: Asking = null;
  busy = false;
  starting = false;
  /** Watches whether the computer keeps up. */
  private steady = new Steady(this.settings.eased.level, this.settings.eased.done);
  /** Somebody's progress from a file, until it is clear what to do with it. */
  private copied: Copy | null = null;

  async start() {
    if (!await holdTable(() => this.leaveTable())) return this.hud.notice('Autofocus is already open in another tab. Playing in both would mix up your runs.', PLAY_HERE);
    this.applySettings();
    this.hud.setScreen('loading');
    this.hud.loading(0);
    // Let the loading screen appear before starting on the heavy work.
    await pause();
    try {
      this.stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
      this.stage.shakes = this.settings.shake;
      this.stage.ease(this.easing);
      this.stage.onJolt = (n) => buzz(n > 0.6 ? 'boom' : 'bump');
      this.stage.onLost = () => this.lostPicture();
      this.stage.onBack = () => this.hud.notice(null);
      this.assets = new Assets((id, m) => this.stage.define(id, m), (image) => this.stage.paint.setGrain(image));
      // Shaders compile while the first models download.
      await Promise.all([this.stage.prepare(), this.assets.first(this.title.cast, (s) => {
        this.hud.loading(s);
        this.stage.upload();
      })]);
    } catch (e) {
      return this.failed(e);
    }
    this.overlay = new Overlay(document.getElementById('plates')!, this.stage);
    this.hands.bind();
    this.hud.root.dataset.fresh = '';
    this.toTitle();
    setTimeout(() => delete this.hud.root.dataset.fresh, 1600);
    this.stage.frame(this.hud.insets(), 'title', true);
    this.stage.pullFocus();
    let last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => {
      this.keepUp(now - last);
      // The first picture's time can lie before `last`: it is when the browser began on it.
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      this.frame(dt);
    });
    this.loading = this.loadRest();
    this.loading.catch(() => {});
  }

  /** What the title screen can do without. */
  async loadRest() {
    await this.stage.prepareEffects();
    await this.assets.rest(this.title.cast);
    this.ready = true;
    // Prints work without portraits, so nobody waits for these.
    void this.assets.loadPortraits((t) => this.stage.renderer.initTexture(t)).catch((e) => console.warn(e));
  }

  /** Another tab is playing now. This one stops, and keeps its hands off what is stored. */
  private leaveTable() {
    closeStore();
    this.stage?.renderer.setAnimationLoop(null);
    sound.muted = true;
    this.hud.notice('You are playing in another tab now.', PLAY_HERE);
  }

  /** The graphics card was reset. It usually comes back within a second or two. */
  private lostPicture() {
    this.hud.notice('The graphics card was reset. Getting the picture back.');
    setTimeout(() => {
      if (this.stage.lost) this.hud.notice("The picture isn't coming back by itself. Your run is saved up to the last time you were in the shop.", { label: 'Reload the game', run: renew });
    }, 8000);
  }

  /** What to do with a copy of somebody's progress: ask first. */
  async openCopy(file: File) {
    this.copied = file.size < 12e6 ? readCopy(await file.text()) : null;
    if (!this.copied) return this.hud.toast("That isn't a copy of Autofocus progress.");
    this.hud.sheet('menu', this.menuPage({ copyFrom: this.copied.at }));
    this.hud.root.querySelector<HTMLElement>('.takeaway')?.scrollIntoView({ block: 'nearest' });
    this.hud.root.querySelector<HTMLElement>('[data-act="copy-drop"]')?.focus({ preventScroll: true });
  }

  private useOpenCopy() {
    if (!this.copied || !useCopy(this.copied)) return this.hud.toast("There isn't enough room in this browser for that copy. Nothing has changed.");
    closeStore();
    location.reload();
  }

  /** A newer version has been downloaded. It never interrupts a battle. */
  newVersion() {
    if (this.hud.screen === 'battle') return void setTimeout(() => this.newVersion(), 15_000);
    this.hud.toast('A new version is ready.', 'plain', { label: 'Switch to it', act: 'update' });
  }

  failed(e: unknown) {
    console.error(e);
    this.hud.failure('Check your connection and that this browser supports WebGL 2, then reload. If you are running the game from its source, npm run pack makes the files in public/models.');
  }

  get me(): Player {
    return this.game!.players[0];
  }

  applySettings() {
    const s = this.settings;
    const root = document.documentElement;
    root.style.setProperty('--text', String(s.text));
    root.classList.toggle('safe-colours', s.safeColours);
    root.toggleAttribute('data-large', s.text > 1);
    sound.setVolumes(s.effects, s.music, s.around);
    sound.muted = s.muted;
    if (this.stage) this.stage.shakes = s.shake;
    setBuzz(s.buzz);
    this.stage?.ease(this.easing);
    saveSettings(s);
  }

  /** How much of the picture has been given up. */
  private get easing() {
    const { quality, eased } = this.settings;
    return quality === 'auto' ? eased.level : quality === 'light' ? 2 : 0;
  }

  /** Whether the computer keeps up, going by the time between two pictures in milliseconds. */
  private keepUp(gap: number) {
    const { settings: s, steady } = this;
    if (s.quality !== 'auto') return;
    if (this.busy || this.paused || !this.ready || document.hidden) return steady.skip();
    const verdict = steady.frame(gap);
    if (!verdict) return;
    s.eased = { level: steady.level, at: Date.now(), done: steady.done };
    this.applySettings();
    if (verdict === 'helped') this.hud.toast('The picture is a little lighter now, to keep it smooth. You can change that in the settings.', 'plain');
  }

  save() {
    if (this.game?.phase === 'shop' && !this.game.spectating) put(SAVE, JSON.stringify(this.game));
  }

  saved(): Game | null {
    try {
      const g = upgradeSave(JSON.parse(get(SAVE) ?? 'null'));
      const known = g?.players.every((p) => [...p.units.map((u) => u.id), ...p.shop].every((id) => !id || UNIT_BY_ID[id]) && p.kit.every((i) => ITEM_BY_ID[i]));
      return g?.phase === 'shop' && known ? g : null;
    } catch {
      return null;
    }
  }

  award(list: AchievementDef[]) {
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

  toTitle() {
    this.asking = null;
    this.clearTable();
    this.coach?.finish();
    this.game = null;
    this.arena.list = [];
    this.stage.setFeatures([]);
    this.hud.setScreen('title');
    this.showTitle();
    music.play('title');
    music.place('studio');
    listenTo('studio');
    this.stage.setGrid(false, false);
    this.stage.goTo('studio', this.assets);
    this.stage.setMood('day');
    this.stage.setPaper(paperFor(1, this.profile.looks.paper));
    this.stage.frame(this.hud.insets(), 'title');
    this.title.assemble();
  }

  showTitle() {
    if (this.hearing) this.hear(null);
    this.hud.sheet('title', sheets.titlePage(this.settings, this.saved(), this.profile, this.profile.daily[today()] ?? null, this.asking));
  }

  /** From a page back to the title screen. */
  private home() {
    if (this.catalogue.on) {
      this.catalogue.close();
      this.title.assemble();
    }
    this.showTitle();
    this.reframe();
  }

  showAlbum() {
    this.hud.sheet('page album', sheets.albumPage(this.tab, this.profile, this.prints));
  }

  clearTable() {
    this.title.clear();
    this.catalogue.close();
    this.cursor.hide();
    this.winners.clear();
    this.stage.dim(0);
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.overlay.keep(new Set());
    this.arena.battle?.dispose();
    this.arena.battle = null;
    this.arena.replaying = false;
    this.arena.inspected = null;
    this.arena.photo = null;
    this.stage.keepInSight([]);
    this.hud.clearBanner();
    this.hud.hideQuip();
    this.hud.clutch(false);
  }

  newRun(options: RunOptions = {}) {
    const s = this.settings;
    const push = s.mode === 'manual' ? Math.min(s.push, this.profile.push) : 0;
    this.friend = options.friend;
    void this.startRun(newGame((Math.random() * 2 ** 31) | 0, s.mode, 'You', false, { push, nemesis: nemesisOf(this.profile), ...options }));
  }

  dailyRun() {
    this.friend = undefined;
    const date = today();
    void this.startRun(newGame(dailySeed(date), 'program', 'You', false, { daily: date }));
  }

  /** Whoever looks after the cameras on the table just now. */
  get table(): Table {
    return this.test.on ? this.test : this.shop;
  }

  /** Wait for any cameras that are still on their way. False if they aren't coming, or somebody is waiting already. */
  async unpacked(): Promise<boolean> {
    if (!this.ready) {
      if (this.starting) return false;
      this.starting = true;
      const show = setInterval(() => this.hud.loading(this.assets.share), 80);
      this.hud.loading(this.assets.share);
      try {
        await this.loading;
      } catch (e) {
        this.failed(e);
        return false;
      } finally {
        clearInterval(show);
        this.starting = false;
      }
    }
    return true;
  }

  async startRun(g: Game) {
    if (!await this.unpacked()) return;
    this.asking = null;
    this.coach?.finish();
    this.shop.kept = null;
    this.roll = g.round > 1 ? loadRunPrints() : [];
    if (!this.roll.length) saveRunPrints([]);
    await this.hud.wipe(() => {
      this.clearTable();
      this.game = g;
      this.hud.closeSheet();
      this.shop.toShop(false);
    });
    if (!this.settings.coached) this.teach();
  }

  teach() {
    this.coach?.finish();
    this.settings.coached = false;
    this.coach = new Coach(this.hud.root, (at) => this.stage.toScreen(at === 'case' ? benchPos(1).setY(0.8) : boardPos(43).add(new THREE.Vector3(0, 0, 0.5))), () => {
      this.coach = null;
      this.settings.coached = true;
      saveSettings(this.settings);
    });
  }

  finishRun() {
    const g = this.game!;
    drop(SAVE);
    const { earned } = noteRun(this.profile, g);
    saveProfile(this.profile);
    this.award(earned);
    // The last win and any boss go in the album by themselves.
    const last = this.roll.at(-1);
    for (const p of this.roll) if (p === last || /Sinnar|Obscura/.test(p.caption)) this.keep(p, true);
    this.showResults(!g.endless && this.me.place !== 1 && alivePlayers(g).length > 1);
  }

  showResults(canWatch = false) {
    const g = this.game!;
    this.clearTable();
    this.arena.list = [];
    this.busy = false;
    this.hud.setScreen('over');
    this.hud.hideStrip();
    this.hud.sheet('results', sheets.resultsPage({ g, me: this.me, prints: this.roll, kept: this.keptIds(), canWatch }));
    music.play('over');
    if (this.me.place === 1) music.end('run');
    this.stage.setFeatures([]);
    this.stage.setGrid(false, false);
    this.title.curtainCall();
    this.stage.frame(this.hud.insets(), this.shot);
  }

  keptIds() {
    return new Set(this.prints.map((p) => p.id));
  }

  keep(p: Print, on: boolean) {
    const rest = this.prints.filter((x) => x.id !== p.id);
    this.prints = savePrints(on ? [p, ...rest] : rest);
  }

  get paused() {
    return this.hud.stopped || (this.game !== null && this.hud.sheetKind === 'menu');
  }

  openMenu() {
    // Too much is moving between a battle and the shop.
    if (this.busy || this.hud.screen === 'loading' || this.hud.screen === 'over') return;
    this.hands.cancelDrag();
    this.hud.sheet('menu', this.menuPage(), true);
  }

  /** The menu as it should be now. `more` is a question it is asking. */
  private menuPage(more: Partial<sheets.MenuState> = {}) {
    return sheets.menuPage(this.settings, { inRun: this.game !== null, passing: this.passing, buzz: canBuzz(), ...more });
  }

  /** Whether there is nothing to lose by leaving, because this isn't your run. */
  private get passing() {
    return this.test.on || (this.game?.spectating ?? false);
  }

  closeMenu() {
    this.hud.closeSheet();
    if (!this.game) return this.showTitle();
    if (this.game.phase === 'shop' && !this.game.spectating && !this.arena.replaying) this.shop.nextChoice();
    if (this.game.phase === 'test' && !this.arena.battle) this.test.refresh();
  }

  async copy(text: string, done: string) {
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

  act(name: string) {
    const g = this.game;
    switch (name) {
      case 'new':
      case 'daily':
        // A run that has got anywhere is worth asking about first.
        if (!g && (this.saved()?.round ?? 0) > 1) {
          this.asking = name;
          this.showTitle();
          return this.hud.root.querySelector<HTMLElement>('[data-act="title-back"]')?.focus();
        }
        return name === 'new' ? this.newRun() : this.dailyRun();
      case 'new-now': return this.newRun();
      case 'daily-now': return this.dailyRun();
      case 'title-back': this.asking = null; return this.showTitle();
      case 'continue': { const s = this.saved(); return s ? void this.startRun(s) : this.toTitle(); }
      case 'title': return this.toTitle();
      case 'guide': return void this.catalogue.open();
      case 'sift-all': this.catalogue.filter({ cost: 0, trait: '' }); if (this.test.on) this.test.pick(); return;
      case 'stand-attack': return this.catalogue.stand.attack();
      case 'stand-ability': return this.catalogue.stand.ability();
      case 'test': return void this.test.open();
      case 'test-fight': return void this.test.fight();
      case 'test-many': return void this.test.many();
      case 'test-back': return this.test.back();
      case 'test-kit': return this.test.kit();
      case 'test-remove': if (this.test.selected !== null) this.test.sell(this.test.selected); return;
      case 'album': return this.showAlbum();
      case 'friend': return this.hud.sheet('page friends', sheets.friendPage(), true);
      case 'close-page':
        this.hud.hideCard();
        if (!g) return this.home();
        if (this.test.on) return this.test.back();
        this.hud.closeSheet();
        return this.shop.nextChoice();
      case 'goals': if (this.shop.canAct) this.hud.sheet('page teams', sheets.goalsPage(this.me, g!.goal)); return;
      case 'sell-surplus': { const [u] = surplus(this.me); if (u) this.shop.sell(u.uid); return; }
      case 'menu': return this.openMenu();
      case 'resume': return this.closeMenu();
      case 'restart':
        this.hud.sheet('menu', this.menuPage({ asking: true }), true);
        return;
      case 'restart-now':
        this.hud.closeSheet();
        return g?.daily ? this.dailyRun() : this.newRun(this.friend ? { friend: this.friend } : {});
      case 'leave': return this.toTitle();
      case 'copy-save': return download(`autofocus-${new Date().toISOString().slice(0, 10)}.json`, makeCopy());
      case 'copy-drop': this.copied = null; return this.openMenu();
      case 'copy-use': return this.useOpenCopy();
      case 'update': return renew();
      case 'coach':
        this.settings.coached = false;
        saveSettings(this.settings);
        if (g) {
          this.closeMenu();
          this.teach();
        } else this.hud.toast('The guide will start with your next run.', 'plain');
        return;
      case 'xp': return this.shop.xp();
      case 'reroll': return this.shop.reroll();
      case 'undo': return this.shop.undo();
      case 'lock':
        if (!this.shop.canAct) return;
        this.me.locked = !this.me.locked;
        return this.shop.changed();
      case 'report':
        if (this.shop.kept) this.shop.kept.open = !this.shop.kept.open;
        return this.hud.render(g!, this.me, undefined, this.shop.kept);
      case 'peek': return this.hud.peek();
      case 'leave-market': g!.market = null; this.save(); return this.shop.nextChoice();
      case 'fight': return void this.arena.fight();
      case 'replay': return void this.arena.replay();
      case 'pause': if (!this.busy) this.arena.pause(); return;
      case 'rewind': if (!this.busy) this.arena.rewind(); return;
      case 'end-replay': return void this.arena.endReplay();
      case 'skip': if (!this.busy) this.arena.battle?.skip(); return;
      case 'endless': startEndless(g!); this.shop.kept = null; return void this.hud.wipe(() => { this.clearTable(); this.hud.closeSheet(); this.shop.toShop(false); });
      case 'watch': return void this.arena.watchOn();
      case 'copy-daily': return void this.copy(dailyText(g!), 'Copied. Paste it wherever you like.');
      case 'copy-team': return void this.copy(encodeRun(this.hud.root.querySelector<HTMLInputElement>('#name')?.value ?? '', g!.tape), 'Copied. Send the code to a friend.');
    }
  }

  /** The place whose tune is being tried out, and when the band joins in. */
  private hearing: SetId | null = null;
  private joins = 0;

  /** Try out the tune of a place: first as it sounds between battles, then as it does during one. */
  hear(place: SetId | null) {
    clearTimeout(this.joins);
    this.hearing = place === this.hearing ? null : place;
    for (const b of this.hud.root.querySelectorAll<HTMLElement>('[data-tune]')) b.setAttribute('aria-pressed', String(b.dataset.tune === this.hearing));
    music.place(this.hearing ?? 'studio');
    listenTo(this.hearing ?? 'studio');
    music.play(this.hearing ? 'shop' : 'title');
    if (!this.hearing) return;
    if (sound.muted) this.hud.toast('Sound is off. Turn it on above to hear this.', 'plain');
    this.joins = window.setTimeout(() => music.play('battle'), 14000);
  }

  setting(d: DOMStringMap) {
    const s = this.settings;
    if (d.toggle === 'sound') s.muted = !s.muted;
    else if (d.toggle === 'shake') s.shake = !s.shake;
    else if (d.toggle === 'safeColours') s.safeColours = !s.safeColours;
    else if (d.toggle === 'buzz') s.buzz = !s.buzz;
    else if (d.text) s.text = +d.text as Settings['text'];
    else if (d.quality) {
      s.quality = d.quality as Settings['quality'];
      // Choosing again is also how to have it judged afresh.
      s.eased = { level: 0, at: 0, done: false };
      this.steady = new Steady();
    }
    this.applySettings();
    sound.place();
    buzz('tap');
    const key = d.toggle ? `[data-toggle="${d.toggle}"]` : d.quality ? `[data-quality="${d.quality}"]` : `[data-text="${d.text}"]`;
    this.hud.sheet('menu', this.menuPage());
    this.hud.root.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
    if (d.text) this.reframe();
  }

  reframe() {
    this.stage.frame(this.hud.insets(), this.shot);
  }

  /** What the picture should show. */
  get shot(): Shot {
    const { screen } = this.hud;
    if (this.catalogue.on) return 'stand';
    if (screen === 'loading') return 'title';
    if (screen === 'test') return 'battle';
    return screen === 'over' && this.winners.on ? 'won' : screen;
  }

  frame(dt: number) {
    this.pad.update(dt);
    if (this.paused) return this.stage.render(dt);
    this.time += dt;
    const { arena, title } = this;
    // Slow motion slows the effects down with everything else.
    let rate = 1;
    if (arena.battle) rate = arena.update(dt);
    else {
      const { halos } = this.stage.fx;
      const at = this.hands.hoverX >= 0 ? this.stage.groundAt(this.hands.hoverX, this.hands.hoverY, 0.5) : null;
      halos.begin();
      if (this.game?.phase === 'shop') this.shop.update(at);
      else if (this.test.on) this.test.update(at);
      else if (this.catalogue.on) this.catalogue.stand.update(dt);
      else if (this.hud.screen === 'title') title.update(dt, at);
      halos.end();
      for (const v of this.views.values()) v.update(dt, this.time);
    }
    this.cursor.update(dt);
    for (const v of title.lineup) v.update(dt, this.time);
    for (const v of this.catalogue.stand.views) v.update(dt, this.time);
    this.winners.update(dt, title.lineup);
    this.stage.fx.update(dt * rate);
    this.stage.debris.update(dt * rate);
    this.stage.shows.update(dt * rate);
    this.stage.render(dt);
    arena.develop(dt);
    if (this.coach && (this.coachIn -= dt) <= 0 && this.game) {
      this.coachIn = 0.1;
      this.coach.update({ g: this.game, me: this.me, battle: arena.battle !== null }, this.hud.sheetKind !== null || this.busy || this.hands.drag !== null || this.game.phase === 'over');
    }
  }
}
