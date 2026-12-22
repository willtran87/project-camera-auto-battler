import { sound } from '../audio';
import { ASSIGNMENTS, PERKS } from '../data/choices';
import { ALL_ITEMS } from '../data/items';
import { TRAITS } from '../data/traits';
import { UNITS, WILD } from '../data/units';
import { fingerprint, markStart, moveOf, takeMoves } from '../game/live';
import { beginBattles, resolveRound } from '../game/round';
import { newGame } from '../game/state';
import type { Game } from '../game/state';
import { doorPage, lobbyPage, lookingPage, noServerPage, seatsBar } from '../ui/live';
import type { Seat } from '../ui/live';
import type { App } from './app';
import { Problem, ask, findServer, tidyAddress, typedServer, useServer } from './server';
import { saveSettings } from './settings';
import { cleanName } from './share';

/** What the server says about a table. */
interface TableState {
  code: string; me: number; host: number; names: string[]; here: boolean[];
  game: { id: string; me: number; seed: number; quick: boolean; names: string[]; here: boolean[]; out: boolean[]; rounds: number; finished: boolean } | null;
}
interface Place { base: string; code: string; token: string }

/** Kept for as long as the tab is open, so that a reload brings you back to your seat. */
const SEAT = 'autofocus.table';
const TITLE = 'Play with friends';

const flags = (l: unknown) => (Array.isArray(l) ? l.map((x) => x === true) : []);
const names = (l: unknown) => (Array.isArray(l) ? l.slice(0, 8).map((n) => cleanName(String(n)) || 'A friend') : []);

function readState(raw: any): TableState | null {
  const g = raw?.game;
  if (typeof raw?.code !== 'string' || !/^[A-Z]{5}$/.test(raw.code) || !Number.isInteger(raw.me) || !Number.isInteger(raw.host)) return null;
  const game = g && typeof g.id === 'string' && Number.isInteger(g.me) && Number.isInteger(g.seed) && Number.isInteger(g.rounds)
    ? { id: g.id, me: g.me, seed: g.seed, quick: g.quick === true, names: names(g.names), here: flags(g.here), out: flags(g.out), rounds: g.rounds, finished: g.finished === true } : null;
  return { code: raw.code, me: raw.me, host: raw.host, names: names(raw.names), here: flags(raw.here), game };
}

/** The rules in a few letters. Two games with the same ones work out the same battles. */
export function rulesMark(): string {
  let h = 2166136261;
  for (const c of JSON.stringify([5, UNITS, WILD, ALL_ITEMS, TRAITS, PERKS, ASSIGNMENTS])) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** Runs with friends, each on their own screen. See game/live.ts for why nobody has to be in charge. */
export class Live {
  private place: Place | null = null;
  private line: EventSource | null = null;
  private state: TableState | null = null;
  private quick = false;
  /** The game being played, everyone's teams in it by round, and how long there is for this one. */
  private id = '';
  private rounds: unknown[][] = [];
  private clock: { round: number; until: number | null; done: boolean[] } = { round: 0, until: null, done: [] };
  private heard: (() => void)[] = [];
  /** My team is in, and I'm waiting for the rest. */
  private handed = false;
  private ticking = 0;
  /** A server that came with an invitation. */
  private invited: string | null = null;

  constructor(private readonly app: App) {}

  private get g(): Game | null {
    return this.app.game?.live ? this.app.game : null;
  }

  // ------------------------------------------------------------ getting to a table

  private show(kind: string, html: string) {
    this.app.hud.sheet(`page ${kind}`, html, true);
  }

  async open(code = '', problem = '') {
    if (this.app.game) this.backToTable();
    if (this.state) return this.lobby();
    this.show('with-friends', lookingPage(TITLE));
    const base = await findServer(this.invited);
    if (this.app.game || this.state || this.app.hud.sheetKind !== 'page') return;
    if (!base) return this.show('with-friends', noServerPage(TITLE, this.invited ?? typedServer() ?? '', problem));
    this.base = base;
    this.show('with-friends', doorPage(this.app.settings.name, code, base === new URL('.', location.href).href ? null : base, problem));
  }
  private base = '';

  /** The address of a server, typed in. */
  async connect(text: string, wants = 'friends') {
    const address = tidyAddress(text);
    const found = address && await findServer(address);
    if (!address || found !== address) return this.show('with-friends', noServerPage(wants === 'board' ? 'The daily board' : TITLE, text, address ? 'Nothing answers at that address. Is the server running?' : "That isn't an address.", wants));
    this.invited = null;
    useServer(address);
    return wants === 'board' ? this.app.board.open() : this.open();
  }

  otherServer() {
    this.show('with-friends', noServerPage(TITLE, this.base));
  }

  /** From the form: start a table, or join one. */
  async sit(who: string, code: string, fresh: boolean) {
    this.app.settings.name = cleanName(who);
    saveSettings(this.app.settings);
    const at = code.trim().toUpperCase();
    if (!fresh && !/^[A-Z]{5}$/.test(at)) return this.open(code, 'A code has five letters.');
    try {
      const r = await ask(this.base, fresh ? 'rooms' : `rooms/${at}/join`, { name: this.app.settings.name, mark: rulesMark() });
      if (this.state || this.app.game) return;
      sound.place();
      this.take({ base: this.base, code: String(r.code), token: String(r.token) });
    } catch (e) {
      void this.open(code, e instanceof Problem ? e.message : 'That did not work.');
    }
  }

  private take(p: Place) {
    this.place = p;
    this.id = '';
    this.rounds = [];
    try { sessionStorage.setItem(SEAT, JSON.stringify(p)); } catch { /* Then a reload loses the seat. */ }
    const line = new EventSource(`${p.base}api/rooms/${encodeURIComponent(p.code)}/events?token=${encodeURIComponent(p.token)}`);
    this.line = line;
    const on = (what: string, then: (data: any) => void) => line.addEventListener(what, (e) => {
      if (this.line !== line) return;
      try {
        then(JSON.parse((e as MessageEvent).data));
      } catch (problem) {
        console.error(problem);
      }
    });
    on('state', (d) => this.told(d));
    on('round', (d) => {
      if (d.game !== this.id || !Number.isInteger(d.round) || !Array.isArray(d.moves)) return;
      this.rounds[d.round - 1] = d.moves;
      this.wake();
    });
    on('clock', (d) => {
      this.clock = { round: d.round, until: typeof d.left === 'number' ? performance.now() + d.left : null, done: flags(d.done) };
      this.bar();
    });
    on('differ', (d) => this.differs(d));
    // It tries again by itself, unless the table is gone.
    // A page on its way out closes the line as well, and must not give up the seat for that: it won't be there when the wait is over.
    line.onerror = () => setTimeout(() => { if (this.line === line && line.readyState === EventSource.CLOSED) this.lost(); }, 500);
  }

  /** Whether somebody is on their way back to a table, or came with an invitation. */
  get expected() {
    try {
      if (sessionStorage.getItem(SEAT)) return true;
    } catch { /* Nothing was kept. */ }
    return new URLSearchParams(location.search).has('table');
  }

  /** After a reload: back to the seat you had. */
  resume() {
    const q = new URLSearchParams(location.search);
    const code = q.get('table');
    if (code) {
      this.invited = tidyAddress(q.get('server') ?? '');
      history.replaceState(null, '', location.pathname);
    }
    try {
      const p = JSON.parse(sessionStorage.getItem(SEAT) ?? 'null');
      if (typeof p?.base === 'string' && typeof p.code === 'string' && typeof p.token === 'string') return this.take(p);
    } catch { /* Then there is none. */ }
    if (code) void this.open(code.slice(0, 5));
  }

  private told(raw: unknown) {
    const s = readState(raw);
    if (!s) return;
    const was = this.state;
    this.state = s;
    const { game } = s;
    if (this.g && game && was?.game?.id === game.id) {
      game.names.forEach((n, i) => {
        if (was.game!.here[i] && !game.here[i] && !game.out[i]) this.app.hud.toast(`${n} has gone. If they stay away, a rival takes the seat.`, 'plain');
      });
    }
    if (game && game.id !== this.id && game.me >= 0 && !game.finished) {
      this.id = game.id;
      this.rounds = [];
      return void this.begin(game);
    }
    if (this.g) return this.bar();
    if (!this.app.game && (!was || this.app.hud.sheetKind === 'page')) this.lobby();
  }

  private lobby() {
    const s = this.state!;
    this.show('with-friends', lobbyPage({ ...s, quick: this.quick, playing: Boolean(s.game && !s.game.finished) }));
  }

  length(quick: boolean) {
    this.quick = quick;
    this.lobby();
    this.app.hud.root.querySelector<HTMLElement>(`[data-act="live-${quick ? 'quick' : 'full'}"]`)?.focus({ preventScroll: true });
  }

  invite() {
    const link = new URL(location.pathname, location.href);
    link.searchParams.set('table', this.state!.code);
    if (this.place!.base !== new URL('.', location.href).href) link.searchParams.set('server', this.place!.base);
    void this.app.copy(link.href, 'Copied. Send the link to your friends.');
  }

  start() {
    void this.post('start', { quick: this.quick });
  }

  private async post(what: string, body: object = {}): Promise<boolean> {
    const p = this.place;
    if (!p) return false;
    try {
      await ask(p.base, `rooms/${p.code}/${what}`, { token: p.token, ...body });
      return true;
    } catch (e) {
      if (this.place === p && what === 'start') this.app.hud.toast(e instanceof Problem ? e.message : 'That did not work.');
      return false;
    }
  }

  /** Get up from the table. */
  leave() {
    if (this.place) void this.post('leave');
    this.drop();
  }

  private drop() {
    this.line?.close();
    this.line = null;
    this.place = null;
    this.state = null;
    this.id = '';
    this.rounds = [];
    this.handed = false;
    this.still();
    this.wake();
    try { sessionStorage.removeItem(SEAT); } catch { /* Nothing was kept. */ }
  }

  /** The table is no longer there. */
  private lost() {
    const g = this.g;
    this.drop();
    if (!g) {
      if (!this.app.game) void this.open('', 'That table is gone.');
      return;
    }
    if (g.phase === 'over' || g.spectating) return this.app.hud.toast('The connection to the table is gone.');
    this.app.hud.notice('The connection to the table is gone. You can finish the run against rivals instead of your friends.', { label: 'Play on', run: () => this.alone(g) });
  }

  /** Go on without the others: rivals take over from them. */
  private alone(g: Game) {
    this.app.hud.notice(null);
    for (const p of g.players) p.guest = false;
    delete g.live;
    this.app.busy = false;
    if (g.phase === 'shop') this.app.shop.toShop(false);
  }

  // ------------------------------------------------------------ playing

  private async begin(game: NonNullable<TableState['game']>) {
    const g = newGame(game.seed, 'program', 'You', false, { quick: game.quick, live: { names: game.names, me: game.me } });
    markStart(g);
    // Sitting down again in the middle of a game: play through what has been.
    for (let r = 1; r <= game.rounds; r++) {
      while (!this.rounds[r - 1]) await this.word();
      if (this.id !== game.id) return;
    }
    this.catchUp(g);
    this.handed = false;
    await this.app.startRun(g);
  }

  /** Play every round that is over already. True if there were any. */
  private catchUp(g: Game): boolean {
    let any = false;
    while (g.phase === 'shop' && this.rounds[g.round - 1]) {
      any = true;
      g.market = null;
      takeMoves(g, this.rounds[g.round - 1]);
      resolveRound(g, beginBattles(g));
    }
    return any;
  }

  /** In the shop, ready to choose. */
  arrive() {
    const g = this.g;
    if (!g || !this.place) return;
    this.handed = false;
    if (this.catchUp(g)) {
      if (this.seatTaken(g)) return;
      if ((g.phase as string) === 'over') return this.app.finishRun();
      this.app.hud.toast('The others played on while you were away.', 'plain');
      return this.app.shop.toShop(false);
    }
    void this.post('arrive', { round: g.round, mark: fingerprint(g), out: g.spectating });
    this.still();
    this.ticking = window.setInterval(() => this.tick(), 250);
    this.bar();
  }

  /** Everybody's teams for this round. Hands in mine first, if I have one. False if it is off. */
  async teams(): Promise<boolean> {
    const g = this.g;
    if (!g || !this.place) return false;
    const { round, spectating } = g;
    if (!spectating) {
      g.market = null;
      this.handed = true;
      void this.handIn(g, { round, move: moveOf(this.app.me) });
      this.app.hud.say('Your team is in. Waiting for the others.');
    } else void this.post('arrive', { round, out: true });
    this.bar();
    while (!this.rounds[round - 1]) {
      await this.word();
      if (this.g !== g || !this.place || (!spectating && !this.handed)) return false;
    }
    this.handed = false;
    this.still();
    this.app.hud.seats('');
    takeMoves(g, this.rounds[round - 1]);
    // Every camera has a new number, so the ones on the table are put down afresh.
    for (const v of this.app.views.values()) v.dispose();
    this.app.views.clear();
    return !this.seatTaken(g);
  }

  /** Send my team until it has arrived, or it no longer matters. */
  private async handIn(g: Game, move: object) {
    while (this.g === g && this.handed && !this.rounds[g.round - 1] && !await this.post('move', move)) await new Promise((r) => setTimeout(r, 1500));
  }

  /** Take my team back, to change something. */
  back() {
    const g = this.g;
    if (!g || !this.handed || this.rounds[g.round - 1]) return;
    this.handed = false;
    void this.post('move', { round: g.round, move: null });
    this.wake();
    this.bar();
  }

  /** Whether I stayed away for so long that a rival took over. */
  private seatTaken(g: Game): boolean {
    if (!g.live?.lost) return false;
    this.leave();
    this.app.hud.notice('You were away for two rounds, so a rival took your seat.', { label: 'Back to the title', run: () => { this.app.hud.notice(null); this.app.busy = false; this.app.toTitle(); } });
    return true;
  }

  /** I'm out, or I won. */
  over() {
    this.still();
    this.handed = false;
    void this.post('arrive', { round: 0, out: true });
    this.bar();
  }

  /** From the results to the table, for another one. */
  backToTable() {
    const stay = this.place;
    this.place = null;
    this.app.toTitle();
    this.place = stay;
  }

  /** The title screen came up: whoever goes there leaves the table. */
  atTitle() {
    if (this.place) this.leave();
    this.bar();
  }

  /** Somebody's game went another way. Work mine out again from everybody's teams, which settles whether it was me. */
  private differs(d: { round: number; marks: unknown[] }) {
    const g = this.g;
    const game = this.state?.game;
    if (!g || !game || g.round !== d.round || g.phase !== 'shop' || !Array.isArray(d.marks)) return;
    const fresh = newGame(game.seed, 'program', 'You', false, { quick: game.quick, live: { names: game.names, me: game.me } });
    markStart(fresh);
    this.catchUp(fresh);
    const mark = fingerprint(fresh);
    if (fresh.round === g.round && mark !== d.marks[game.me] && d.marks.includes(mark) && !g.spectating) return void this.app.startRun(fresh);
    this.app.hud.toast('Not every screen shows the same game any more. If it goes wrong, reload the page and you are back in your seat.');
  }

  private word() {
    return new Promise<void>((r) => this.heard.push(r));
  }

  private wake() {
    for (const r of this.heard.splice(0)) r();
  }

  private still() {
    clearInterval(this.ticking);
    this.ticking = 0;
  }

  private left(g: Game): number | null {
    const { round, until } = this.clock;
    return round === g.round && until !== null ? Math.max(0, Math.ceil((until - performance.now()) / 1000)) : null;
  }

  private said = -1;
  private tick() {
    const g = this.g;
    if (!g || g.phase !== 'shop') return this.still();
    const left = this.left(g);
    if (left !== null && left !== this.said) {
      this.said = left;
      if (left === 10 && !this.handed) this.app.hud.say('Ten seconds left.');
      if (left <= 5 && left > 0 && !this.handed) sound.clip();
    }
    this.bar();
    if (left === 0 && !this.handed && !g.spectating && !this.app.busy) {
      // Whatever was open is put away. What was on offer stays on offer.
      if (this.app.arena.replaying) void this.app.arena.endReplay();
      else void this.app.arena.fight(true);
    } else if (this.rounds[g.round - 1] && !this.handed && !this.app.busy) this.arrive();
  }

  /** Who is ready and how much time there is, above the table. */
  bar() {
    const g = this.g;
    const game = this.state?.game;
    const show = g && game && (g.phase === 'shop' || g.spectating) && this.place;
    if (!show) return this.app.hud.seats('');
    const now = this.clock.round === g.round;
    const seats = game.names.map((name, i): Seat => {
      const p = g.players[i];
      return { name, me: i === game.me, state: p.place !== null || game.out[i] || (!p.human && !p.guest) ? 'out' : !game.here[i] ? 'away' : (i === game.me ? this.handed : now && this.clock.done[i]) ? 'ready' : 'busy' };
    });
    this.app.hud.seats(seatsBar(seats, this.left(g), this.handed, g.spectating));
  }
}
