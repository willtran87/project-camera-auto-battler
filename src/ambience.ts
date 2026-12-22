/** What can be heard around the table: waves, traffic, a radio on the moon. Made of filtered noise and a few tones, like everything else. */
import { bed, sound, tone, click } from './audio';
import type { SetId } from './data/choices';

type Stop = () => void;
/** Steady sounds, and something that happens every so many seconds. */
interface Around {
  steady: (to: AudioNode) => Stop;
  now: [least: number, most: number, make: (t: number, to: AudioNode) => void][];
}

const any = (a: number, b: number) => a + Math.random() * (b - a);

const PLACES: Record<SetId, Around> = {
  studio: {
    // An air conditioner, and someone else's shoot down the corridor.
    steady: (to) => bed(to, [{ low: 190, gain: 0.16 }]),
    now: [
      [5, 14, (t, to) => { const n = Math.ceil(any(0, 3)); for (let i = 0; i < n; i++) { click(t + i * 0.32, 1500, 0.03, 0.05, to); click(t + i * 0.32 + 0.05, 1000, 0.03, 0.04, to); } }],
      [26, 60, (t, to) => { tone(t, 560, 760, 0.14, 0.025, 'triangle', to, 0.05); tone(t + 0.13, 760, 430, 0.3, 0.022, 'triangle', to, 0.02); }],
    ],
  },
  street: {
    steady: (to) => bed(to, [{ low: 260, gain: 0.4, sway: 0.07 }, { low: 900, high: 500, gain: 0.05, sway: 0.13 }]),
    now: [
      // Two horns that don't agree.
      [9, 24, (t, to) => { const f = any(300, 420); const n = Math.random() < 0.4 ? 2 : 1; for (let i = 0; i < n; i++) for (const k of [1, 1.26]) tone(t + i * 0.26, f * k, f * k, 0.2, 0.016, 'square', to, 0.02); }],
      [4, 11, (t, to) => { for (let i = 0; i < 6; i++) click(t + i * 0.42, any(1100, 1500), 0.03, 0.03, to, 3); }],
      [8, 20, (t, to) => { for (let i = 0; i < 3; i++) tone(t + i * 0.34, 330, 290, 0.26, 0.02, 'triangle', to, 0.08); }],
    ],
  },
  beach: {
    // Two waves out of step with each other.
    steady: (to) => bed(to, [{ low: 700, gain: 0.19, sway: 1 / 7.5, deep: 0.85 }, { low: 3200, high: 900, gain: 0.07, sway: 1 / 7.5, deep: 0.95, late: 1.2 }, { low: 320, gain: 0.1, sway: 0.09 }]),
    now: [
      [7, 18, (t, to) => { const n = Math.ceil(any(1, 4)); for (let i = 0; i < n; i++) { const s = t + i * 0.34; tone(s, 1500, 2050, 0.09, 0.012, 'sawtooth', to, 0.03); tone(s + 0.08, 2050, 1150, 0.22, 0.014, 'sawtooth', to, 0.02); } }],
    ],
  },
  moon: {
    steady: (to) => bed(to, [{ low: 90, gain: 0.5, sway: 0.05 }, { low: 5200, high: 3600, gain: 0.012 }]),
    now: [
      // The beeps on either end of a radio message, with the message lost in between.
      [9, 22, (t, to) => { const long = any(0.7, 1.8); tone(t, 2525, 2525, 0.24, 0.02, 'sine', to, 0.01); for (let i = 0; i < long * 11; i++) click(t + 0.3 + i * 0.09, any(900, 1900), 0.07, 0.035, to, 4); tone(t + 0.4 + long, 2475, 2475, 0.24, 0.02, 'sine', to, 0.01); }],
      [13, 30, (t, to) => tone(t, any(180, 260), any(90, 130), 2.6, 0.03, 'sine', to, 1)],
    ],
  },
  concert: {
    // A few thousand people talking at once, and the hum of the amplifiers.
    steady: (to) => bed(to, [{ low: 1100, high: 320, gain: 0.2, sway: 0.11, deep: 0.35 }, { low: 520, high: 180, gain: 0.16, sway: 0.07 }, { low: 70, gain: 0.3 }]),
    now: [
      // Somebody whistles with two fingers.
      [6, 15, (t, to) => { const f = any(1700, 2300); tone(t, f, f * 1.35, 0.16, 0.014, 'sine', to, 0.03); tone(t + 0.18, f * 1.35, f * 0.85, 0.34, 0.016, 'sine', to, 0.02); }],
      // The front row gets excited about nothing in particular.
      [10, 24, (t, to) => { for (let i = 0; i < 7; i++) { const f = any(420, 760); tone(t + any(0, 0.3), f, f * any(1.1, 1.35), any(0.6, 1.2), 0.006, 'sawtooth', to, 0.2); } }],
      // One two. One two.
      [28, 60, (t, to) => { for (const d of [0, 0.42]) { click(t + d, 260, 0.09, 0.12, to, 2); click(t + d + 0.02, 900, 0.05, 0.03, to, 3); } }],
    ],
  },
  safari: {
    // Dry grass in the wind, and more insects than anyone would like.
    steady: (to) => bed(to, [{ low: 900, high: 240, gain: 0.08, sway: 0.08, deep: 0.7 }, { low: 6400, high: 4700, gain: 0.03, sway: 0.9, deep: 0.8 }, { low: 5000, high: 4200, gain: 0.018, sway: 0.31, deep: 0.9, late: 1 }]),
    now: [
      [5, 13, (t, to) => { const f = any(1300, 1900); for (let i = 0; i < 5; i++) tone(t + i * 0.17, f, f * 0.8, 0.09, 0.011, 'triangle', to, 0.02); }],
      // An elephant, a long way off.
      [22, 50, (t, to) => { for (const k of [1, 1.51]) { tone(t, 210 * k, 540 * k, 0.3, 0.013, 'sawtooth', to, 0.08); tone(t + 0.28, 540 * k, 330 * k, 0.75, 0.011, 'sawtooth', to, 0.04); } }],
      // Something that has eaten, one hopes.
      [30, 70, (t, to) => { for (let i = 0; i < 3; i++) tone(t + i * 0.7, 92, 58, 0.55, 0.05, 'sawtooth', to, 0.12); }],
    ],
  },
};

let at: SetId | null = null;
let stop: Stop | null = null;

function begin() {
  if (!at || stop) return;
  stop = sound.surround((to) => {
    const { steady, now } = PLACES[at!];
    const quiet = steady(to);
    const timers = now.map(() => 0);
    now.forEach(([least, most, make], i) => {
      const next = () => {
        timers[i] = window.setTimeout(() => {
          sound.score((t) => make(t, to));
          next();
        }, any(least, most) * 1000);
      };
      next();
    });
    return () => {
      timers.forEach(clearTimeout);
      quiet();
    };
  });
}
// The first time any sound is made.
sound.onStart(() => setTimeout(begin));

/** Move to another place, or fall silent. */
export function listenTo(place: SetId | null) {
  if (place === at) return;
  at = place;
  stop?.();
  stop = null;
  begin();
}
