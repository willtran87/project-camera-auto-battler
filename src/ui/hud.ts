import { ASSIGNMENT_BY_ID, PERK_BY_ID } from '../data/choices';
import { ITEM_BY_ID } from '../data/items';
import { RIVAL_BY_ID } from '../data/rivals';
import type { PuzzleDef } from '../data/puzzles';
import { TEAM_BY_ID } from '../data/teams';
import { TRAITS, traitIds, traitsOf } from '../data/traits';
import type { ActiveTrait } from '../data/traits';
import type { TraitId, UnitDef } from '../data/types';
import { UNITS, unitDef } from '../data/units';
import { comingUp, newPaper } from '../game/schedule';
import type { Coming } from '../game/schedule';
import {
  MAX_LEVEL, SHOP_ODDS, WILD_NAMES, XP_COST, XP_TO_NEXT, benchUnits, boardUnits, canBuy, foeName, freeBench, income, playerTraits, rerollCost, saving, teamSize,
} from '../game/state';
import type { Fight, Game, OwnedUnit, Player } from '../game/state';
import { itemUrl, portraitUrl } from '../render/assets';
import type { Insets } from '../render/stage';
import type { Combat } from '../sim/combat';
import { CELLS, HALF, cellPos, colOf } from '../sim/hex';
import { isPro, itemCard, oddsCard, stars, traitCard, unitCard } from './cards';
import { PENCIL_RING, traitIcon } from './icons';
import { measures, reportRows } from './report';
import type { KeptRow, Measure } from './report';
import { escape, kbd, lcd, ordinal, pad } from './text';
import { translated } from './words';

export type Screen = 'loading' | 'title' | 'shop' | 'battle' | 'test' | 'over';

const COMING: Record<Coming['what'], string> = {
  kit: 'New kit', perk: 'A perk', market: 'Flea market', fork: 'You choose', assignment: 'New assignment', ...WILD_NAMES,
};

/** Another battle going on in the lobby, for the list you can watch from. */
export interface Elsewhere {
  index: number;
  names: [string, string];
  alive: [number, number];
  watching: boolean;
  over: boolean;
}

export class Hud {
  private readonly el: Record<string, HTMLElement> = {};
  private readonly card: HTMLElement;
  private toastTimer = 0;
  private readonly shown: Record<string, string> = {};
  /** The damage list of the battle on show. Built once, then updated in place. */
  private report: { of: Combat; rows: Map<number, { li: HTMLElement; bar: HTMLElement; total: HTMLElement; was: string }>; lists: HTMLElement[]; order: string[] } | null = null;
  /** Traits that just switched on, to flash their tape once. */
  private fresh = new Set<TraitId>();
  /** Gold shown in the purse while coins are still falling in. */
  private counting: number | null = null;

  constructor(readonly root: HTMLElement) {
    root.innerHTML = `
      <div class="vignette" data-el="vignette" aria-hidden="true"></div>
      <div class="lcd" data-el="top" role="status"></div>
      <aside class="traits" data-el="traits" aria-label="Your traits"></aside>
      <div class="side">
        <aside class="lobby" data-el="lobby" aria-label="Photographers"></aside>
        <aside class="notes" data-el="notes" aria-label="Assignment and perks"></aside>
        <aside class="elsewhere" data-el="elsewhere" aria-label="Other battles"></aside>
      </div>
      <div class="kit" data-el="kit" aria-label="Kit"></div>
      <section class="light-table" data-el="table" aria-label="Shop"></section>
      <div class="payday" data-el="payday" aria-hidden="true"></div>
      <section class="playback" data-el="playback" aria-label="Battle controls"></section>
      <section class="desk" data-el="desk" aria-label="Test table"></section>
      <section class="friends" data-el="friends" aria-label="Who is ready"></section>
      <p class="tip" data-el="tip" role="status"></p>
      <p class="aloud" data-el="aloud" role="log" aria-live="polite"></p>
      <div class="sell-zone" data-el="sell" aria-hidden="true"></div>
      <div class="quip" data-el="quip" role="status"></div>
      <div class="signature" data-el="signature" aria-hidden="true"></div>
      <div class="strip" data-el="strip" role="status"></div>
      <div class="banner" data-el="banner" role="status"></div>
      <div class="sheet" data-el="sheet"></div>
      <div class="card" data-el="card" role="dialog" aria-label="Details" hidden></div>
      <p class="toast" data-el="toast" role="alert"></p>
      <section class="photo-bar" data-el="photo" aria-label="Photo mode"></section>
      <ol class="awards" data-el="awards" aria-live="polite"></ol>
      <div class="flash" data-el="flash" aria-hidden="true"></div>
      <div class="iris" data-el="iris" aria-hidden="true"></div>
      <div class="notice" data-el="notice" role="alertdialog" aria-label="Notice"></div>`;
    root.querySelectorAll<HTMLElement>('[data-el]').forEach((e) => (this.el[e.dataset.el!] = e));
    this.card = this.el.card;
  }

  setScreen(s: Screen) {
    this.root.dataset.screen = s;
    this.hideCard();
    if (s !== 'battle') this.clutch(false);
    if (s !== 'shop') this.stopCounting();
  }

  get screen() {
    return this.root.dataset.screen as Screen;
  }

  part(name: string) {
    return this.el[name];
  }

  /** Swap a section's markup without dropping keyboard focus. Sections that didn't change are left alone. */
  private fill(name: string, html: string) {
    if (this.shown[name] === html) return;
    this.shown[name] = html;
    const el = this.el[name];
    const key = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    el.innerHTML = html;
    if (key) el.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  /** How much there is that the table has to make room for: the hint, rows of kit, the assignment and perks, and the panel under the test table. */
  get crowd() {
    translated();
    // On an upright phone with large text the hint hides the assignment and perks. Once it has gone they need their room back.
    const notes = this.el.notes.checkVisibility() ? this.el.notes.childNodes.length : 0;
    return [this.el.tip.textContent ? 1 : 0, Math.ceil(this.el.kit.childNodes.length / 4), notes, this.el.desk.offsetHeight];
  }

  insets(): Insets {
    translated();
    const box = (n: string) => this.el[n].getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // Upright screens stack things above and below the table instead of beside it.
    const upright = innerWidth < innerHeight;
    if (this.el.sheet.classList.contains('guide')) {
      // The shelf on one side, and what is said about the camera under it.
      const sheet = box('sheet');
      if (upright) return { left: 0, right: 0, top: 0, bottom: innerHeight - sheet.top };
      const below = this.el.sheet.querySelector('.specimen')!.getBoundingClientRect();
      return { left: sheet.right, right: 0, top: 0, bottom: innerHeight - below.top };
    }
    if (this.screen === 'title' || this.screen === 'loading') {
      const start = this.el.sheet.querySelector<HTMLElement>('.start')?.offsetHeight ?? 0;
      // The group stands low in the picture, so it only has to move up for an unusually tall panel.
      const bottom = upright ? start : Math.max(0, start - innerHeight * 0.16) * 2 + Math.max(0, innerWidth / innerHeight - 1.78) * innerHeight * 0.3;
      // On a tall screen there is more height than the group needs. It stands low in that, so that the paper runs on to the panel.
      const top = 11 * rem;
      return { left: 0, right: 0, top: upright ? top + Math.max(0, innerHeight - start - top - innerWidth * 0.72) * 0.9 : 0, bottom };
    }
    const large = document.documentElement.hasAttribute('data-large');
    // On a phone on its side, and with large text, the last row would reach the display.
    const top = box('top').bottom + (innerHeight <= 500 ? 1.4 : large && !upright ? 2 : 0) * rem;
    // Cameras in the last row reach up behind whatever is above the table, with their stars and kit on top.
    // Large text makes those larger, but not the cameras under them. Upright they are close together, and stars go up out of the way.
    const room = large ? (upright ? 4.3 : 3.4) : 2.4;
    // What stands to one side of it is in nobody's way.
    const over = (n: string) => {
      const b = box(n);
      return this.el[n].childNodes.length && b.left < innerWidth / 2 && b.right > innerWidth / 2 && b.top < innerHeight / 3 ? b.bottom + room * rem : 0;
    };
    // Upright, kit and the hint about it lie between the case and the traits.
    const kit = this.el.kit.childNodes.length > 0;
    this.besideKit();
    this.overPanel();
    const under = Math.min(box('traits').top, ...(kit ? [box('kit').top] : []), ...(this.el.tip.textContent && box('tip').top > innerHeight / 3 ? [box('tip').top] : []));
    if (this.screen === 'shop') {
      if (upright) return { left: 0, right: 0, top: Math.max(box('lobby').bottom, over('notes'), over('tip')), bottom: innerHeight - under };
      return { left: box('traits').width + rem, right: box('lobby').width + rem, top: Math.max(top, over('tip')), bottom: this.el.table.offsetHeight };
    }
    if (this.screen === 'test') {
      if (upright) return { left: 0, right: 0, top: Math.max(box('lobby').bottom, over('tip')), bottom: innerHeight - under };
      return { left: box('traits').width * 0.7, right: box('lobby').width * 0.7, top: Math.max(top, over('tip')), bottom: innerHeight - box('desk').top };
    }
    if (this.screen === 'battle') {
      if (upright) return { left: 0, right: 0, top, bottom: this.el.playback.offsetHeight + 13 * rem };
      // Wide enough for whichever of the lists beside the table is widest.
      return { left: box('traits').width * 0.94, right: Math.max(box('lobby').width, box('elsewhere').width) + 0.6 * rem, top, bottom: this.el.playback.offsetHeight + rem };
    }
    if (upright) return { left: 0, right: 0, top: 0, bottom: this.el.sheet.offsetHeight };
    return { left: this.el.sheet.getBoundingClientRect().right, right: 0, top: 0, bottom: 0 };
  }

  // ---------------------------------------------------------- shop phase

  /** `kept` is the last battle's damage, shown instead of the lobby when asked for. */
  render(g: Game, p: Player, foe?: string, kept?: { rows: KeptRow[]; open: boolean; why: string } | null) {
    const team = boardUnits(p).length;
    const size = teamSize(p);
    const streak = p.streak > 1 ? `${p.streak} wins` : p.streak < -1 ? `${-p.streak} losses` : 'None';
    const next = g.next.find((x) => x.home === p.id);
    // This round's special opponent is already named as the next battle.
    const ahead = comingUp(g, g.round, 2).find((c) => c.round > g.round || !(c.what in WILD_NAMES));
    const nextName = next ? foeName(g, next.away) : '';
    this.fill('top', `
      <div><span>${g.endless ? 'Wave' : 'Round'}</span>${lcd(pad(g.endless || g.round))}</div>
      <div class="${team > size || (team < size && g.phase === 'shop') ? 'blink' : ''}"><span>On the table</span><p>${lcd(String(team))}<em>of</em>${lcd(String(size))}</p></div>
      <div class="wide"><span>${foe ? 'Shooting against' : 'Next battle'}</span><b>${escape(foe ?? nextName)}</b></div>
      <div class="wide"><span>Streak</span><b>${streak}</b></div>
      ${ahead && !g.endless ? `<div class="wide coming"><span>${ahead.round === g.round ? 'After this round' : `In round ${ahead.round}`}</span><b>${COMING[ahead.what]}</b></div>` : ''}
      <button class="menu-button" data-act="menu" data-key="menu">Menu</button>`);
    this.renderTraits(p);
    if (kept?.open) this.renderKept(kept.rows, kept.why, g.last !== null);
    else this.renderLobby(g, p, Boolean(kept));
    this.renderNotes(g, p);
    this.renderKit(p);
    this.renderTable(g, p);
    this.el.tip.textContent = this.tip(g, p);
  }

  /** The display while you look on at someone else's battle, with the traits of the team on the left. */
  renderWatching(g: Game, home: Player, names: [string, string]) {
    this.fill('top', `
      <div><span>${g.endless ? 'Wave' : 'Round'}</span>${lcd(pad(g.endless || g.round))}</div>
      <div class="wide both"><span>Watching</span><b>${names.map(escape).join(' and ')}</b></div>
      <div><span>Still in</span>${lcd(String(g.players.filter((q) => q.place === null).length))}</div>
      <button class="menu-button" data-act="menu" data-key="menu">Menu</button>`);
    this.renderTraits(home);
  }

  private tip(g: Game, p: Player): string {
    if (g.phase !== 'shop') return '';
    if (boardUnits(p).length > teamSize(p)) return tooMany(p);
    if (p.kit.length && g.round < 5) return 'Drag kit from the left onto a camera to equip it.';
    return '';
  }

  /** The display of the test table, with each team's traits on its own side. */
  renderTest(teams: [OwnedUnit[], OwnedUnit[]]) {
    this.report = null;
    this.fill('top', `
      <div class="tally"><span>Left team</span>${lcd(pad(teams[0].length))}</div>
      <div class="wide"><span>Test table</span><b>Nothing here counts</b></div>
      <div class="tally"><span>Right team</span>${lcd(pad(teams[1].length))}</div>
      <button class="menu-button" data-act="menu" data-key="menu">Menu</button>`);
    const [left, right] = teams.map((t) => this.tapes(traitsOf(t)));
    this.fill('traits', left);
    this.fill('lobby', `<div class="theirs">${right}</div>`);
    for (const part of ['kit', 'notes', 'elsewhere']) this.fill(part, '');
    this.el.tip.textContent = '';
  }

  /** The display of a puzzle, with the kit there is to hand out and the traits you have so far. */
  renderPuzzle(p: Player, puzzle: PuzzleDef) {
    this.report = null;
    this.fill('top', `
      <div class="wide"><span>Puzzle</span><b>${puzzle.name}</b></div>
      <div><span>On the table</span><p>${lcd(String(boardUnits(p).length))}<em>of</em>${lcd(String(puzzle.slots))}</p></div>
      <button class="menu-button" data-act="menu" data-key="menu">Menu</button>`);
    this.fill('traits', this.tapes(playerTraits(p)));
    this.fill('lobby', `<div class="theirs">${this.tapes(traitsOf(puzzle.theirs))}</div>`);
    for (const part of ['notes', 'elsewhere']) this.fill(part, '');
    this.renderKit(p);
    this.el.tip.textContent = p.kit.length ? 'Drag kit from the left onto a camera to equip it.' : '';
  }

  renderDesk(html: string) {
    this.fill('desk', html);
    this.overPanel();
  }

  /** How high the panel under the test table is. It depends on the language and the size of the text, and traits and kit lie right above it. */
  private overPanel() {
    translated();
    this.root.style.setProperty('--desk-high', `${this.el.desk.offsetHeight}px`);
  }

  private renderTraits(p: Player) {
    this.fill('traits', this.tapes(playerTraits(p)));
  }

  private tapes(all: ActiveTrait[]) {
    // Active traits always show; near misses fill what room is left above the kit.
    const shown = all.slice(0, Math.max(9, all.filter((t) => t.level).length));
    return shown.map((t) => {
      const def = TRAITS[t.id];
      const next = def.levels.find((l) => l.need > t.count) ?? def.levels.at(-1)!;
      const rare = def.levels[t.level - 1]?.rare;
      return `<button class="tape ${t.level ? 'on' : ''} ${rare ? 'rare' : t.level === def.levels.length ? 'max' : ''} ${this.fresh.has(t.id) ? 'fresh' : ''}" data-trait="${t.id}" data-key="t-${t.id}">
        ${traitIcon(t.id)}<span>${def.name}</span><b>${Math.min(t.count, next.need)}/${next.need}</b></button>`;
    }).join('');
  }

  /** Mark the tape of traits that buying a camera would bring further. */
  hint(ids: readonly TraitId[]) {
    for (const t of this.el.traits.querySelectorAll<HTMLElement>('.tape')) t.classList.toggle('would', ids.includes(t.dataset.trait as TraitId));
  }

  /** Flash the tape of traits that just switched on. */
  switchedOn(ids: TraitId[]) {
    this.fresh = new Set(ids);
    delete this.shown.traits;
  }

  private renderLobby(g: Game, me: Player, hasReport: boolean) {
    this.report = null;
    const rows = [...g.players].sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || b.hp - a.hp || a.id - b.id);
    const next = g.phase === 'shop' ? g.next.find((x) => x.home === me.id)?.away : undefined;
    this.fill('lobby', `<ol>${rows.map((q) => {
      const last = g.lastResults.find((r) => r.playerId === q.id);
      const tag = last && last.hpLost > 0 && !q.place ? `<em>-${last.hpLost}</em>` : '';
      return `<li class="${q.id === next ? 'next' : ''}">${q.id === next ? '<span class="flag">Next</span>' : ''}<button class="${q === me ? 'me' : ''} ${q.place && !g.endless ? 'out' : ''} ${q.id === g.nemesis ? 'nemesis' : ''}" data-player="${q.id}" data-key="p-${q.id}">
        <img src="${portraitUrl(q.avatar)}" alt="" />
        <span class="who"><span>${escape(q.name)}</span>${tag}</span>
        <b>${g.endless && q !== me ? '' : q.place && !g.endless ? ordinal(q.place) : q.hp}</b>${g.endless && q !== me ? '' : `<i style="--hp:${Math.min(100, q.hp)}%"></i>`}</button></li>`;
    }).join('')}</ol>${hasReport ? '<button class="flip" data-act="report" data-key="flip">Report on the last battle</button>' : ''}`);
  }

  /** Whether the bars show damage dealt, damage taken or healing. */
  private measure: Measure = 'dealt';
  /** Draws the last battle's bars again. */
  private again: (() => void) | null = null;
  measureBy(m: Measure) {
    this.measure = m;
    const of = this.report?.of;
    this.report = null;
    if (of) this.renderReport(of, this.reportNames);
    else this.again?.();
    this.el.lobby.querySelector<HTMLElement>(`[data-measure="${m}"]`)?.focus({ preventScroll: true });
  }

  private renderKept(rows: KeptRow[], why: string, again: boolean) {
    this.report = null;
    this.again = () => this.renderKept(rows, why, again);
    const by = this.measure;
    const top = Math.max(1, ...rows.map((r) => r[by]));
    this.fill('lobby', `${measures(by)}${[0, 1].map((team) => `<h3>${team ? 'Their team' : 'Your team'}</h3><ul class="report team${team}">${rows.filter((r) => r.team === team).sort((a, b) => b[by] - a[by]).map((r) =>
      `<li title="Dealt ${r.dealt}, took ${r.taken}, healed ${r.healed}"><img src="${portraitUrl(r.id)}" alt="${unitDef(r.id).name}" /><i style="--d:${(r[by] / top) * 100}%"></i><b>${r[by]}</b></li>`).join('')}</ul>`).join('')}
      ${why ? `<p class="why">${why}</p>` : ''}<button class="flip" data-act="story" data-key="story">How it was decided</button>${again ? '<button class="flip" data-act="replay" data-key="replay">Watch it again</button>' : ''}
      <button class="flip" data-act="report" data-key="flip">Back to the photographers</button>`);
  }

  private renderNotes(g: Game, p: Player) {
    const job = g.assignment && ASSIGNMENT_BY_ID[g.assignment];
    this.fill('notes', `${job ? `<button class="job" data-note="job:${job.id}" data-key="job"><b>${job.name}</b><span>${job.short}</span><small>Until ${this.assignmentEnds(g)}</small></button>` : ''}
      ${p.perks.map((id) => `<button class="perk" data-note="perk:${id}" data-key="perk-${id}" aria-label="${PERK_BY_ID[id].name}: ${PERK_BY_ID[id].text}">${PERK_BY_ID[id].short}</button>`).join('')}`);
  }

  /** Last round of the assignment that is on now, in words. */
  assignmentEnds(g: Game) {
    let r = g.round;
    while (!newPaper(g, r + 1) && r < g.round + 6) r++;
    return g.endless ? `wave ${g.endless + r - g.round}` : `round ${r}`;
  }

  /** Where the room beside the kit begins, for the hint and the traits. As far as the pieces reach: their grid is always as wide as it could ever get. */
  private besideKit() {
    this.root.style.setProperty('--kit', `${Math.max(0, ...[...this.el.kit.children].map((c) => c.getBoundingClientRect().right))}px`);
  }

  private renderKit(p: Player) {
    this.fill('kit', p.kit.map((id, i) =>
      `<button class="${isPro(id) ? 'pro' : ''}" data-kit="${i}" data-key="k-${i}" aria-label="${ITEM_BY_ID[id].name}. ${ITEM_BY_ID[id].text}"><img src="${itemUrl(id)}" alt="" draggable="false" /></button>`).join(''));
    this.besideKit();
  }

  private renderTable(g: Game, p: Player) {
    const need = XP_TO_NEXT[p.level];
    const goal = g.goal ? TEAM_BY_ID[g.goal] : null;
    const reroll = rerollCost(g, p);
    const slides = p.shop.map((id, i) => {
      if (!id) return '<div class="slide gone" aria-hidden="true"></div>';
      const d = unitDef(id);
      const state = canBuy(p, i);
      const ones = p.units.filter((u) => u.id === id && u.star === 1).length;
      const twos = p.units.filter((u) => u.id === id && u.star === 2).length;
      const owned = p.units.some((u) => u.id === id);
      const note = ones >= 2 ? (twos >= 2 ? 'Completes 3 stars' : 'Completes 2 stars') : owned ? 'Owned' : '';
      const wanted = goal?.units.includes(id);
      return `<button class="slide cost-${d.cost} ${state === 'gold' ? 'poor' : ''}" data-buy="${i}" data-key="b-${i}" style="--i:${i}"
          aria-label="${[`Buy ${d.name} for ${d.cost} gold.`, note && `${note}.`, wanted ? 'Part of your goal.' : ''].filter(Boolean).join(' ')}">
        ${slideFace(d)}
        ${note ? `<span class="note">${note}</span>` : ''}${wanted ? '<span class="wanted">Goal</span>' : ''}${ones >= 2 ? PENCIL_RING : ''}</button>`;
    }).join('');
    const pay = income(g, p);
    this.fill('table', `
      <div class="till">
        <button class="purse" data-purse data-key="purse" aria-label="${p.gold} gold. ${pay.total} more next round.">
          <span class="lcd small"><span>Gold</span>${lcd(pad(this.counting ?? p.gold))}</span>
          <span>+${pay.total} next round</span>
        </button>
        <button class="goal" data-act="goals" data-key="goals">${goal ? `<b>${goal.name}</b><span>${goal.units.filter((id) => p.units.some((u) => u.id === id)).length} of ${goal.units.length} found</span>` : '<b>Pick a goal</b><span>Teams to build</span>'}</button>
      </div>
      <div class="controls">
        <button data-act="xp" data-odds data-key="xp" ${p.level >= MAX_LEVEL || p.gold < XP_COST ? 'disabled' : ''}>
          <span>Buy experience</span><b>${XP_COST}</b>${kbd('F')}</button>
        <div class="level"><span>Level ${p.level}</span><i style="--xp:${need ? (p.xp / need) * 100 : 100}%"></i><span>${need ? `${p.xp}/${need}` : 'Max'}</span></div>
        <button data-act="reroll" data-key="reroll" ${p.gold < reroll ? 'disabled' : ''}>
          <span>New slides</span><b>${reroll || 'Free'}</b>${kbd('D')}</button>
        <button class="odds" data-odds data-key="odds" aria-label="Chances of each price for a new slide">${SHOP_ODDS[p.level].map((n, i) => (n ? `<span class="cost-${i + 1}"><i>${i + 1}</i>${n}<small>%</small></span>` : '')).join('')}</button>
        <button class="lock" data-act="lock" data-key="lock" aria-pressed="${p.locked}"><span>${p.locked ? 'Kept for next round' : 'Keep these slides'}</span></button>
      </div>
      <div class="slides">${slides}</div>
      <button class="release" data-act="fight" data-key="fight"><i aria-hidden="true"></i><span>${g.live ? 'Ready' : 'Start battle'}</span>${kbd('Space')}</button>`);
  }

  /** Deal the slides out again, one after another. */
  dealSlides() {
    const s = this.el.table.querySelector('.slides');
    if (!s) return;
    s.classList.remove('dealt');
    void (s as HTMLElement).offsetWidth;
    s.classList.add('dealt');
  }

  oddsCard(p: Player, near: DOMRect) {
    // Clear of the buttons it is about.
    const all = this.el.table.querySelector('.controls')!.getBoundingClientRect();
    this.showCard(oddsCard(p.level, SHOP_ODDS[p.level], SHOP_ODDS[p.level + 1]), new DOMRect(near.x, Math.min(near.y, all.y), near.width, near.height), 'above');
  }

  purseCard(g: Game, p: Player, near: DOMRect) {
    const i = income(g, p);
    const { every, cap } = saving(g, p);
    const rows: [string, number][] = [['Pay', i.base], [`Interest, 1 for every ${every} gold you keep, up to ${cap}`, i.interest], ['Streak of wins or losses', i.streak], ['Perks and assignment', i.extra]];
    this.showCard(`<header class="plain"><div><h3>${i.total} gold next round</h3></div></header><section><table class="pay">${rows.filter(([, n], k) => n || k < 3).map(([t, n]) =>
      `<tr><td>${t}</td><td>${n}</td></tr>`).join('')}</table><p>Winning a battle pays 1 more.</p></section>`, near, 'above');
  }

  // ---------------------------------------------------------- coins

  /** Last round's earnings drop into the purse, sorted by where they came from. */
  payday(parts: [string, number][], before: number, onCoin: (n: number) => void) {
    this.stopCounting();
    const el = this.el.payday;
    // The light table may still be sliding in, so work from where it is going to be.
    const below = this.el.table.getBoundingClientRect().bottom - innerHeight;
    const now = this.el.table.querySelector('.purse')!.getBoundingClientRect();
    const purse = { left: now.left, width: now.width, height: now.height, top: now.top - below };
    const rows = parts.filter(([, n]) => n > 0);
    if (!rows.length) return;
    el.innerHTML = rows.map(([t, n], i) => `<p style="--i:${i}"><span>${t}</span>${'<i></i>'.repeat(n)}</p>`).join('');
    el.style.left = `${purse.left}px`;
    el.style.bottom = `${innerHeight - purse.top + 8}px`;
    const less = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.counting = before;
    this.setPurse(before);
    let n = 0;
    const coins = [...el.querySelectorAll<HTMLElement>('i')];
    const gap = Math.min(75, 1100 / coins.length);
    coins.forEach((c, i) => {
      const from = c.getBoundingClientRect();
      const fall = c.animate(
        [{ transform: 'none' }, { transform: 'translateY(-0.7rem)', offset: 0.3 }, { transform: `translate(${purse.left + purse.width / 2 - from.left}px, ${purse.top + purse.height * 0.4 - from.top}px)` }],
        { duration: less ? 1 : 380, delay: 260 + i * gap, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' },
      );
      fall.onfinish = () => {
        c.style.visibility = 'hidden';
        if (this.counting === null) return;
        this.setPurse(++this.counting);
        onCoin(n++);
        if (n === coins.length) this.stopCounting(500);
      };
    });
  }

  private setPurse(n: number) {
    const d = this.el.table.querySelector<HTMLElement>('.purse .lcd-digits');
    if (d) d.outerHTML = lcd(pad(n));
  }

  /** Show the real amount again. */
  stopCounting(delay = 0) {
    if (this.counting !== null) delete this.shown.table;
    this.counting = null;
    const el = this.el.payday;
    if (!el.innerHTML) return;
    if (delay) setTimeout(() => this.counting === null && (el.innerHTML = ''), delay);
    else el.innerHTML = '';
  }

  // ---------------------------------------------------------- battle

  renderPlayback(speed: number, next = false) {
    this.fill('playback', `
      <div role="group" aria-label="Speed">${[1, 2, 4].map((s) => `<button data-speed="${s}" data-key="s-${s}" aria-pressed="${s === speed}">${s}x</button>`).join('')}</div>
      <button data-act="skip" data-key="skip">${next ? 'Skip to next round' : 'Skip to result'}</button>`);
  }

  /** The display while an old battle is shown again. */
  renderReplay(f: Fight, test: boolean, puzzle = '') {
    this.fill('top', `
      ${test || puzzle ? '' : `<div><span>Round</span>${lcd(pad(f.round))}</div>`}
      <div class="wide"><span>${test ? 'Test table' : puzzle ? 'Puzzle' : 'Playing back'}</span><b>${test ? 'Left against right' : puzzle || `${escape(f.you ?? 'You')} and ${escape(f.foe)}`}</b></div>
      <button class="menu-button" data-act="menu" data-key="menu">Menu</button>`);
    this.fill('traits', '');
  }

  /** The same buttons a camera has for looking at a clip. */
  renderTape(speed: number, paused: boolean, done: boolean) {
    this.fill('playback', `
      <button data-act="pause" data-key="pause">${done ? 'Play again' : paused ? 'Play' : 'Pause'} ${kbd('Space')}</button>
      <div role="group" aria-label="Speed">${([[0.25, '¼x'], [0.5, '½x'], [1, '1x'], [2, '2x']] as const).map(([s, t]) => `<button data-tempo="${s}" data-key="t-${s}" aria-pressed="${s === speed}">${t}</button>`).join('')}</div>
      <button data-act="rewind" data-key="rewind">From the start</button>
      <button data-act="end-replay" data-key="end-replay">Done</button>`);
  }

  /** The battles you could be watching, with how many cameras each side has left. */
  renderElsewhere(list: Elsewhere[]) {
    this.fill('elsewhere', list.length < 2 ? '' : `<h3>Battles</h3><ul>${list.map((b) =>
      `<li><button data-watch="${b.index}" data-key="w-${b.index}" aria-pressed="${b.watching}" class="${b.over ? 'over' : ''}">
        <span>${escape(b.names[0])}</span><b>${b.alive[0]}</b><b>${b.alive[1]}</b><span>${escape(b.names[1])}</span></button></li>`).join('')}</ul>`);
  }

  /** Damage done so far, in place of the lobby list. */
  private reportNames: [string, string] | undefined;
  renderReport(c: Combat, names: [string, string] = ['Your team', 'Their team']) {
    this.reportNames = names;
    const teams = reportRows(c, this.measure);
    if (this.report?.of !== c) {
      this.fill('lobby', measures(this.measure) + teams.map((rows, team) => `<h3>${escape(names[team])}</h3><ul class="report team${team}">${rows.map(({ f }) =>
        `<li data-uid="${f.uid}"><img src="${portraitUrl(f.def.id)}" alt="${f.def.name}" /><i></i><b></b></li>`).join('')}</ul>`).join(''));
      // The rows change from here on, so the text above no longer describes them.
      delete this.shown.lobby;
      const rows = new Map([...this.el.lobby.querySelectorAll<HTMLElement>('li')].map((li) =>
        [+li.dataset.uid!, { li, bar: li.querySelector('i')!, total: li.querySelector('b')!, was: '' }]));
      this.report = { of: c, rows, lists: [...this.el.lobby.querySelectorAll<HTMLElement>('ul')], order: [] };
    }
    const { rows, lists, order } = this.report;
    teams.forEach((list, team) => {
      for (const { f, share, total } of list) {
        const r = rows.get(f.uid)!;
        r.li.className = f.alive ? '' : 'out';
        r.bar.style.setProperty('--d', share);
        if (r.was !== total) r.total.textContent = r.was = total;
      }
      const now = list.map(({ f }) => f.uid).join();
      if (order[team] !== now) lists[team].append(...list.map(({ f }) => rows.get(f.uid)!.li));
      order[team] = now;
    });
  }

  /** The strip under the picture in photo mode, or nothing. */
  photo(html: string | null) {
    this.fill('photo', html ?? '');
  }

  // ---------------------------------------------------------- moments

  /** `why` is what there is to learn from it. */
  banner(title: string, text: string, tone: 'won' | 'lost' | 'draw', photo?: HTMLCanvasElement, why = '') {
    const b = this.el.banner;
    b.innerHTML = `${photo ? '<figure class="print developing"></figure>' : ''}<div><h2>${title}</h2><p>${text}</p>${why ? `<p class="why">${why}</p>` : ''}</div>`;
    if (photo) b.querySelector('figure')!.append(photo);
    b.className = `banner show ${tone} ${photo ? 'with-print' : ''}`;
  }

  clearBanner() {
    this.el.banner.className = 'banner';
  }

  private replay(el: HTMLElement, cls: string) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /** The whole picture turns white for an instant. */
  flash() {
    this.replay(this.el.flash, 'play');
  }

  signature(id: string, ability: string, theirs: boolean) {
    const d = unitDef(id);
    this.el.signature.innerHTML = `<img src="${portraitUrl(id)}" alt="" /><div><b>${ability}</b><span>${d.name}</span></div>`;
    this.el.signature.className = `signature cost-${d.cost} ${theirs ? 'theirs' : ''}`;
    this.replay(this.el.signature, 'play');
  }

  strip(title: string, text: string) {
    this.el.strip.innerHTML = `<b>${title}</b><span>${text}</span>`;
    this.replay(this.el.strip, 'play');
  }

  hideStrip() {
    this.el.strip.classList.remove('play');
  }

  clutch(on: boolean) {
    this.el.vignette.classList.toggle('on', on);
  }

  /** Something a rival has to say. */
  quip(avatar: string, name: string, text: string) {
    this.el.quip.innerHTML = `<img src="${portraitUrl(avatar)}" alt="" /><p><b>${escape(name)}</b>${text}</p>`;
    this.replay(this.el.quip, 'play');
  }

  hideQuip() {
    this.el.quip.classList.remove('play');
  }

  /** Close the shutter, change the scene behind it, and open it again. */
  async wipe(change: () => void, behind = '') {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    const el = this.el.iris;
    if (!el.innerHTML) el.innerHTML = irisBlades();
    el.className = 'iris closing';
    await new Promise((r) => setTimeout(r, 260));
    change();
    el.className = 'iris closed';
    // Let the new scene settle before showing it, along with anything else that is worth drawing once where nobody sees it.
    if (behind) el.insertAdjacentHTML('beforebegin', `<div class="rehearsal" aria-hidden="true" inert>${behind}</div>`);
    await even();
    el.parentElement!.querySelector(':scope > .rehearsal')?.remove();
    el.className = 'iris opening';
    setTimeout(() => el.className === 'iris opening' && (el.className = 'iris'), 320);
  }

  /** Something earned: an achievement, a secret pair, a new look. Each stays for a while and then leaves. */
  award(title: string, text: string, kind = '') {
    const li = document.createElement('li');
    li.className = kind;
    li.innerHTML = `<b>${title}</b><span>${text}</span>`;
    this.el.awards.append(li);
    setTimeout(() => li.classList.add('leaving'), 5200);
    setTimeout(() => li.remove(), 5600);
  }

  // ---------------------------------------------------------- cards, sheets, toasts

  private live = '';
  /** A camera's numbers during a battle, out of the way at the side. */
  showLive(html: string) {
    const c = this.card;
    c.className = 'card live';
    // Compared with what was written, as the page may hold it in another language.
    if (this.live !== html) c.innerHTML = html;
    this.live = html;
    c.hidden = false;
    c.style.left = c.style.top = '';
  }

  showCard(html: string, near: DOMRect | { x: number; y: number }, prefer: 'above' | 'side' = 'side') {
    const c = this.card;
    c.className = 'card';
    this.live = '';
    c.innerHTML = html;
    c.hidden = false;
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    const r = near instanceof DOMRect ? near : new DOMRect(near.x, near.y, 0, 0);
    const gap = 14;
    let x: number;
    let y: number;
    if (prefer === 'above') {
      x = r.x + r.width / 2 - w / 2;
      y = r.y - h - gap;
    } else {
      x = r.right + gap + w < innerWidth ? r.right + gap : r.x - w - gap;
      y = r.y + r.height / 2 - h / 2;
    }
    c.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`;
    c.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`;
  }

  hideCard() {
    this.card.hidden = true;
  }

  get cardOpen() {
    return !this.card.hidden;
  }

  traitCard(p: Player, id: TraitId, near: DOMRect, team: readonly OwnedUnit[] = boardUnits(p)) {
    const t = traitsOf(team, p.perks).find((x) => x.id === id);
    // Those that are made that way, and any that have it from their kit or a perk.
    const lent = team.filter((u) => traitIds(u.id, p.perks, u.items).includes(id)).map((u) => u.id);
    const members = UNITS.filter((u) => u.brand === id || (u.classes as TraitId[]).includes(id) || lent.includes(u.id));
    this.showCard(traitCard(id, t?.level ?? 0, t?.count ?? 0, new Set(team.map((u) => u.id)), members), near);
  }

  /** Everything worth knowing about a rival: habits, record against you, and their team where it last stood. */
  scoutCard(g: Game, q: Player, near: DOMRect, record?: [number, number]) {
    const team = boardUnits(q);
    const r = q.rival ? RIVAL_BY_ID[q.rival] : null;
    const facts = [
      q.wary ? WARY[q.wary] : '',
      r?.habit ?? (q.tape ? "A friend's team, played back from a finished run." : ''),
      q.id === g.nemesis ? 'Your nemesis. Beat them for 3 more gold.' : '',
      record ? `Your record against them: ${record[0]} won, ${record[1]} lost.` : '',
      q.perks.length ? `Perks: ${q.perks.map((p) => PERK_BY_ID[p].name).join(', ')}.` : '',
    ].filter(Boolean);
    this.showCard(`
      <header class="plain"><img src="${portraitUrl(q.avatar)}" alt="" width="56" height="56" /><div><h3>${escape(q.name)}</h3>
        <p>${q.place && !g.endless ? `Finished ${ordinal(q.place)}` : g.endless ? `Level ${q.level}` : `Level ${q.level}, ${q.hp} health`}</p></div></header>
      <section>${facts.map((f) => `<p>${f}</p>`).join('')}
      ${team.length ? `${miniBoard(q)}
      <ul class="trait-line">${playerTraits(q).filter((t) => t.level).map((t) => `<li>${traitIcon(t.id)}<span>${TRAITS[t.id].name}</span> ${t.count}</li>`).join('')}</ul>`
      : '<p>Nothing on the table yet. Check again after the first battle.</p>'}</section>`, near);
  }

  toast(text: string, tone: 'bad' | 'plain' = 'bad', action?: { label: string; act: string; seconds?: number }) {
    const t = this.el.toast;
    t.textContent = text;
    if (action) t.insertAdjacentHTML('beforeend', ` <button data-act="${action.act}">${action.label}</button>`);
    t.className = `toast show ${tone} ${action ? 'can-act' : ''}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), action ? (action.seconds ?? (tone === 'bad' ? 12 : 5)) * 1000 : 2200);
  }

  /** For screen readers: what a sighted player sees happen. Several things in a row are all read, in order. */
  say(text: string) {
    const line = document.createElement('span');
    line.textContent = `${text} `;
    this.el.aloud.append(line);
    while (this.el.aloud.childElementCount > 5) this.el.aloud.firstElementChild!.remove();
  }

  hideToast() {
    this.el.toast.classList.remove('show');
  }

  sellZone(text: string | null, hot = false) {
    this.el.sell.textContent = text ?? '';
    this.el.sell.className = `sell-zone ${text ? 'show' : ''} ${hot ? 'hot' : ''}`;
  }

  overTable(y: number) {
    const part = this.screen === 'shop' ? 'table' : this.screen === 'test' ? 'desk' : null;
    return part !== null && y >= this.el[part].getBoundingClientRect().top;
  }

  /** Who is ready, at a shared table. */
  seats(html: string) {
    this.fill('friends', html);
  }

  /** Another page or choice has been opened. */
  onSheet: (kind: string) => void = () => {};

  sheet(kind: string, html: string, focus = false) {
    this.hideCard();
    const el = this.el.sheet;
    const again = this.sheetKind === kind;
    const at = again ? el.scrollTop : 0;
    el.className = `sheet show ${kind}`;
    el.innerHTML = html;
    el.scrollTop = at;
    if (!again) this.onSheet(kind);
    if (focus) el.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  }

  closeSheet() {
    this.el.sheet.className = 'sheet';
    this.el.sheet.innerHTML = '';
  }

  get sheetKind(): string | null {
    const c = this.el.sheet.classList;
    return c.contains('show') ? c.item(2) : null;
  }

  /** Slide a choice out of the way to look at the table, or bring it back. */
  peek(on = !this.el.sheet.classList.contains('peek')) {
    this.el.sheet.classList.toggle('peek', on);
    const b = this.el.sheet.querySelector('[data-act="peek"]');
    if (b) b.textContent = on ? 'Back to the choice' : 'Look at the table';
  }

  get peeking() {
    return this.el.sheet.classList.contains('peek');
  }

  /** Something in the way of playing at all, with at most one thing to do about it. */
  notice(text: string | null, action?: { label: string; run: () => void }) {
    const el = this.el.notice;
    el.classList.toggle('show', text !== null);
    el.innerHTML = text === null ? '' : `<p>${text}</p>${action ? `<button class="primary">${action.label}</button>` : ''}`;
    const b = el.querySelector('button');
    // It has to work even before the game itself does.
    b?.addEventListener('click', () => action!.run());
    b?.focus({ preventScroll: true });
  }

  get stopped() {
    return this.el.notice.classList.contains('show');
  }

  /** How much has been unpacked, from 0 to 1. */
  loading(share: number) {
    if (this.sheetKind !== 'loading') this.sheet('loading', '<p>Unpacking the cameras</p><progress max="1" value="0"></progress>');
    this.el.sheet.querySelector('progress')!.value = share;
  }

  /** Lay the title out behind the loading screen, so that the browser has worked out how to draw it by the time it is needed. */
  rehearseTitle(html: string) {
    if (this.sheetKind === 'loading') this.el.sheet.insertAdjacentHTML('beforeend', `<div class="rehearsal title" aria-hidden="true" inert>${html}</div>`);
  }

  failure(message: string) {
    this.sheet('loading', `<p>The game couldn't load. ${message}</p>`);
  }

  guideCard(id: string, near: DOMRect) {
    this.showCard(unitCard({ id, star: 1, items: [] }), near);
  }

  itemCard(id: string, near: DOMRect, have?: ReadonlySet<string>) {
    this.showCard(itemCard(id, have), near);
  }
}

/** What to do about more cameras on the table than you may field. With a full case, only selling helps. */
export function tooMany(p: Player): string {
  const n = boardUnits(p).length - teamSize(p);
  const what = n === 1 ? 'One camera too many on the table.' : `${n} cameras too many on the table.`;
  if (freeBench(p) !== null) return `${what} ${n === 1 ? 'Move it to your case, or sell.' : 'Move them to your case, or sell.'}`;
  const pair = benchUnits(p).length ? ' or swap one in and sell the other' : '';
  return `${what} Your case is full, so sell one${pair} to go on.`;
}

/** How a rival who has studied you is going to set out. */
const WARY: Record<NonNullable<Player['wary']>, string> = {
  leap: 'Has seen your Rangefinders, and is keeping a sturdy camera at the back this time.',
  splash: 'Has noticed how many of your abilities hit an area, and is spreading out.',
  reach: 'Has worked out that you shoot from far away, and is setting up closer.',
};

/** A rival's half of the table from above, turned the way you will face it. */
function miniBoard(q: Player): string {
  const at = new Map(boardUnits(q).map((u) => [u.cell!, u]));
  const cells = Array.from({ length: CELLS }, (_, c) => c).filter((c) => colOf(c) < HALF);
  const xs = cells.map((c) => cellPos(c));
  const [x0, z0] = [Math.min(...xs.map((p) => p.x)), Math.min(...xs.map((p) => p.z))];
  const [x1, z1] = [Math.max(...xs.map((p) => p.x)), Math.max(...xs.map((p) => p.z))];
  return `<div class="mini-board">${cells.map((c) => {
    const { x, z } = cellPos(c);
    const u = at.get(c);
    // They stand on the far side, so both directions are mirrored.
    const style = `left:${((x1 - x) / (x1 - x0 || 1)) * 100}%;top:${((z1 - z) / (z1 - z0 || 1)) * 100}%`;
    return u
      ? `<span class="cost-${unitDef(u.id).cost}" style="${style}"><img src="${portraitUrl(u.id)}" alt="${unitDef(u.id).name}" title="${unitDef(u.id).name}" />${stars(u.star)}
        ${u.items.length ? `<span class="has">${u.items.map((i) => `<img src="${itemUrl(i)}" alt="${ITEM_BY_ID[i].name}" title="${ITEM_BY_ID[i].name}" />`).join('')}</span>` : ''}</span>`
      : `<span class="empty" style="${style}"></span>`;
  }).join('')}</div>`;
}

/** The brand can drop out of the name on a narrow slide, because the picture shows it too. */
export function slideName(d: UnitDef): string {
  const brand = d.brand ? TRAITS[d.brand].name : '';
  return brand && d.name.startsWith(`${brand} `) ? `<span class="brand">${brand} </span>${d.name.slice(brand.length + 1)}` : d.name;
}

/** What a slide shows: the camera and what kind it is, and below it who made it, its name and its price. A narrow one has no line for the maker, and shows the sign with the others instead. */
export function slideFace(d: UnitDef, beside = ''): string {
  const tag = (t: TraitId, kind = '') => `<span${kind}>${traitIcon(t)}<span>${TRAITS[t].name}</span></span>`;
  return `<span class="window"><img src="${portraitUrl(d.id)}" alt="" draggable="false" />${beside}
          <span class="slide-traits">${d.brand ? tag(d.brand, ' class="maker"') : ''}${d.classes.map((t) => tag(t)).join('')}</span></span>
        <span class="label">${d.brand ? traitIcon(d.brand) : ''}<span>${slideName(d)}</span><b>${d.cost}</b></span>`;
}

/** Wait until the page has been drawn without a hitch for a tenth of a second, but no longer than two seconds in all. */
const even = () => new Promise<void>((done) => {
  // Nothing is drawn in a tab that is out of sight.
  setTimeout(done, 2000);
  let last = performance.now();
  let since = last;
  /** The shortest time between two pictures, as a slow computer is slow all the time. */
  let usual = 0;
  const look = () => {
    const now = performance.now();
    const gap = now - last;
    if (gap > Math.max(45, usual * 2.2)) since = now;
    usual = usual ? Math.min(usual, gap) : gap;
    last = now;
    if (now - since > 110) done();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});

/** Seven overlapping blades, each turned a seventh further. */
const irisBlades = () => `<svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice">${Array.from({ length: 7 }, (_, i) =>
  `<g transform="rotate(${(i * 360) / 7})"><path d="M-160 0 L160 0 L160 -230 L-160 -230 Z" /></g>`).join('')}</svg>`;
