import * as THREE from 'three';
import { sound } from '../audio';
import type { AchievementDef } from '../data/achievements';
import type { SetId } from '../data/choices';
import { ITEM_BY_ID } from '../data/items';
import { lookPhrase } from '../data/looks';
import { HEROES } from '../data/opening';
import { UNIT_BY_ID } from '../data/units';
import { startEndless } from '../game/round';
import { alivePlayers, newGame, surplus, upgradeSave } from '../game/state';
import type { Game, Player, RunOptions } from '../game/state';
import { listenTo } from '../ambience';
import { music } from '../music';
import { Assets } from '../render/assets';
import { pause, shown } from '../render/pace';
import { Stage, benchPos, boardPos, paperFor } from '../render/stage';
import type { Shot } from '../render/stage';
import type { UnitView } from '../render/unitView';
import { Coach } from '../ui/coach';
import { Hud } from '../ui/hud';
import { Overlay } from '../ui/overlay';
import * as sheets from '../ui/sheets';
import type { AlbumTab, Asking } from '../ui/sheets';
import { creditsPage } from '../ui/credits';
import { specialPage } from '../ui/special';
import { twistOfWeek } from '../data/twists';
import { Arena } from './arena';
import { Binding } from './binding';
import { DailyBoard } from './board';
import { buzz, canBuzz, setBuzz } from './buzz';
import { Catalogue } from './catalogue';
import { Chatter } from './chatter';
import { Company } from './company';
import { Cursor } from './cursor';
import { dailySeed, today } from './daily';
import { Pad } from './gamepad';
import { Hands } from './hands';
import { HowTo } from './howto';
import { ACTIONS, useKeys } from './keys';
import { Live } from './live';
import { Packing } from './packing';
import { Notes } from './notes';
import { Opening } from './opening';
import { PhotoMode } from './photoMode';
import { posterOf } from './poster';
import { Puzzles } from './puzzles';
import { renew } from './offline';
import { loadPrints, loadRunPrints, savePrints, saveRunPrints } from './photos';
import type { Print } from './photos';
import { earn, loadProfile, looksFrom, nemesisOf, noteRun, saveProfile } from './profile';
import { loadSettings, saveSettings } from './settings';
import type { Settings } from './settings';
import { dailyText, encodeFight, encodeRun } from './share';
import { Shop } from './shop';
import { Steady } from './steady';
import { closeStore, drop, get, put } from './store';
import type { Table } from './table';
import { holdTable, takeTable } from './tabs';
import { TestShoot } from './testShoot';
import { TitleGroup } from './titleGroup';
import { download, makeCopy, readCopy, savePicture, useCopy } from './transfer';
import type { Copy } from './transfer';
import { Winners } from './winners';
import { learn, translate, useFinger } from '../ui/words';

const SAVE = 'autofocus.run';
/** Set for one reload, to go straight back to the run. */
const RESUME = 'autofocus.resume';
/** Set for one reload, when it is the game that reloads: straight to the title, without the film. */
const STRAIGHT = 'autofocus.straight';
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
  readonly company = new Company(this);
  readonly chatter = new Chatter(this);
  readonly packing = new Packing(this);
  readonly photo = new PhotoMode(this);
  readonly binding = new Binding(this);
  readonly howto = new HowTo(this);
  readonly puzzles = new Puzzles(this);
  readonly live = new Live(this);
  readonly board = new DailyBoard(this);
  readonly opening = new Opening(this);
  readonly notes = new Notes();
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
    if (this.settings.language !== 'en') await learn(this.settings.language);
    useFinger(matchMedia('(hover: none)').matches);
    translate(document.body);
    if (!await holdTable(() => this.leaveTable())) return this.hud.notice('Autofocus is already open in another tab. Playing in both would mix up your runs.', PLAY_HERE);
    this.applySettings();
    this.notes.add(`Opened version ${__VERSION__} on ${new Date().toISOString().slice(0, 10)}`);
    this.hud.onSheet = (kind) => kind !== 'loading' && this.notes.add(`Page: ${kind}`);
    addEventListener('error', (e) => this.stumbled(e.error));
    addEventListener('unhandledrejection', (e) => this.stumbled(e.reason));
    this.hud.setScreen('loading');
    this.hud.loading(0);
    // Let the loading screen appear before starting on the heavy work.
    await pause();
    let film = !this.reloaded() && this.opening.due;
    // Whoever is in the film stands behind the title when it ends.
    if (film) this.title.cast = [...HEROES];
    try {
      this.stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
      void shown().then(() => this.hud.rehearseTitle(sheets.titlePage(this.settings, null, this.profile, null, null)));
      this.applySettings();
      this.stage.onJolt = (n) => buzz(n > 0.6 ? 'boom' : 'bump');
      this.stage.onLost = () => this.lostPicture();
      this.stage.onBack = () => this.hud.notice(null);
      this.assets = new Assets((id, m) => this.stage.define(id, m), (image) => this.stage.paint.setGrain(image));
      // Shaders compile while the first models download.
      await Promise.all([this.stage.prepare(), this.assets.first(this.title.cast, (s) => {
        this.hud.loading(s);
        this.stage.upload();
      }), film && this.opening.load().catch((e) => {
        // The game is fine without it.
        console.warn(e);
        film = false;
      })]);
    } catch (e) {
      return this.failed(e);
    }
    // By the time there is something to play, the instruments are ready.
    if (!this.settings.muted) void music.ready();
    this.overlay = new Overlay(document.getElementById('plates')!, this.stage);
    this.hands.bind();
    this.pad.onAction = (a) => this.hands.press(ACTIONS.find((x) => x.id === a)!.key);
    const over = film ? this.opening.play(true) : Promise.resolve();
    if (!film) this.arrive();
    let last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => {
      this.keepUp(now - last);
      this.notes.frame(now - last);
      // The first picture's time can lie before `last`: it is when the browser began on it.
      const real = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.05, real);
      last = now;
      try {
        this.frame(dt, real);
        this.wrong = Math.max(0, this.wrong - dt * 0.5);
      } catch (e) {
        this.trouble(e);
      }
    });
    this.loading = this.loadRest(over);
    this.loading.catch(() => {});
    await over;
    if (film) this.arrive();
  }

  /** The title for the first time, coming into focus. */
  private arrive() {
    this.hud.root.dataset.fresh = '';
    this.toTitle();
    this.live.resume();
    setTimeout(() => delete this.hud.root.dataset.fresh, 1600);
    this.stage.frame(this.hud.insets(), 'title', true);
    this.stage.pullFocus();
  }

  /** The film again, for whoever asks for it. */
  private async watchFilm() {
    try {
      await this.opening.load();
    } catch (e) {
      console.warn(e);
      return this.hud.toast("The film couldn't be loaded. Check your connection.");
    }
    // Something else may have been started in the meantime.
    if (this.game || this.opening.on || this.hud.screen !== 'title') return;
    this.clearTable();
    await this.opening.play(false);
    this.arrive();
  }

  /** Stop waiting for a quiet moment to load the rest. */
  private hurry: () => void = () => {};

  /** What the title screen can do without. */
  async loadRest(film: Promise<void>) {
    // The camera pulls focus on the title, and nothing should make that stutter, nor the film before it. Whoever is in a hurry to play doesn't get to see it anyway.
    const quiet = new Promise<void>((r) => {
      this.hurry = r;
      void film.then(() => setTimeout(r, 1900));
    });
    await Promise.all([this.assets.rest(this.title.cast, quiet), quiet.then(() => this.stage.prepareEffects())]);
    this.ready = true;
    this.backToRun();
    // The rest of the scenery, which everything manages without.
    void this.assets.last().then(() => this.stage.dressed()).catch((e) => console.warn(e));
    // Prints work without portraits, so nobody waits for these.
    void this.assets.loadPortraits((t) => this.stage.renderer.initTexture(t)).catch((e) => console.warn(e));
  }

  /** Another tab is playing now. This one stops, and keeps its hands off what is stored. */
  private leaveTable() {
    this.opening.finish();
    closeStore();
    this.stage?.renderer.setAnimationLoop(null);
    sound.muted = true;
    this.hud.notice('You are playing in another tab now.', PLAY_HERE);
  }

  /** The graphics card was reset. It usually comes back within a second or two. */
  private lostPicture() {
    this.opening.finish();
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
    this.reload();
  }

  /** A newer version has been downloaded. It never interrupts a battle. */
  newVersion() {
    if (this.hud.screen === 'battle') return void setTimeout(() => this.newVersion(), 15_000);
    this.hud.toast('A new version is ready.', 'plain', { label: 'Switch to it', act: 'update', seconds: 20 });
  }

  private wrong = 0;
  /** Something broke that shouldn't have. One bad frame is let go; when it keeps happening, stop and offer the way back. */
  trouble(e: unknown) {
    console.error(e);
    this.notes.fault(e);
    if (++this.wrong < 4 && this.stage) return;
    if (this.hud.stopped) return;
    this.stage?.renderer.setAnimationLoop(null);
    const run = this.saved();
    this.hud.notice(run ? `Something went wrong and the game had to stop. Your run is safe, as it was at the start of round ${run.round}.` : 'Something went wrong and the game had to stop.', {
      label: run ? 'Go back to it' : 'Start the game again',
      run: () => this.startOver(),
    });
  }

  /** Load the game again and go straight on with the run. */
  private startOver() {
    try { sessionStorage.setItem(RESUME, '1'); } catch { /* Then it starts at the title. */ }
    renew();
  }

  /** Something broke outside the picture, such as behind a button. The game may well be fine, but it could also be waiting for something that never comes. */
  private stumbled(e: unknown) {
    // Browser extensions have faults of their own.
    if (this.hud.stopped || !(e instanceof Error) || e.stack?.includes('-extension://')) return;
    this.notes.fault(e);
    const run = this.game && !this.game.live ? this.saved() : null;
    this.hud.toast('Something went wrong. If the game seems stuck, start it again.', 'bad', { label: run ? `Back to the start of round ${run.round}` : 'Start again', act: 'start-over' });
  }

  /** Load the page again because something changed, not because somebody comes to play. */
  private reload() {
    try { sessionStorage.setItem(STRAIGHT, '1'); } catch { /* Then it starts with the film. */ }
    location.reload();
  }

  /** Whether the game has just done that. */
  private reloaded() {
    try {
      const was = sessionStorage.getItem(STRAIGHT) !== null;
      sessionStorage.removeItem(STRAIGHT);
      return was;
    } catch {
      return false;
    }
  }

  /** Whether this is a reload to get back to a run. */
  get returning() {
    try {
      return sessionStorage.getItem(RESUME) !== null;
    } catch {
      return false;
    }
  }

  /** After starting over because of a fault: straight on with the run. */
  private backToRun() {
    try {
      if (!sessionStorage.getItem(RESUME)) return;
      sessionStorage.removeItem(RESUME);
    } catch {
      return;
    }
    const run = this.saved();
    if (run && !this.game) void this.startRun(run);
  }

  /** What somebody trying the game out did, as a file for whoever is making it. */
  private saveNotes() {
    const gl = this.stage.renderer.getContext();
    const named = gl.getExtension('WEBGL_debug_renderer_info');
    const text = this.notes.file({
      browser: navigator.userAgent, screen: `${innerWidth} by ${innerHeight}, ${devicePixelRatio} dots to a pixel`,
      card: String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    }, this.settings, __VERSION__);
    download('autofocus-notes.txt', text, 'text/plain');
  }

  /** A picture of how the run went, to show to somebody. */
  private async savePoster() {
    const g = this.game!;
    const c = await posterOf(g, this.me, this.roll.at(-1) ?? null);
    if (await savePicture(c, 'autofocus-run.png')) this.hud.toast('Saved.', 'plain');
  }

  failed(e: unknown) {
    console.error(e);
    this.hud.failure('Check your connection and that this browser supports WebGL 2, then reload. If you are running the game from its source, npm run pack makes the files in public/models.');
  }

  get me(): Player {
    const { players } = this.game!;
    return players.find((p) => p.human) ?? players[0];
  }

  applySettings() {
    const s = this.settings;
    const root = document.documentElement;
    root.style.setProperty('--text', String(s.text));
    root.classList.toggle('safe-colours', s.safeColours);
    root.toggleAttribute('data-large', s.text > 1);
    sound.setVolumes(s.effects, s.music, s.around);
    sound.muted = s.muted;
    if (this.stage) {
      this.stage.shakes = s.shake;
      this.stage.roams = s.roams;
      this.stage.fx.gentle = s.gentle;
    }
    root.classList.toggle('gentle', s.gentle);
    useKeys(s.keys, s.pad);
    this.pad.use(s.pad);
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
    if (this.busy || this.paused || this.opening.on || !this.ready || document.hidden) return steady.skip();
    const verdict = steady.frame(gap);
    if (!verdict) return;
    s.eased = { level: steady.level, at: Date.now(), done: steady.done };
    this.applySettings();
    if (verdict === 'helped') this.hud.toast('The picture is a little lighter now, to keep it smooth. You can change that in the settings.', 'plain');
  }

  save() {
    // A shared table is not a run to come back to: the others go on.
    if (this.game?.phase === 'shop' && !this.game.spectating && !this.game.live) put(SAVE, JSON.stringify(this.game));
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

  /** The parts of the run in progress that belong to it as options, to start another like it. */
  private get same(): RunOptions {
    const g = this.game;
    return { ...(this.friend ? { friend: this.friend } : {}), ...(g?.twist ? { twist: g.twist } : {}) };
  }

  /** Look for anything that was earned outside a run. */
  earned() {
    const list = earn(this.profile, null);
    saveProfile(this.profile);
    this.award(list);
  }

  toTitle() {
    this.asking = null;
    this.clearTable();
    this.coach?.finish();
    this.game = null;
    this.live.atTitle();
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
    this.packing.clear();
    this.company.clear();
    this.stage.fx.clear();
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
    void this.startRun(newGame((Math.random() * 2 ** 31) | 0, s.mode, 'You', false, { push, quick: s.quick, nemesis: nemesisOf(this.profile), ...options }));
  }

  dailyRun() {
    this.friend = undefined;
    const date = today();
    void this.startRun(newGame(dailySeed(date), 'program', 'You', false, { daily: date }));
  }

  /** This week's special, the same for everybody: same rivals, same slides, same rule. */
  weekRun() {
    this.friend = undefined;
    const { seed, twist } = twistOfWeek();
    void this.startRun(newGame(seed, 'program', 'You', false, { twist: twist.id }));
  }

  /** Do something that ends the run that was saved, but ask first if that had got anywhere. */
  begin(label: string, go: () => void) {
    if (this.game || (this.saved()?.round ?? 0) <= 1) return go();
    this.asking = { label, go };
    this.home();
    this.hud.root.querySelector<HTMLElement>('[data-act="title-back"]')?.focus();
  }

  /** Whoever looks after the cameras on the table just now. */
  get table(): Table {
    return this.test.on ? this.test : this.puzzles.on ? this.puzzles : this.shop;
  }

  /** Wait for any cameras that are still on their way. False if they aren't coming, or somebody is waiting already. */
  async unpacked(): Promise<boolean> {
    if (!this.ready) {
      if (this.starting) return false;
      this.starting = true;
      this.hurry();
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
    this.notes.add(`${g.round > 1 ? `Back to round ${g.round} of a run` : 'New run'}: ${[g.mode, g.push ? `+${g.push}` : '', g.quick ? 'quick' : '', g.daily ? 'daily' : '', g.twist ?? '', g.live ? 'with friends' : ''].filter(Boolean).join(', ')}`);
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
    if (g.live) this.live.over();
    else drop(SAVE);
    this.notes.add(`Run over: place ${this.me.place} in round ${g.round}`);
    const { earned } = noteRun(this.profile, g);
    saveProfile(this.profile);
    this.award(earned);
    // The last win and any boss go in the album by themselves.
    const last = this.roll.at(-1);
    for (const p of this.roll) if (p === last || /Sinnar|Obscura|Durzt|Panopticam/.test(p.caption)) this.keep(p, true);
    this.showResults(!g.endless && this.me.place !== 1 && alivePlayers(g).length > 1);
  }

  showResults(canWatch = false) {
    const g = this.game!;
    this.clearTable();
    this.arena.list = [];
    this.busy = false;
    this.hud.setScreen('over');
    this.hud.hideStrip();
    this.hud.sheet('results', sheets.resultsPage({ g, me: this.me, prints: this.roll, kept: this.keptIds(), canWatch, name: this.settings.name }));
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
    return this.hud.stopped || this.photo.on || (this.game !== null && this.hud.sheetKind === 'menu');
  }

  openMenu() {
    // Too much is moving between a battle and the shop.
    if (this.busy || this.photo.on || this.hud.screen === 'loading' || this.hud.screen === 'over') return;
    this.hands.cancelDrag();
    this.binding.stop();
    this.hud.sheet('menu', this.menuPage(), true);
  }

  /** The menu as it should be now. `more` is a question it is asking. */
  private menuPage(more: Partial<sheets.MenuState> = {}) {
    return sheets.menuPage(this.settings, { inRun: this.game !== null, passing: this.passing, buzz: canBuzz(), ...more });
  }

  /** Whether there is nothing to lose by leaving, because this isn't your run. */
  private get passing() {
    return this.test.on || this.puzzles.on || this.game?.live !== undefined || this.game?.phase === 'watch' || (this.game?.spectating ?? false);
  }

  closeMenu() {
    this.hud.closeSheet();
    if (!this.game) return this.showTitle();
    if (this.game.phase === 'shop' && !this.game.spectating && !this.arena.replaying) this.shop.nextChoice();
    if (this.game.phase === 'test' && !this.arena.battle) this.test.refresh();
    if (this.puzzles.on && !this.arena.battle) this.puzzles.refresh();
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
      case 'new': return this.begin('Start a new game', () => this.newRun());
      case 'daily': return this.begin('Start the daily shoot', () => this.dailyRun());
      case 'week': return this.begin("Start this week's run", () => this.weekRun());
      case 'ask-now': return this.asking?.go();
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
      case 'special': return this.hud.sheet('page special-runs', specialPage(this.profile), true);
      case 'howto': return this.howto.open();
      case 'opening': return void this.watchFilm();
      case 'credits': return this.hud.sheet('page credits', creditsPage(), true);
      case 'puzzles': return this.puzzles.list();
      case 'puzzle-try': return void this.puzzles.fight();
      case 'puzzle-again': return this.puzzles.reset();
      case 'puzzle-next': return this.puzzles.next();
      case 'puzzle-hint': return this.puzzles.hint();
      case 'live': return void this.live.open();
      case 'live-server': return this.live.otherServer();
      case 'live-full': return this.live.length(false);
      case 'live-quick': return this.live.length(true);
      case 'live-copy': return this.live.invite();
      case 'live-start': return this.live.start();
      case 'live-back': return this.live.back();
      case 'live-leave': this.live.leave(); return this.showTitle();
      case 'board': return void this.board.open();
      case 'board-send': return void this.board.open(true);
      case 'photo': if (this.hud.sheetKind === 'menu') this.closeMenu(); return this.photo.open();
      case 'photo-take': return this.photo.take('album');
      case 'photo-file': return this.photo.take('file');
      case 'photo-close': return this.photo.close();
      case 'keys': return this.binding.open();
      case 'keys-reset': return this.binding.reset();
      case 'poster': return void this.savePoster();
      case 'copy-battle': return void this.copy(encodeFight(this.hud.root.querySelector<HTMLInputElement>('#name')?.value ?? '', g!.last!), 'Copied. Whoever you send it to can watch this battle.');
      case 'story': return this.shop.story();
      case 'close-page':
        this.hud.hideCard();
        if (!g) return this.home();
        if (this.test.on) return this.test.back();
        if (this.puzzles.on) return this.hud.closeSheet();
        if (g.phase === 'over') return this.showResults();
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
        return g?.daily ? this.dailyRun() : this.newRun(this.same);
      case 'leave': return this.toTitle();
      case 'notes': return this.saveNotes();
      case 'copy-save': return download(`autofocus-${new Date().toISOString().slice(0, 10)}.json`, makeCopy());
      case 'copy-drop': this.copied = null; return this.openMenu();
      case 'copy-use': return this.useOpenCopy();
      case 'update': return renew();
      case 'start-over': return this.startOver();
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
    else if (d.toggle === 'roams') s.roams = !s.roams;
    else if (d.toggle === 'gentle') s.gentle = !s.gentle;
    else if (d.toggle === 'film') s.film = !s.film;
    else if (d.toggle === 'safeColours') s.safeColours = !s.safeColours;
    else if (d.toggle === 'buzz') s.buzz = !s.buzz;
    else if (d.text) s.text = +d.text as Settings['text'];
    else if (d.language) {
      if (d.language === s.language) return;
      s.language = d.language as Settings['language'];
      saveSettings(s);
      // Everything on the screen was written in the old one.
      return this.reload();
    }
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
    this.crowd = this.hud.crowd;
    this.stage.frame(this.hud.insets(), this.shot);
  }

  private crowd: number[] = [];

  /** Move the table if something came that needs room. What goes leaves its room free until the next round: the table never slips away under a hand. */
  makeRoom() {
    if (this.hud.crowd.some((n, i) => n > (this.crowd[i] ?? 0))) this.reframe();
  }

  /** What the picture should show. */
  get shot(): Shot {
    const { screen } = this.hud;
    if (this.catalogue.on) return 'stand';
    if (screen === 'loading') return 'title';
    // A puzzle hands you your cameras in the case.
    if (screen === 'test') return this.puzzles.on ? 'shop' : 'battle';
    return screen === 'over' && this.winners.on ? 'won' : screen;
  }

  /** `real` is how long it has really been, for what has to stay with its sound. */
  frame(dt: number, real = dt) {
    this.pad.update(dt);
    if (this.opening.on) {
      this.time += dt;
      try {
        return this.opening.update(real);
      } catch (e) {
        // Then without the rest of it.
        console.error(e);
        this.notes.fault(e);
        return this.opening.finish();
      }
    }
    if (this.paused) {
      this.stage.render(dt);
      return this.photo.develop();
    }
    this.time += dt;
    const { arena, title } = this;
    // Slow motion slows the effects down with everything else.
    let rate = 1;
    if (arena.battle) rate = arena.update(dt);
    else {
      const { halos } = this.stage.fx;
      const at = this.hands.hoverX >= 0 ? this.stage.groundAt(this.hands.hoverX, this.hands.hoverY, 0.5) : null;
      halos.begin();
      if (this.game?.phase === 'shop') {
        this.shop.update(at);
        this.chatter.update(dt, this.busy || this.hud.sheetKind !== null || this.hands.drag !== null || this.cursor.holding !== null);
      } else if (this.puzzles.on) this.puzzles.update(at);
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
    this.packing.update(dt, title.lineup);
    if (this.game) this.company.update(dt * rate);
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
