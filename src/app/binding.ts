import { sound } from '../audio';
import { keysPage } from '../ui/sheets';
import type { App } from './app';
import { bind, bindButton, mayBind, mayPress } from './keys';
import type { Action } from './keys';

/** The page where keys and controller buttons are changed: pick one, then press what it should be. */
export class Binding {
  private waiting: { id: Action; pad: boolean } | null = null;

  constructor(private readonly app: App) {}

  open(problem = '') {
    this.app.hud.sheet('menu bind', keysPage(this.app.settings, this.waiting, problem));
    const w = this.waiting;
    if (w) this.app.hud.part('sheet').querySelector<HTMLElement>(w.pad ? `[data-bind-pad="${w.id}"]` : `[data-bind="${w.id}"]`)?.focus({ preventScroll: true });
  }

  ask(id: Action, pad: boolean) {
    this.stop();
    this.waiting = { id, pad };
    if (pad) this.app.pad.listening = (n) => this.button(n);
    this.open();
  }

  private done(id: Action, pad: boolean) {
    this.stop();
    this.app.applySettings();
    sound.clip();
    this.open();
    this.app.hud.part('sheet').querySelector<HTMLElement>(pad ? `[data-bind-pad="${id}"]` : `[data-bind="${id}"]`)?.focus({ preventScroll: true });
  }

  /** Takes the key if one was asked for. */
  key(e: KeyboardEvent): boolean {
    if (!this.waiting) return false;
    e.preventDefault();
    const { id, pad } = this.waiting;
    if (e.key === 'Escape') {
      this.stop();
      this.open();
    } else if (pad) return true;
    else if (!mayBind(e.key)) {
      if (!/^(shift|control|alt|meta|altgraph)$/i.test(e.key)) this.open("That key always does the same thing. Pick another.");
    } else {
      this.app.settings.keys = bind(id, e.key, this.app.settings.keys);
      this.done(id, false);
    }
    return true;
  }

  private button(n: number): boolean {
    if (!this.waiting) return true;
    if (n === 1) {
      this.stop();
      this.open();
      return true;
    }
    if (!mayPress(n)) {
      this.open('That button always does the same thing. Pick another.');
      return false;
    }
    const { id } = this.waiting;
    this.app.settings.pad = bindButton(id, n, this.app.settings.pad);
    this.done(id, true);
    return true;
  }

  stop() {
    this.waiting = null;
    this.app.pad.listening = null;
  }

  reset() {
    this.stop();
    Object.assign(this.app.settings, { keys: {}, pad: {} });
    this.app.applySettings();
    this.open();
  }
}
