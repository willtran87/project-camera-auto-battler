import './opening.css';

/** Everything of the opening that is laid over the picture: the bars, the brackets of the autofocus, and the ways in and past it. Nothing of it is written out, except for whoever has the page read to them. */
export class FilmLayer {
  readonly root = document.createElement('div');
  private readonly parts: Record<string, HTMLElement> = {};
  private share = 1;

  constructor(press: { start(): void; skip(): void }) {
    this.root.className = 'film';
    this.root.innerHTML = `<div class="film-bar"></div><div class="film-bar low"></div>
      <div class="film-focus" data-of="focus" aria-hidden="true"><i></i></div>
      <div class="film-gate" data-of="gate"><button data-of="start" aria-label="Watch the opening film"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.3v13.4L19 12z"/></svg></button>
        <svg class="film-sound" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.4v5.2h3.4L11 18.6V5.4L6.4 9.4z"/><path class="line" d="M14.2 9a4.2 4.2 0 0 1 0 6M16.8 6.4a8 8 0 0 1 0 11.2"/></svg></div>
      <button class="film-skip" data-of="skip" aria-label="Skip the film"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.6v12.8l7.6-6.4zM11.6 5.6v12.8l7.6-6.4zM19.4 5.6h1.8v12.8h-1.8z"/></svg></button>`;
    for (const e of this.root.querySelectorAll<HTMLElement>('[data-of]')) this.parts[e.dataset.of!] = e;
    this.parts.start.addEventListener('click', press.start);
    this.parts.skip.addEventListener('click', press.skip);
    document.body.append(this.root);
    document.documentElement.classList.add('filming');
  }

  /** Wait for a click or a key: without one, browsers allow no sound. */
  gate(on: boolean) {
    this.root.classList.toggle('waiting', on);
    if (on) this.parts.start.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Before it begins: from starting it to skipping it, or back. */
  turn(skip: boolean) {
    this.parts[skip ? 'skip' : 'start'].focus({ preventScroll: true });
  }

  /** Whether skipping it is what is chosen. */
  get skips() {
    return document.activeElement === this.parts.skip;
  }

  /** Bars above and below, in pixels. Returns the share of the height that is left for the picture. */
  frame() {
    const { innerWidth: w, innerHeight: h } = window;
    // Wide like a cinema on a wide screen, and nearly square on an upright one.
    const picture = w >= h * 1.2 ? Math.max(h * 0.8, Math.min(h, w / 2.35)) : Math.min(h * 0.86, w * 1.12);
    this.root.style.setProperty('--bar', `${((h - picture) / 2).toFixed(1)}px`);
    this.root.classList.toggle('upright', w < h * 1.2);
    return (this.share = picture / h);
  }

  /** The brackets of the autofocus: where, from 0 to 1 and from the bottom left, and how high as a share of the picture. They turn green when they have found something. */
  focus(at: readonly [number, number] | null, size = 0.3, found = false) {
    const { focus } = this.parts;
    focus.classList.toggle('on', at !== null);
    focus.classList.toggle('found', found);
    if (!at) return;
    // Never larger than fits, and never over the edge of the picture.
    const across = (1.26 * window.innerHeight) / window.innerWidth;
    const high = Math.min(size * this.share, 0.5 / across);
    const keep = (v: number, room: number, half: number) => Math.min(0.5 + room / 2 - half, Math.max(0.5 - room / 2 + half, v));
    const x = keep(at[0], 0.97, (high * across) / 2);
    const y = keep(at[1], this.share * 0.97, high / 2);
    focus.style.transform = `translate(${(x * 100).toFixed(2)}vw, ${((1 - y) * 100).toFixed(2)}vh) scale(${(high / 0.3).toFixed(3)})`;
  }

  /** Fade away over whatever comes next. */
  close() {
    document.documentElement.classList.remove('filming');
    this.root.classList.add('over');
    this.root.inert = true;
    setTimeout(() => this.root.remove(), 450);
  }
}
