import * as THREE from 'three';
import { sound } from '../audio';
import { say } from '../voices';
import type { SetId } from '../data/choices';
import { ALL_ITEMS, ITEM_BY_ID } from '../data/items';
import { LOOK_BY_ID } from '../data/looks';
import { TRAITS } from '../data/traits';
import type { Star, TraitId } from '../data/types';
import { unitDef } from '../data/units';
import { featuresFor } from '../game/schedule';
import { combo, equip, kitTrouble } from '../game/state';
import type { Mode } from '../game/state';
import { itemUrl } from '../render/assets';
import { choiceCard, featureCard, unitCard } from '../ui/cards';
import type { Sift } from '../ui/catalogue';
import type { Measure } from '../ui/report';
import * as sheets from '../ui/sheets';
import { specialPage } from '../ui/special';
import { storyHover } from '../ui/story';
import type { AlbumTab } from '../ui/sheets';
import type { App } from './app';
import { buzz } from './buzz';
import { meaning } from './keys';
import type { Action } from './keys';
import { savePrints } from './photos';
import { ownFinishes, saveProfile, unlocked } from './profile';
import { saveSettings } from './settings';
import type { Settings } from './settings';
import { decodeFight, decodeRun } from './share';
import { sameSpot } from './table';

type Drag =
  | { kind: 'unit'; uid: number; x: number; y: number; moved: boolean }
  | { kind: 'kit'; index: number; id: string; x: number; y: number; moved: boolean; ghost: HTMLElement | null };

/** What shows details when pointed at. */
const PEEKABLE = '[data-buy],[data-trait],[data-player],[data-kit],[data-note],[data-purse],[data-odds]';

/** Mouse, touch and keyboard: what is under the pointer, and what the player does with it. */
export class Hands {
  drag: Drag | null = null;
  hoverX = -1;
  hoverY = -1;
  /** The slide a finger has been resting on for long enough to ask for its card. */
  private held: HTMLElement | null = null;
  /** Where the pointer was while turning the camera on the stand. */
  private turning: number | null = null;

  constructor(private readonly app: App) {}

  /** Show details for whatever is under the pointer, or has keyboard focus. */
  peek(target: Element) {
    const t = target.closest<HTMLElement>(PEEKABLE);
    if (!t || !this.app.game || this.drag?.moved) return;
    const g = this.app.game;
    const r = t.getBoundingClientRect();
    const { buy: slot, trait, player, kit, note } = t.dataset;
    if ((slot || kit) && !this.app.table.canAct) return;
    this.app.shop.selected = null;
    if (slot) {
      const id = this.app.me.shop[+slot];
      if (!id) return;
      // Slides that are still being dealt aren't where they will be. Look again once they are.
      const dealt = t.getAnimations().filter((a) => a instanceof CSSAnimation);
      if (dealt.length) return void Promise.all(dealt.map((a) => a.finished)).then(() => (t === this.held || t.matches(':hover, :focus-visible')) && this.peek(t), () => {});
      this.app.shop.twin = id;
      const outlook = this.app.shop.outlook(id);
      this.app.hud.showCard(unitCard({ id, star: 1, items: [] }, '', outlook), r, 'above');
      this.app.hud.hint(outlook.traits.map((x) => x.id));
    } else if (trait) this.traitCard(t);
    else if (player) this.scout(+player, r);
    else if (kit) this.app.hud.itemCard(this.app.me.kit[+kit], r, new Set([...this.app.me.kit.filter((_, i) => i !== +kit), ...this.app.me.units.flatMap((u) => u.items)]));
    else if (note) this.app.hud.showCard(choiceCard(note, this.app.hud.assignmentEnds(g)), r);
    else if ('odds' in t.dataset) this.app.hud.oddsCard(this.app.me, r);
    else this.app.hud.purseCard(g, this.app.me, r);
  }

  /** On the test table, the right-hand team's traits are on the right. */
  private traitCard(t: HTMLElement) {
    const { test, me, hud } = this.app;
    hud.traitCard(me, t.dataset.trait as TraitId, t.getBoundingClientRect(), test.on ? test.team(t.closest('.theirs') ? 1 : 0) : undefined);
  }

  /** Narrow down the shelf, whichever page it is on. */
  private sift(change: Partial<Sift>, focus: string) {
    this.app.catalogue.filter(change);
    if (this.app.test.on) this.app.test.pick();
    this.app.hud.part('sheet').querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  scout(id: number, near: DOMRect) {
    const q = this.app.game!.players[id];
    this.app.hud.scoutCard(this.app.game!, q, near, q.rival ? this.app.profile.rivals[q.rival] : undefined);
  }

  bind() {
    const { root } = this.app.hud;
    /** A long press already showed the details, so letting go shouldn't also buy. */
    let pressed = false;
    root.addEventListener('click', (e) => {
      if (this.app.busy && this.app.arena.hurry) return this.app.arena.hurry();
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      if (pressed) return void (pressed = false);
      const d = t.dataset;
      if (d.act) this.app.act(d.act);
      else if (d.buy) this.app.shop.buy(+d.buy);
      else if (d.sell) this.app.shop.sell(+d.sell);
      else if (d.tempo) this.app.arena.tempo(+d.tempo);
      else if (d.speed) {
        this.app.settings.speed = +d.speed as Settings['speed'];
        if (this.app.arena.battle) this.app.arena.battle.speed = this.app.settings.speed;
        saveSettings(this.app.settings);
        this.app.hud.renderPlayback(this.app.settings.speed, this.app.game?.spectating);
      } else if (d.take || d.perk || d.job || d.way || d.pick || d.trade || d.copy) this.app.shop.choose(d);
      else if (d.goal !== undefined) {
        this.app.game!.goal = d.goal || null;
        sound.place();
        this.app.act('close-page');
        this.app.shop.changed();
      }
      else if (d.twist) this.app.begin('Start with this twist', () => this.app.newRun({ twist: d.twist }));
      else if (d.puzzle) void this.app.puzzles.open(d.puzzle);
      else if (d.film) this.app.photo.choose(d.film);
      else if (d.bind) this.app.binding.ask(d.bind as Action, false);
      else if (d.bindPad) this.app.binding.ask(d.bindPad as Action, true);
      else if (d.measure) this.app.hud.measureBy(d.measure as Measure);
      else if (d.own) this.ownFinish(d.own);
      else if (d.length) {
        this.app.settings.quick = d.length === 'quick';
        sound.place();
        saveSettings(this.app.settings);
        this.app.showTitle();
        root.querySelector<HTMLElement>(`[data-length="${d.length}"]`)?.focus();
      }
      else if (d.tune) this.app.hear(d.tune as SetId);
      else if (d.cost !== undefined) this.sift({ cost: +d.cost }, `[data-cost="${d.cost}"]`);
      else if (d.star) {
        if (this.app.test.on) this.app.test.setStar(+d.star as Star);
        else this.app.catalogue.look(this.app.catalogue.showing, +d.star as Star);
      } else if (d.pickTrait) this.app.catalogue.trait(d.pickTrait as TraitId);
      else if (d.add) this.app.test.pick(+d.add as 0 | 1);
      else if (d.everyone) this.app.test.everyone(+d.everyone[0] as 0 | 1, +d.everyone[1] as Star);
      else if (d.wear) this.app.test.kit(d.wear);
      // Enter on a piece of kit. With a mouse or a finger it is dragged.
      else if (d.kit && e.isTrusted && e.detail === 0) this.app.cursor.take(+d.kit);
      else if (d.toggle || d.text || d.quality || d.language) this.app.setting(d);
      else if (d.watch) {
        if (!this.app.busy && +d.watch !== this.app.arena.watching) this.app.arena.show(+d.watch);
      } else if (d.setMode || d.push) {
        if (d.setMode) this.app.settings.mode = d.setMode as Mode;
        else this.app.settings.push = +d.push!;
        sound.place();
        saveSettings(this.app.settings);
        this.app.showTitle();
        root.querySelector<HTMLElement>(d.setMode ? `[data-set-mode="${d.setMode}"]` : `[data-push="${d.push}"]`)?.focus();
      } else if (d.tab) {
        this.app.tab = d.tab as AlbumTab;
        this.app.showAlbum();
        root.querySelector<HTMLElement>(`[data-tab="${d.tab}"]`)?.focus();
      } else if (d.look) {
        const look = LOOK_BY_ID[d.look];
        if (!unlocked(this.app.profile, look.id)) return;
        this.app.profile.looks[look.kind] = look.id;
        saveProfile(this.app.profile);
        sound.clip();
        this.app.showAlbum();
        root.querySelector<HTMLElement>(`[data-look="${d.look}"]`)?.focus();
      } else if (d.bin) {
        this.app.prints = savePrints(this.app.prints.filter((p) => p.id !== +d.bin!));
        this.app.showAlbum();
      } else if (d.keep) {
        const p = this.app.roll.find((x) => x.id === +d.keep!)!;
        this.app.keep(p, !this.app.keptIds().has(p.id));
        sound.place();
        const on = this.app.keptIds().has(p.id);
        t.setAttribute('aria-pressed', String(on));
        const again = document.createElement('div');
        again.innerHTML = sheets.resultsPage({ g: this.app.game!, me: this.app.me, prints: [p], kept: this.app.keptIds(), canWatch: false, name: '' });
        t.innerHTML = again.querySelector(`[data-keep="${p.id}"]`)!.innerHTML;
      } else if (d.player) this.scout(+d.player, t.getBoundingClientRect());
      else if (d.trait) this.traitCard(t);
      else if (d.note || 'purse' in d || 'odds' in d) this.peek(t);
      else if (d.guide) {
        if (this.app.catalogue.on) this.app.catalogue.look(d.guide);
        else if (this.app.test.on) this.app.test.add(d.guide);
        else this.app.hud.guideCard(d.guide, t.getBoundingClientRect());
      }
    });
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      const said = new FormData(form, (e as SubmitEvent).submitter);
      const field = (name: string) => String(said.get(name) ?? '');
      if (form.dataset.form === 'server') return void this.app.live.connect(field('server'), form.dataset.wants);
      if (form.dataset.form === 'table') return void this.app.live.sit(field('who'), field('table'), field('go') === 'new');
      const code = field('code');
      const friend = decodeRun(code);
      if (friend) return this.app.begin(`Play against ${friend.name}`, () => this.app.newRun({ friend }));
      const fight = decodeFight(code);
      if (fight) return void this.app.arena.watchSent(fight);
      this.app.hud.sheet('page special-runs', specialPage(this.app.profile, "That isn't a code this game knows. It should start with AF1 or AB1 and be copied in one piece."));
      root.querySelector<HTMLTextAreaElement>('#code')!.value = code;
    });
    root.addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) void this.app.openCopy(file);
      else if (t.dataset.sift) this.sift({ [t.dataset.sift]: t.value }, `[data-sift="${t.dataset.sift}"]`);
      else if (t.dataset.team) this.app.test.choose(+t.dataset.team as 0 | 1, t.value);
    });
    root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === 'find') return this.app.howto.search(t.value);
      const v = t.dataset.volume as 'music' | 'effects' | 'around' | undefined;
      if (!v) return;
      this.app.settings[v] = +(e.target as HTMLInputElement).value;
      this.app.applySettings();
      if (v === 'effects') sound.shutter();
    });

    // Details on hover and on keyboard focus, and on a long press where there is no hovering.
    root.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && this.peek(e.target as Element));
    root.addEventListener('focusin', (e) => (e.target as HTMLElement).matches(':focus-visible') && this.peek(e.target as Element));
    root.addEventListener('pointerout', (e) => {
      const from = (e.target as HTMLElement).closest(PEEKABLE);
      if (!from || from.contains(e.relatedTarget as Node | null)) return;
      this.app.shop.twin = null;
      this.app.hud.hint([]);
      if (this.app.shop.selected === null && e.pointerType === 'mouse') this.app.hud.hideCard();
    });
    let press = 0;
    root.addEventListener('pointerdown', (e) => {
      pressed = false;
      const kit = (e.target as HTMLElement).closest<HTMLElement>('[data-kit]');
      if (e.pointerType !== 'mouse' && !kit) {
        clearTimeout(press);
        press = window.setTimeout(() => {
          this.held = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]');
          this.peek(e.target as Element);
          // The card of a slide that is still being dealt comes a moment later. Letting go before that doesn't buy it either.
          pressed = this.app.hud.cardOpen || this.held !== null;
        }, 420);
      }
      if (!kit || !this.app.table.canAct || e.button !== 0) return;
      e.preventDefault();
      // Touch would otherwise keep sending everything to the button.
      if (kit.hasPointerCapture?.(e.pointerId)) kit.releasePointerCapture(e.pointerId);
      const index = +kit.dataset.kit!;
      this.drag = { kind: 'kit', index, id: this.app.me.kit[index], x: e.clientX, y: e.clientY, moved: false, ghost: null };
    });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, () => { clearTimeout(press); this.held = null; });

    const canvas = this.app.stage.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => this.app.photo.on && e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.app.photo.on && this.app.photo.wheel(e), { passive: true });
    canvas.addEventListener('pointerdown', (e) => {
      if (this.app.photo.on) return this.app.photo.down(e);
      if (e.button !== 0) return;
      if (this.app.busy && this.app.arena.hurry) return this.app.arena.hurry();
      if (this.app.catalogue.on) {
        this.turning = e.clientX;
        this.app.catalogue.stand.held = true;
        return;
      }
      if (!this.app.game) return this.app.title.poke(e.clientX, e.clientY);
      if (this.app.paused) return;
      const uid = this.pickUnit(e.clientX, e.clientY);
      if (uid === null) return this.app.arena.battle ? this.app.arena.inspect(null) : this.app.table.select(null);
      if (this.app.table.canAct && this.app.table.fixed?.(uid)) this.app.table.select(uid);
      else if (this.app.table.canAct) this.drag = { kind: 'unit', uid, x: e.clientX, y: e.clientY, moved: false };
      else if (this.app.arena.battle) this.app.arena.inspect(uid === this.app.arena.inspected ? null : uid);
    });
    addEventListener('pointermove', (e) => {
      this.hoverX = e.clientX;
      this.hoverY = e.clientY;
      if (this.app.photo.on) return this.app.photo.move(e);
      if (this.turning !== null) {
        this.app.catalogue.stand.turn((e.clientX - this.turning) * 0.011);
        this.turning = e.clientX;
        return;
      }
      if (this.drag) return this.dragTo(e.clientX, e.clientY);
      // Back to the mouse, so the keyboard's frame can go.
      if (e.isTrusted && this.app.cursor.holding === null && this.app.cursor.kit === null && Math.hypot(e.movementX, e.movementY) > 2) this.app.cursor.hide();
      if (e.target !== canvas) return;
      if (this.app.catalogue.on) return void (canvas.style.cursor = 'grab');
      const over = this.app.game && this.pickUnit(e.clientX, e.clientY) !== null;
      canvas.style.cursor = over ? (this.app.arena.battle ? 'pointer' : 'grab') : '';
      if (this.app.shop.selected === null && this.app.game?.phase === 'shop') this.explainMark(over ? null : this.app.stage.groundAt(e.clientX, e.clientY), e);
    });
    addEventListener('pointerup', (e) => this.drop(e.clientX, e.clientY));
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, (e) => {
        this.app.photo.up(e);
        this.turning = null;
        this.app.catalogue.stand.held = false;
      });
    }
    addEventListener('pointercancel', () => this.cancelDrag());
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('resize', () => {
      if (this.app.hud.screen === 'title') this.app.title.pose();
      this.app.reframe();
    });
    root.addEventListener('pointermove', (e) => {
      const svg = (e.target as Element).closest?.<SVGSVGElement>('svg[data-chart]');
      if (svg && this.app.game) sheets.chartHover(svg, e.clientX, this.app.game, this.app.me);
      const story = (e.target as Element).closest?.<SVGSVGElement>('svg[data-story]');
      if (story && this.app.shop.kept) storyHover(story, e.clientX, this.app.shop.kept.story);
    });
    root.addEventListener('pointerout', (e) => {
      const svg = (e.target as Element).closest?.<SVGSVGElement>('svg[data-chart]');
      if (svg && this.app.game && !svg.contains(e.relatedTarget as Node | null)) sheets.chartHover(svg, null, this.app.game, this.app.me);
      const story = (e.target as Element).closest?.<SVGSVGElement>('svg[data-story]');
      if (story && this.app.shop.kept && !story.contains(e.relatedTarget as Node | null)) storyHover(story, null, this.app.shop.kept.story);
    });
    // Browsers hold sound back until the first of these.
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => setTimeout(() => sound.wake()), { once: true });
    document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  }

  /** What a mark on the table does, while the pointer is over it. */
  explainMark(p: THREE.Vector3 | null, at: { clientX: number; clientY: number }) {
    const g = this.app.game!;
    const spot = p && this.app.stage.spotAt(p);
    const mark = spot && 'cell' in spot ? featuresFor(g, g.round).find((f) => f.cell === spot.cell) : undefined;
    if (mark) this.app.hud.showCard(featureCard(mark.kind), { x: at.clientX, y: at.clientY });
    else this.app.hud.hideCard();
  }

  /** Do what a key does, going by the key it was to begin with. */
  press(k: string) {
    if (this.app.hud.stopped) return;
    this.act(k, null);
  }

  key(e: KeyboardEvent) {
    if (this.app.binding.key(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = (e.target as HTMLElement).matches?.('textarea, input:not([type="range"])');
    if (typing && e.key !== 'Escape') return;
    this.act(meaning(e.key, this.app.settings.keys), e);
  }

  private act(k: string, e: KeyboardEvent | null) {
    if (!k) return;
    if (this.app.opening.on && k !== 'm') {
      // Whichever button is in focus does what it says.
      if (e?.target instanceof HTMLButtonElement && (k === 'enter' || k === ' ')) return;
      e?.preventDefault();
      return e?.repeat ? undefined : this.app.opening.key(k);
    }
    if (this.app.photo.on) {
      // Holding an arrow keeps walking. Nothing else repeats.
      if ((!e?.repeat || /^arrow|^[+=-]$/.test(k)) && this.app.photo.key(k)) e?.preventDefault();
      return;
    }
    // On the table, Space is always the shutter, even with a button in focus; Enter presses buttons.
    // This has to come first, because holding a key would otherwise press the button as well.
    const table = this.app.game !== null && this.app.hud.sheetKind === null;
    if (k === ' ' && table) e?.preventDefault();
    if (e?.repeat) return;
    if (this.app.busy && this.app.arena.hurry && (k === ' ' || k === 'enter' || k === 'escape')) {
      e?.preventDefault();
      return this.app.arena.hurry();
    }
    // Nothing works while there is no picture, or while another tab is playing.
    if (this.app.hud.stopped) return;
    if (k === 'm') {
      this.app.settings.muted = !this.app.settings.muted;
      this.app.applySettings();
      this.app.hud.toast(this.app.settings.muted ? 'Sound off' : 'Sound on', 'plain');
      if (this.app.hud.sheetKind === 'menu') this.app.openMenu();
      return;
    }
    if (k === 'p' && this.app.photo.possible) return this.app.photo.open();
    if (table && this.app.cursor.key(k)) return e?.preventDefault();
    if (k === 'escape') {
      const dragging = this.drag !== null;
      this.cancelDrag();
      if (dragging) return;
      if (this.app.arena.inspected !== null) return this.app.arena.inspect(null);
      if (this.app.table.selected !== null) return this.app.table.select(null);
      this.app.hud.hideCard();
      if (this.app.hud.sheetKind === 'menu') return this.app.closeMenu();
      if (this.app.hud.sheetKind === 'page') return this.app.act('close-page');
      if (this.app.game && this.app.hud.peeking) return this.app.hud.peek(false);
      return this.app.game ? this.app.openMenu() : undefined;
    }
    if (this.app.catalogue.on && (k === 'arrowleft' || k === 'arrowright') && !(e?.target as HTMLElement | null)?.matches('select')) return this.app.catalogue.stand.turn(k === 'arrowleft' ? -0.12 : 0.12);
    if (!this.app.game) return;
    if (this.app.hud.sheetKind === 'choice' && /^[1-9]$/.test(k)) return void this.app.hud.part('sheet').querySelectorAll<HTMLElement>('.offers button, .stall button')[+k - 1]?.click();
    if (!table) return;
    if (this.app.arena.battle && (k === 'arrowleft' || k === 'arrowright')) this.app.arena.cycle(k === 'arrowleft' ? -1 : 1);
    else if (k === ' ' && this.app.arena.replaying) this.app.act('pause');
    else if (k === ' ' && this.app.test.on) void this.app.test.fight();
    else if (k === ' ' && this.app.puzzles.on) void this.app.puzzles.fight();
    else if (k === ' ') {
      if (performance.now() - this.app.shop.opened > 700) void this.app.arena.fight();
    }
    else if (k === 'd') this.app.shop.reroll();
    else if (k === 'f') this.app.shop.xp();
    else if (k === 'z') this.app.shop.undo();
    else if (k === 'e') {
      const uid = this.pickUnit(this.hoverX, this.hoverY) ?? this.app.table.selected;
      if (uid !== null) this.app.table.sell(uid);
    } else if (/^[1-6]$/.test(k)) this.app.shop.buy(+k - 1);
  }

  pickUnit(x: number, y: number): number | null {
    if (!this.app.game) return null;
    const source = this.app.arena.battle ? this.app.arena.battle.views : this.app.views;
    return this.app.stage.pick(x, y, [...source].filter(([, v]) => !v.dead).map(([value, v]) => ({ at: v.centre(), r: 0.72 * v.size, value })));
  }

  dragTo(x: number, y: number) {
    const d = this.drag!;
    if (!d.moved && Math.hypot(x - d.x, y - d.y) < 6) return;
    if (!d.moved) {
      d.moved = true;
      this.app.table.select(null);
      document.body.classList.add('dragging');
      if (d.kind === 'unit') this.app.views.get(d.uid)!.held = true;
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
      const u = over !== null ? this.app.me.units.find((q) => q.uid === over) : undefined;
      const makes = u && combo(u.items, d.id);
      d.ghost!.querySelector('span')!.textContent = makes ? `Makes a ${ALL_ITEMS.find((i) => i.id === makes.makes)!.name.toLowerCase()}` : '';
      if (u) this.app.stage.mark(u.cell, u.bench, !kitTrouble(this.app.me, u, d.id));
      else this.app.stage.mark(null, null);
      return;
    }
    const { table } = this.app;
    const selling = this.app.hud.overTable(y);
    this.app.hud.sellZone(table.sellText(d.uid), selling);
    const p = this.app.stage.groundAt(x, y, 0.5);
    if (p) this.app.views.get(d.uid)!.put(p.setY(0.5));
    const g = this.app.stage.groundAt(x, y);
    const spot = g && !selling ? this.app.stage.spotAt(g) : null;
    if (!spot) this.app.stage.mark(null, null);
    else if ('cell' in spot) this.app.stage.mark(spot.cell, null, table.spots().some((s) => sameSpot(s, spot)));
    else this.app.stage.mark(null, table === this.app.test ? null : spot.bench);
  }

  drop(x: number, y: number) {
    const d = this.drag;
    if (!d) return;
    const g = this.app.stage.groundAt(x, y);
    const overUnit = d.kind === 'kit' && d.moved ? this.pickUnit(x, y) : null;
    this.cancelDrag();
    if (d.kind === 'kit') {
      if (!d.moved) return;
      if (overUnit === null) return;
      return this.giveKit(d.index, overUnit);
    }
    const { table } = this.app;
    if (!d.moved) return table.select(d.uid);
    if (this.app.hud.overTable(y)) return table.sell(d.uid);
    const spot = g ? this.app.stage.spotAt(g) : null;
    if (!spot) return;
    const wrong = table.move(d.uid, spot);
    if (wrong) return this.app.shop.refuse(wrong);
    sound.place();
    buzz('tap');
    say(table.unit(d.uid)!.id, 'hello');
    table.changed();
  }

  /** Put a piece of kit on a camera. */
  giveKit(index: number, uid: number) {
    const { me, shop, stage, table } = this.app;
    const id = me.kit[index];
    const u = me.units.find((q) => q.uid === uid)!;
    const makes = combo(u.items, id)?.makes;
    const { gives } = ITEM_BY_ID[id];
    const trouble = kitTrouble(me, u, id);
    if (trouble === 'already') return shop.refuse(`The ${unitDef(u.id).name} is ${TRAITS[gives!].name} already.`);
    if (trouble || !equip(me, index, uid)) return shop.refuse('That camera already carries three pieces of kit.');
    const v = this.app.views.get(uid)!;
    v.cast();
    stage.fx.ring(v.root.position, 1.2, makes ? '#ffd451' : '#ffffff');
    if (makes) {
      sound.upgrade();
      stage.fx.pop(v.centre(), 2, '#ffe9a8', 0.35);
      this.app.hud.strip(ITEM_BY_ID[makes].name, ITEM_BY_ID[makes].text);
    } else sound.clip();
    table.changed();
  }

  /** Put a finish of its own on one camera, or take it off. */
  private ownFinish(what: string) {
    const [id, finish] = what.split(':');
    const { profile } = this.app;
    const own = (profile.looks.own ??= {});
    if (finish && !ownFinishes(profile.mastery[id]).includes(finish)) return;
    if (finish) own[id] = finish;
    else delete own[id];
    saveProfile(profile);
    sound.clip();
    this.app.showAlbum();
    this.app.hud.root.querySelector<HTMLElement>(`[data-own="${what}"]`)?.focus({ preventScroll: true });
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    document.body.classList.remove('dragging');
    this.app.stage.mark(null, null);
    this.app.hud.sellZone(null);
    if (d.kind === 'kit') d.ghost?.remove();
    else {
      const v = this.app.views.get(d.uid);
      if (v) v.held = false;
      if (d.moved) this.app.table.refresh();
    }
  }
}
