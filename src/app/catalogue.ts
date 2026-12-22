import type { Star, TraitId } from '../data/types';
import { UNITS } from '../data/units';
import { guidePage, sifted } from '../ui/catalogue';
import type { Sift } from '../ui/catalogue';
import type { App } from './app';
import { Stand } from './stand';

/** "Meet the cameras": a shelf to look through, with one camera on a turntable beside it. */
export class Catalogue {
  readonly stand: Stand;
  sift: Sift = { cost: 0, trait: '', sort: 'cost' };
  private id = UNITS[0].id;
  private star: Star = 1;
  on = false;

  constructor(private readonly app: App) {
    this.stand = new Stand(app);
  }

  get showing() {
    return this.id;
  }

  async open() {
    this.on = true;
    this.draw();
    this.app.title.clear();
    this.app.reframe();
    if (!this.app.ready) await this.app.loading?.catch(() => {});
    if (this.on) this.stand.open(this.id, this.star);
  }

  private draw() {
    this.app.hud.sheet('page guide', guidePage(this.sift, this.id, this.star));
  }

  look(id: string, star = this.star) {
    const other = id !== this.id;
    this.id = id;
    this.star = star;
    this.draw();
    if (this.app.ready) this.stand.open(id, star);
    if (other) this.stand.hello();
    // On an upright screen what is said about it is above the shelf.
    if (other && innerWidth < innerHeight) this.app.hud.part('sheet').scrollTo({ top: 0 });
    this.app.reframe();
    this.app.hud.part('sheet').querySelector<HTMLElement>(other ? `[data-guide="${id}"]` : `[data-star="${star}"]`)?.focus({ preventScroll: true });
  }

  filter(change: Partial<Sift>) {
    Object.assign(this.sift, change);
    const list = sifted(this.sift);
    if (this.on && list.length && !list.some((u) => u.id === this.id)) return this.look(list[0].id);
    if (this.on) this.draw();
  }

  trait(id: TraitId) {
    this.filter({ trait: id, cost: 0 });
  }

  close() {
    if (!this.on) return;
    this.on = false;
    this.stand.close();
  }
}
