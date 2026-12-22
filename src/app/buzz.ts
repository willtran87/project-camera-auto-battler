/** Feeling what happens: the motors of a controller, or a phone's vibration. Whichever is being used. */
export type Buzz = 'tap' | 'bump' | 'boom' | 'up' | 'won' | 'lost';

/** For controllers: milliseconds, and how strong the heavy and the light motor are. */
const MOTORS: Record<Buzz, readonly [number, number, number]> = {
  tap: [28, 0, 0.35], bump: [90, 0.35, 0.25], boom: [260, 0.9, 0.6], up: [140, 0.2, 0.7], won: [320, 0.5, 0.8], lost: [420, 0.7, 0.1],
};
/** For phones: milliseconds on, off, on. */
const PHONE: Record<Buzz, number | number[]> = { tap: 8, bump: 18, boom: 60, up: [14, 40, 22], won: [20, 60, 20, 60, 50], lost: [70, 50, 90] };
/** What matters less doesn't cut off what matters more. */
const WEIGHT: Record<Buzz, number> = { tap: 0, bump: 1, up: 2, boom: 3, won: 4, lost: 4 };

let on = true;
let touched = false;
let pad: Gamepad | null = null;
let until = 0;
let heavy = 0;

export const setBuzz = (to: boolean) => void (on = to);
/** The controller in use, or none. */
export const buzzPad = (to: Gamepad | null) => void (pad = to);

if (typeof addEventListener === 'function') addEventListener('pointerdown', (e) => e.isTrusted && (touched = e.pointerType === 'touch'), true);

/** Whether there is anything here that could vibrate. */
export const canBuzz = () => pad !== null || (typeof navigator.vibrate === 'function' && matchMedia('(any-hover: none)').matches);

export function buzz(what: Buzz) {
  if (!on || document.hidden) return;
  const now = performance.now();
  if (now < until && WEIGHT[what] <= heavy) return;
  heavy = WEIGHT[what];
  const [duration, strongMagnitude, weakMagnitude] = MOTORS[what];
  until = now + duration;
  if (pad) void pad.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude, weakMagnitude }).catch(() => {});
  else if (touched) navigator.vibrate?.(PHONE[what]);
}
