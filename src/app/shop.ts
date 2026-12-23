import type * as THREE from 'three';
import { listenTo } from '../ambience';
import { sound } from '../audio';
import { ASSIGNMENT_BY_ID } from '../data/choices';
import { ITEM_BY_ID } from '../data/items';
import { TRAITS, traitIds, traitsOf } from '../data/traits';
import type { TraitId } from '../data/types';
import { unitDef } from '../data/units';
import { pickMarket } from '../game/ai';
import { featuresFor } from '../game/schedule';
import {
  BENCH_SIZE, POOL_SIZE, boardUnits, buy, buyXp, canTrade, copiesIn, copiesLeft, foeName, freeBench, moveUnit, playerTraits, remember, reroll, sell, sellValue, kitTrouble, surplus, takeAssignment, takeCopy, takeKit, takePerk,
  takeWay, teamSize, tradePerk, undo,
} from '../game/state';
import type { OwnedUnit, Spot, Undo } from '../game/state';
import { music } from '../music';
import { lightOf } from '../render/battleView';
import { sceneFor } from '../render/mood';
import { benchPos, boardPos, paperFor } from '../render/stage';
import { UnitView } from '../render/unitView';
import { CELLS, isHomeCell } from '../sim/hex';
import { unitCard } from '../ui/cards';
import type { Outlook } from '../ui/cards';
import { isBrand } from '../ui/icons';
import type { KeptRow, Story } from '../ui/report';
import { storyPage } from '../ui/story';
import * as sheets from '../ui/sheets';
import { kbd } from '../ui/text';
import { say } from '../voices';
import type { App } from './app';
import { buzz } from './buzz';
import type { Table } from './table';
import { CONFETTI, DANGER } from './util';

/** Everything a player can do between battles. */
export class Shop implements Table {
  undoable: Undo | null = null;
  selected: number | null = null;
  /** Camera whose slide is being looked at, so its copies on the table light up. */
  twin: string | null = null;
  /** When it opened. Someone hurrying past a result shouldn't start the next battle by accident. */
  opened = 0;
  traitLevels = new Map<TraitId, number>();
  kept: { rows: KeptRow[]; open: boolean; why: string; story: Story } | null = null;

  constructor(private readonly app: App) {}

  /** What one of the slides on offer would do for the team. */
  outlook(id: string): Outlook {
    const g = this.app.game!;
    const p = this.app.me;
    const team = boardUnits(p);
    const now = new Map(playerTraits(p).map((t) => [t.id, t]));
    const then = team.some((u) => u.id === id) ? [] : traitsOf([...team, id], p.perks);
    return {
      traits: then.filter((t) => t.count > (now.get(t.id)?.count ?? 0)).map((t) => ({
        id: t.id, now: now.get(t.id)?.count ?? 0, then: t.count, on: t.level > (now.get(t.id)?.level ?? 0),
        need: TRAITS[t.id].levels.find((l) => l.need > t.count)?.need ?? 0,
      })),
      left: copiesLeft(g, p, id), all: POOL_SIZE[unitDef(id).cost], owned: p.units.filter((u) => u.id === id).reduce((n, u) => n + copiesIn(u.star), 0),
    };
  }

  /** Set the place, light, paper and marks for the round. */
  dress() {
    const g = this.app.game!;
    const { set, mood } = sceneFor(g.round, g.assignment);
    this.app.stage.goTo(set, this.app.assets);
    this.app.stage.setMood(mood);
    music.place(set);
    listenTo(set);
    this.app.stage.setPaper(paperFor(g.round, this.app.profile.looks.paper));
    this.app.stage.setFeatures(featuresFor(g, g.round));
  }

  /** How the last battle went, from start to finish. */
  story() {
    if (!this.kept || (this.app.game?.phase !== 'shop' && this.app.game?.phase !== 'over')) return;
    this.app.hud.sheet('page story', storyPage(this.kept.story, this.kept.rows, this.kept.why));
  }

  /** Kit that somebody on the table could carry, but nobody does, in a sentence. */
  unusedKit(): string | null {
    const p = this.app.me;
    const idle = p.kit.filter((i) => boardUnits(p).some((u) => kitTrouble(p, u, i) === null));
    if (!idle.length) return null;
    return idle.length === 1 ? `Nobody is carrying your ${ITEM_BY_ID[idle[0]].name.toLowerCase()}.` : `You have ${idle.length} pieces of kit that nobody carries.`;
  }

  /** `paid` drops the last round's earnings into the purse. */
  toShop(paid = true) {
    const g = this.app.game!;
    this.undoable = null;
    this.opened = performance.now();
    this.dress();
    this.app.hud.setScreen('shop');
    const next = g.next.find((x) => x.home === this.app.me.id);
    this.app.company.seat(next && !next.wild ? this.app.arena.rivalOf(next.away)?.id ?? null : null, sceneFor(g.round, g.assignment).set, true);
    this.traitLevels = new Map(playerTraits(this.app.me).map((t) => [t.id, t.level]));
    this.refresh(true);
    this.app.stage.setGrid(true, false);
    this.app.reframe();
    music.play('shop', this.app.me.hp <= DANGER);
    this.app.hud.dealSlides();
    this.welcomeRare([]);
    if (paid && g.pay) {
      const { base, interest, streak, extra, win, before } = g.pay;
      this.app.hud.payday([['Pay', base], ['Win', win], ['Interest', interest], ['Streak', streak], ['Perks', extra]], before, (n) => sound.clink(n));
    }
    this.app.save();
    this.nextChoice();
    this.app.live.arrive();
    this.app.hud.say([g.endless ? `Wave ${g.endless}.` : `Round ${g.round}.`, `You have ${this.app.me.gold} gold and ${this.app.me.hp} health.`, next ? `Next you meet ${foeName(g, next.away)}.` : '', this.offers()].filter(Boolean).join(' '));
  }

  /** The slides, read out. */
  private offers() {
    const list = this.app.me.shop.map((id, i) => (id ? `${i + 1}, ${unitDef(id).name} for ${unitDef(id).cost}` : '')).filter(Boolean);
    return list.length ? `For sale: ${list.join('. ')}.` : '';
  }

  /** Show the next thing there is to choose, or clear the way for shopping. */
  nextChoice() {
    const g = this.app.game!;
    const p = this.app.me;
    if (p.kitOffers.length) this.app.hud.sheet('choice', sheets.kitChoice(p.kitOffers[0], new Set([...p.kit, ...p.units.flatMap((u) => u.items)])), true);
    else if (p.perkOffers.length) this.app.hud.sheet('choice', sheets.perkChoice(p.perkOffers[0], canTrade(p) ? p.perks : [], p.perkOffers.length), true);
    else if (p.copyOffers.length) this.app.hud.sheet('choice', sheets.copyChoice(p.copyOffers[0]), true);
    else if (g.fork) this.app.hud.sheet('choice', sheets.wayChoice(g), true);
    else if (g.assignmentOffer) this.app.hud.sheet('choice', sheets.jobChoice(g.assignmentOffer, this.app.hud.assignmentEnds(g)), true);
    else if (g.market) this.app.hud.sheet('choice market', sheets.marketPage(g), true);
    else this.app.hud.closeSheet();
  }

  /** Bring the table and interface in line with the game state. */
  refresh(instant = false) {
    const g = this.app.game!;
    const p = this.app.me;
    const live = new Set(p.units.map((u) => u.uid));
    for (const [uid, v] of this.app.views) {
      if (live.has(uid)) continue;
      v.dispose();
      this.app.views.delete(uid);
    }
    this.app.overlay.keep(live);
    for (const u of p.units) {
      const at = u.cell !== null ? boardPos(u.cell) : benchPos(u.bench!);
      let v = this.app.views.get(u.uid);
      if (!v) {
        v = new UnitView(u.id, this.app.stage.cameras, u.star, this.app.profile.looks);
        this.app.views.set(u.uid, v);
        v.put(at);
        if (!instant) v.cast();
      } else if (this.app.hands.drag?.kind !== 'unit' || this.app.hands.drag.uid !== u.uid) {
        if (this.app.cursor.holding !== u.uid) v.hopTo(at);
      }
      v.setStar(u.star);
      v.wear(u.items);
      v.face(u.cell !== null ? 0.6 : 0.3, instant);
    }
    this.app.hud.render(g, p, undefined, this.kept);
    if (this.app.hud.screen === 'shop') this.app.makeRoom();
  }

  changed(sold = false) {
    if (!sold) {
      this.undoable = null;
      this.app.hud.hideToast();
    }
    this.app.hud.stopCounting();
    this.switchTraits();
    this.refresh();
    this.app.save();
  }

  /** Celebrate traits that have just gone up a level. */
  switchTraits() {
    const now = playerTraits(this.app.me);
    const up = now.filter((t) => t.level > (this.traitLevels.get(t.id) ?? 0));
    this.traitLevels = new Map(now.map((t) => [t.id, t.level]));
    this.app.hud.switchedOn(up.map((t) => t.id));
    up.forEach((t, i) => setTimeout(() => {
      if (this.app.game?.phase !== 'shop' || this.app.arena.battle) return;
      const rare = TRAITS[t.id].levels[t.level - 1].rare;
      if (rare) sound.fanfare();
      else sound.trait(t.level);
      const color = isBrand(t.id) ? lightOf(t.id) : '#ffffff';
      for (const u of boardUnits(this.app.me)) {
        const v = this.app.views.get(u.uid);
        if (!v || !traitIds(u.id, this.app.me.perks, u.items).includes(t.id)) continue;
        v.perform('hop');
        this.app.stage.fx.ring(v.root.position, 1.15, color, 0.55);
        if (rare) this.app.stage.fx.confetti(v.centre(), 6, [color, '#ffffff']);
      }
    }, i * 260));
  }

  /** Cameras look at the pointer, and carry their stars and kit. */
  update(at: THREE.Vector3 | null) {
    const { views, stage, overlay, me } = this.app;
    const { time } = this.app;
    for (const u of me.units) {
      const v = views.get(u.uid);
      if (!v) continue;
      v.watch(at && at.distanceTo(v.root.position) < 3.6 ? at : null);
      if (this.twin === u.id) stage.fx.halos.lay(v.root.position, 0.72 + Math.sin(time * 7) * 0.05, u.star === 1 ? '#ffffff' : '#ffd451', 0.06);
      overlay.sync(u.uid, v, u);
    }
    overlay.settle(1 / 60);
    stage.keepInSight(me.units.filter((u) => u.cell !== null && views.has(u.uid)).map((u) => ({ view: views.get(u.uid)!, color: '#ffffff' })));
  }

  get canAct() {
    return this.app.game?.phase === 'shop' && !this.app.busy && !this.app.arena.replaying && (this.app.hud.sheetKind === null);
  }

  unit(uid: number) {
    return this.app.me.units.find((u) => u.uid === uid);
  }

  unitAt(spot: Spot) {
    return this.app.me.units.find((u) => ('cell' in spot ? u.cell === spot.cell : u.bench === spot.bench));
  }

  spots(): Spot[] {
    return [...Array.from({ length: CELLS }, (_, cell) => ({ cell })).filter((s) => isHomeCell(s.cell)), ...Array.from({ length: BENCH_SIZE }, (_, bench) => ({ bench }))];
  }

  move(uid: number, to: Spot): string | null {
    const result = moveUnit(this.app.me, uid, to);
    if (result === 'full') return `You can field ${teamSize(this.app.me)} cameras. Buy experience to add more.`;
    return result === 'invalid' ? 'Place cameras on your half, the left side of the paper.' : null;
  }

  sellText = (uid: number) => `Drop here to sell for ${sellValue(this.unit(uid)!)} gold`;

  buy(slot: number) {
    if (!this.canAct || !this.app.me.shop[slot]) return;
    const { result, upgraded } = buy(this.app.game!, this.app.me, slot);
    if (result === 'gold') this.refuse('Not enough gold for that camera.');
    else if (result === 'bench') this.refuse('Your case is full. Sell a camera or put one on the table.');
    if (result !== 'ok') return;
    const id = this.app.me.shop[slot];
    sound.coin();
    this.twin = null;
    this.app.hud.hideCard();
    this.changed();
    if (upgraded) this.celebrate(upgraded);
    else if (id) say(id, 'hello');
    if (id) this.app.hud.say([`Bought ${unitDef(id).name}.`, upgraded ? `It now has ${upgraded.star} stars.` : '', `${this.app.me.gold} gold left.`].filter(Boolean).join(' '));
  }

  celebrate(u: OwnedUnit) {
    const v = this.app.views.get(u.uid);
    if (!v) return;
    v.cast();
    this.app.stage.fx.pop(v.centre(), 3, '#ffffff', 0.4);
    this.app.stage.fx.ring(v.root.position, 1.7, '#ffffff', 0.6);
    say(u.id, 'up');
    buzz(u.star < 3 ? 'up' : 'won');
    this.app.company.impressed(u.star > 2);
    if (u.star < 3) return sound.upgrade();
    // Three stars doesn't happen often. Stop and look at it.
    sound.fanfare();
    music.dip(0.12, 2.2);
    this.app.hud.flash();
    this.app.hud.strip('Three stars', unitDef(u.id).name);
    this.app.stage.focus(v.root.position, 0.62);
    this.app.stage.dim(0.6);
    this.app.stage.fx.spotlight(v.root.position, 1.7, 2);
    this.app.stage.fx.confetti(v.centre(), unitDef(u.id).cost >= 4 ? 36 : 22, CONFETTI);
    v.perform('spin');
    setTimeout(() => {
      this.app.stage.focus();
      this.app.stage.dim(0);
    }, 1700);
  }

  refuse(text: string, action?: { label: string; act: string }) {
    sound.nope();
    this.app.hud.toast(text, 'bad', action);
  }

  /** Too many cameras on the table. When the case is full, the way out is to sell the cheapest, so offer that. */
  crowded() {
    const [u] = surplus(this.app.me);
    const full = freeBench(this.app.me) === null;
    // What to do about it is written over the table already.
    this.refuse(full ? 'Too many cameras, and your case is full.' : 'Too many cameras on the table.', full ? { label: `Sell the ${unitDef(u.id).name} for ${sellValue(u)}`, act: 'sell-surplus' } : undefined);
  }

  /** Five-gold cameras announce themselves, unless they were on the table already. */
  welcomeRare(before: (string | null)[]) {
    if (this.app.me.shop.some((id) => id && unitDef(id).cost === 5 && !before.includes(id))) setTimeout(() => sound.shimmer(), 240);
  }

  reroll() {
    if (!this.canAct) return;
    if (!reroll(this.app.game!, this.app.me)) return this.refuse('Not enough gold for new slides.');
    sound.slide();
    this.changed();
    this.app.hud.dealSlides();
    this.welcomeRare([]);
    this.app.hud.say(this.offers());
  }

  xp() {
    if (!this.canAct) return;
    const before = this.app.me.level;
    if (!buyXp(this.app.me)) return this.refuse(this.app.me.level >= 9 ? 'You are at the top level.' : 'Not enough gold for experience.');
    if (this.app.me.level > before) sound.upgrade();
    else sound.coin();
    this.changed();
    this.app.hud.say(`Level ${this.app.me.level}. You may field ${teamSize(this.app.me)} cameras.`);
  }

  sell(uid: number) {
    if (!this.canAct) return;
    const u = this.app.me.units.find((x) => x.uid === uid);
    if (!u) return;
    this.undoable = remember(this.app.game!, this.app.me);
    const got = sell(this.app.game!, this.app.me, uid);
    sound.coin();
    say(u.id, 'bye');
    this.select(null);
    this.changed(true);
    this.app.hud.toast(`Sold ${unitDef(u.id).name} for ${got} gold.`, 'plain', { label: 'Undo', act: 'undo' });
  }

  undo() {
    if (!this.canAct || !this.undoable) return;
    undo(this.app.game!, this.app.me, this.undoable);
    sound.place();
    this.changed();
  }

  select(uid: number | null) {
    this.selected = uid;
    if (uid === null) return this.app.hud.hideCard();
    const u = this.app.me.units.find((x) => x.uid === uid);
    const v = this.app.views.get(uid);
    if (!u || !v) return;
    const s = this.app.stage.toScreen(v.centre());
    const button = this.app.game!.phase === 'shop' ? `<button class="sell" data-sell="${uid}">Sell for ${sellValue(u)} gold ${kbd('E')}</button>` : '';
    this.app.hud.showCard(unitCard(u, button), new DOMRect(s.x - 40, s.y - 40, 80, 80));
  }

  choose(d: DOMStringMap) {
    const g = this.app.game!;
    const p = this.app.me;
    if (d.take) {
      takeKit(p, +d.take);
      sound.clip();
    } else if (d.perk) {
      takePerk(g, p, +d.perk);
      sound.upgrade();
    } else if (d.trade) {
      if (tradePerk(g, p, d.trade)) sound.slide();
    } else if (d.copy) {
      const u = takeCopy(g, p, +d.copy);
      sound.coin();
      this.changed();
      if (u && u.star > 1) this.celebrate(u);
      return this.nextChoice();
    } else if (d.way) {
      const way = takeWay(g, +d.way);
      if (way) sound.clip();
    } else if (d.job) {
      const id = takeAssignment(g, +d.job);
      sound.shutter(true);
      this.app.hud.flash();
      this.dress();
      if (id) this.app.hud.strip(ASSIGNMENT_BY_ID[id].name, ASSIGNMENT_BY_ID[id].text);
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
}
