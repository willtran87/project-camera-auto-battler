import { buzzPad } from './buzz';

/**
 * Controller support. The left stick moves a pointer that acts as a mouse, so everything in the
 * game works with it, and the other buttons do what the keyboard does.
 */
const DEAD = 0.18;
/** Screen heights per second at full tilt. */
const SPEED = 1.05;
/** PlayStation controllers, by name or by the maker's number. They have shapes on their buttons. */
const SONY = /054c|dualsense|dualshock|playstation/i;
/** Standard mapping: button number to the key it stands for. */
const KEYS: Record<number, string> = { 1: 'Escape', 2: 'e', 3: 'd', 4: 'z', 5: 'f', 9: ' ' };

/** A curve that is gentle near the middle, for aiming, and quick at the edge. */
export function tilt(x: number, y: number): [number, number] {
  const far = Math.hypot(x, y);
  if (far < DEAD) return [0, 0];
  const k = (((Math.min(1, far) - DEAD) / (1 - DEAD)) ** 1.7) / far;
  return [x * k, y * k];
}

export class Pad {
  private x = innerWidth / 2;
  private y = innerHeight / 2;
  private readonly dot: HTMLElement;
  private was: boolean[] = [];
  private over: Element | null = null;
  private pressed: Element | null = null;
  private active = false;

  constructor() {
    this.dot = document.createElement('div');
    this.dot.className = 'pad-pointer';
    this.dot.hidden = true;
    document.body.append(this.dot);
    addEventListener('pointermove', (e) => e.isTrusted && this.show(false));
    addEventListener('gamepaddisconnected', () => this.show(false));
  }

  private show(on: boolean, pad: Gamepad | null = null) {
    if (on) document.body.classList.toggle('ps', SONY.test(pad?.id ?? ''));
    buzzPad(on ? pad : null);
    if (this.active === on) return;
    this.active = on;
    this.dot.hidden = !on;
    document.body.classList.toggle('pad', on);
  }

  private send(type: string, to: Element, extra: PointerEventInit = {}) {
    const init: PointerEventInit = { clientX: this.x, clientY: this.y, bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'mouse', isPrimary: true, ...extra };
    to.dispatchEvent(type === 'click' ? new MouseEvent('click', init) : new PointerEvent(type, init));
  }

  update(dt: number) {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return;
    const [sx, sy] = tilt(pad.axes[0], pad.axes[1]);
    // The cross pad nudges, for small targets.
    const nudge = (a: number, b: number) => Number(pad.buttons[b]?.pressed) - Number(pad.buttons[a]?.pressed);
    const dx = sx + nudge(14, 15) * 0.45;
    const dy = sy + nudge(12, 13) * 0.45;
    const now = pad.buttons.map((b) => b.pressed);
    const pushed = now.some((p, i) => p && !this.was[i]);
    if (!dx && !dy && !pushed && !this.pressed) return void (this.was = now);
    this.show(true, pad);
    this.x = Math.max(0, Math.min(innerWidth - 1, this.x + dx * dt * innerHeight * SPEED));
    this.y = Math.max(0, Math.min(innerHeight - 1, this.y + dy * dt * innerHeight * SPEED));
    this.dot.style.transform = `translate(${this.x}px,${this.y}px)`;
    const at = document.elementFromPoint(this.x, this.y) ?? document.body;
    if (at !== this.over) {
      if (this.over) this.send('pointerout', this.over, { relatedTarget: at });
      this.send('pointerover', at, { relatedTarget: this.over });
      this.over = at;
    }
    if (dx || dy) this.send('pointermove', at);
    // A holds, and lets go where it is released, so cameras and kit can be dragged.
    if (now[0] && !this.was[0]) {
      this.pressed = at;
      this.send('pointerdown', at, { button: 0, buttons: 1 });
    } else if (!now[0] && this.was[0]) {
      this.send('pointerup', at, { button: 0 });
      const same = this.pressed && (at === this.pressed || this.pressed.closest('button')?.contains(at));
      if (same) this.send('click', at, { button: 0 });
      this.pressed = null;
    }
    for (const [i, key] of Object.entries(KEYS)) if (now[+i] && !this.was[+i]) dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    this.was = now;
  }
}
