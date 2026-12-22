import { ordinal } from '../ui/text';
import { boardPage, lookingPage, noServerPage } from '../ui/live';
import type { Board, Row } from '../ui/live';
import type { App } from './app';
import { niceDate, today } from './daily';
import { Problem, ask, findServer, typedServer } from './server';
import { saveSettings } from './settings';
import { cleanName } from './share';
import { get, put } from './store';

const TITLE = 'The daily board';
/** Tells the server which result is yours, so that a better one replaces it. It is a random number and says nothing about you. */
const WHO = 'autofocus.who';

function who(): string {
  const had = get(WHO);
  if (had && /^[\w-]{16,40}$/.test(had)) return had;
  const fresh = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  put(WHO, fresh);
  return fresh;
}

function readBoard(raw: any, date: string): Board {
  const row = (r: any): Row | null => ([r?.rank, r?.place, r?.round, r?.hp].every(Number.isInteger)
    ? { rank: r.rank, name: cleanName(String(r.name)) || 'Somebody', place: r.place, round: r.round, hp: r.hp, me: r.me === true } : null);
  return { date, all: Number.isInteger(raw?.all) ? raw.all : 0, top: (Array.isArray(raw?.top) ? raw.top.slice(0, 50).map(row) : []).filter(Boolean), mine: row(raw?.mine) };
}

/** How everybody did in today's daily shoot, for those who want to be compared. */
export class DailyBoard {
  constructor(private readonly app: App) {}

  private show(html: string) {
    this.app.hud.sheet('page daily-board', html, true);
  }

  /** `send` puts the run that just ended on it first. */
  async open(send = false) {
    const g = this.app.game;
    const run = send && g?.daily && g.phase === 'over' ? g : null;
    const date = run?.daily ?? today();
    if (run) {
      this.app.settings.name = cleanName(this.app.hud.root.querySelector<HTMLInputElement>('#name')?.value ?? '') || this.app.settings.name;
      saveSettings(this.app.settings);
    }
    this.show(lookingPage(TITLE));
    const still = () => this.app.game === g && this.app.hud.part('sheet').classList.contains('daily-board');
    const base = await findServer();
    if (!still()) return;
    if (!base) return this.show(noServerPage(TITLE, typedServer() ?? '', '', 'board'));
    try {
      const me = run && this.app.me;
      const said = me
        ? await ask(base, 'daily', { date, id: who(), name: this.app.settings.name, place: me.place ?? 1, round: run.round, hp: Math.max(0, Math.min(100, me.hp)) })
        : await ask(base, `daily?date=${date}${get(WHO) ? `&id=${who()}` : ''}`);
      if (!still()) return;
      const b = readBoard(said, date);
      this.show(boardPage(b, niceDate(date)));
      if (me && b.mine) this.app.hud.toast(`You are ${ordinal(b.mine.rank)} of ${b.all} today.`, 'plain');
    } catch (e) {
      if (still()) this.show(boardPage(readBoard(null, date), niceDate(date), e instanceof Problem ? e.message : 'That did not work.'));
    }
  }
}
