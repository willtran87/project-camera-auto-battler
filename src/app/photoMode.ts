import { sound } from '../audio';
import { photoBar } from '../ui/photoBar';
import type { App } from './app';
import { savePicture } from './transfer';

/** What can be done to a picture, as the browser's own filters, so that what you see is what you get. */
export const FILTERS = [
  { id: 'none', name: 'As it is', css: 'none' },
  { id: 'slide', name: 'Slide film', css: 'saturate(1.4) contrast(1.1)' },
  { id: 'warm', name: 'Holiday', css: 'sepia(0.28) saturate(1.35) brightness(1.05)' },
  { id: 'faded', name: 'Faded print', css: 'sepia(0.32) saturate(0.72) contrast(0.86) brightness(1.12)' },
  { id: 'cold', name: 'Tungsten', css: 'hue-rotate(-12deg) saturate(0.88) brightness(1.02) contrast(1.06)' },
  { id: 'mono', name: 'Black and white', css: 'grayscale(1) contrast(1.22)' },
] as const;

/** Everything stops, and you are the photographer: walk round the table, choose a film, and take the picture. */
export class PhotoMode {
  on = false;
  private filter = 0;
  /** What to do with the next frame, once it has been drawn. */
  private wanted: 'album' | 'file' | null = null;
  private grip: { x: number; y: number; pan: boolean } | null = null;
  /** Fingers on the picture, for turning with one and pinching with two. */
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(private readonly app: App) {}

  /** During a run there is always something to photograph, except while a page is open or the scene is changing. */
  get possible() {
    const { app } = this;
    return !this.on && app.game !== null && !app.busy && (app.hud.sheetKind === null || app.hud.sheetKind === 'results');
  }

  open() {
    if (!this.possible) return;
    this.on = true;
    this.app.hands.cancelDrag();
    this.app.table.select(null);
    this.app.arena.inspect(null);
    this.app.hud.hideCard();
    this.app.stage.roam({});
    document.body.classList.add('photographing');
    sound.focus();
    this.draw();
    this.app.hud.say('Photo mode. The arrow keys walk round the table, plus and minus move closer and away, Enter takes the picture, Escape goes back.');
  }

  close() {
    if (!this.on) return;
    this.on = false;
    this.wanted = null;
    this.fingers.clear();
    this.grip = null;
    this.app.stage.roam(null);
    this.app.stage.renderer.domElement.style.filter = '';
    document.body.classList.remove('photographing');
    this.app.hud.photo(null);
  }

  private draw() {
    this.app.stage.renderer.domElement.style.filter = this.filter ? FILTERS[this.filter].css : '';
    this.app.hud.photo(photoBar(FILTERS, FILTERS[this.filter].id));
  }

  choose(id: string) {
    const byKey = document.activeElement?.matches(':focus-visible') ?? false;
    this.filter = Math.max(0, FILTERS.findIndex((f) => f.id === id));
    this.draw();
    // After a click, Enter takes the picture again.
    if (byKey) this.app.hud.part('photo').querySelector<HTMLElement>(`[data-film="${id}"]`)?.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
    sound.place();
  }

  take(to: 'album' | 'file') {
    this.wanted = to;
  }

  /** Call it straight after drawing. */
  develop() {
    const to = this.wanted;
    if (!to) return;
    this.wanted = null;
    const { app } = this;
    const { css } = FILTERS[this.filter];
    app.hud.flash();
    sound.shutter(true);
    if (to === 'file') {
      const el = app.stage.renderer.domElement;
      void savePicture(app.stage.still(el.width, el.height, css), 'autofocus-photo.png').then((ok) => ok && app.hud.toast('Saved.', 'plain'));
      return;
    }
    const g = app.game!;
    const c = app.stage.still(640, 480, css);
    const now = Date.now();
    const caption = g.phase === 'test' ? 'From the test table' : g.endless ? `Your picture of wave ${g.endless}` : `Your picture of round ${g.round}`;
    app.keep({ id: now, at: now, caption, src: c.toDataURL('image/jpeg', 0.86) }, true);
    app.hud.toast('It is in your album.', 'plain');
  }

  // ---------------------------------------------------------- walking round the table

  key(k: string): boolean {
    const step = { arrowleft: { yaw: -0.09 }, arrowright: { yaw: 0.09 }, arrowup: { pitch: 0.06 }, arrowdown: { pitch: -0.06 }, '+': { zoom: 0.9 }, '=': { zoom: 0.9 }, '-': { zoom: 1.11 } }[k];
    if (step) this.app.stage.roam(step);
    else if (k === 'enter' && document.activeElement === document.body) this.take('album');
    else if (k === 'escape' || k === 'p') this.close();
    else return false;
    return true;
  }

  down(e: PointerEvent) {
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.grip = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  }

  move(e: PointerEvent) {
    const was = this.fingers.get(e.pointerId);
    if (!was || !this.grip) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    if (this.fingers.size === 2) {
      const other = [...this.fingers].find(([id]) => id !== e.pointerId)![1];
      const far = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      this.app.stage.roam({ zoom: far(was) / far({ x: e.clientX, y: e.clientY }), x: -dx * 0.004, y: -dy * 0.004 });
    } else if (this.grip.pan) this.app.stage.roam({ x: -dx * 0.012, y: -dy * 0.012 });
    else this.app.stage.roam({ yaw: -dx * 0.006, pitch: dy * 0.005 });
    was.x = e.clientX;
    was.y = e.clientY;
  }

  up(e: PointerEvent) {
    this.fingers.delete(e.pointerId);
    if (!this.fingers.size) this.grip = null;
  }

  wheel(e: WheelEvent) {
    this.app.stage.roam({ zoom: Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022) });
  }
}
