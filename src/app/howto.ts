import { howtoPage } from '../ui/howto';
import type { App } from './app';

/** The page that explains everything, with a box to search it. */
export class HowTo {
  private find = '';

  constructor(private readonly app: App) {}

  open() {
    this.find = '';
    this.app.hud.sheet('page howto', howtoPage(''));
    // Ready to type, but not where that brings up a keyboard over half of the page.
    if (!matchMedia('(hover: none)').matches) this.app.hud.part('sheet').querySelector<HTMLInputElement>('#find')?.focus({ preventScroll: true });
  }

  search(text: string) {
    if (text === this.find) return;
    this.find = text;
    const sheet = this.app.hud.part('sheet');
    const next = document.createElement('div');
    next.innerHTML = howtoPage(text);
    // The box you are typing in stays as it is.
    sheet.querySelector('.answers')!.replaceWith(next.querySelector('.answers')!);
  }
}
