import type { Settings } from './settings';
import { get, put } from './store';

const KEY = 'autofocus.notes';
/** Enough for an evening of play. */
const MOST = 400;

/** What the game runs on. */
export interface Machine {
  browser: string;
  screen: string;
  card: string;
}

/**
 * A diary of what somebody did, for whoever is making the game to read after a trial. It stays in this browser until
 * the player saves it as a file from the settings, and there are no names in it.
 */
export class Notes {
  private lines: string[];
  /** The usual time between two pictures, in milliseconds. */
  private gap = 0;
  private slowest = 0;

  constructor() {
    this.lines = (get(KEY) ?? '').split('\n').filter(Boolean).slice(-MOST);
  }

  add(text: string, now = new Date()) {
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
    this.lines.push(`${time}  ${text.replace(/\s+/g, ' ').slice(0, 300)}`);
    if (this.lines.length > MOST) this.lines.splice(0, this.lines.length - MOST);
    put(KEY, this.lines.join('\n'));
  }

  /** Something broke. The top of the stack is enough to find where. */
  fault(e: unknown) {
    this.add(`FAULT ${e instanceof Error ? `${e.message} ${(e.stack ?? '').split('\n').slice(0, 4).join(' ')}` : String(e)}`);
  }

  /** Called with the time since the last picture. Gaps of more than a quarter of a second are the browser doing something else. */
  frame(ms: number) {
    if (ms <= 0 || ms > 250) return;
    this.gap = this.gap ? this.gap + (ms - this.gap) * 0.01 : ms;
    this.slowest = Math.max(this.slowest * 0.999, ms);
  }

  file(on: Machine, s: Settings, version: string, now = new Date()): string {
    const { mode, push, quick, speed, quality, eased, text, safeColours, gentle, shake, roams, muted } = s;
    return [
      `Autofocus ${version}, notes saved on ${now.toISOString().slice(0, 16).replace('T', ' at ')}`,
      '',
      `Browser: ${on.browser}`,
      `Screen: ${on.screen}`,
      `Graphics card: ${on.card}`,
      this.gap ? `Pictures a second: ${Math.round(1000 / this.gap)}, at its slowest lately ${Math.round(1000 / this.slowest)}` : 'Pictures a second: not measured',
      `Settings: ${JSON.stringify({ mode, push, quick, speed, quality, eased: eased.level, text, safeColours, gentle, shake, roams, muted })}`,
      '',
      ...this.lines,
      '',
    ].join('\n');
  }
}
