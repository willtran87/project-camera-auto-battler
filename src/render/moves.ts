import type { ClassId } from '../data/types';

/** How far out of its normal stance a camera is, in its own terms: forwards is where the lens points. */
export interface Pose {
  forward: number;
  up: number;
  side: number;
  /** Nose down. */
  pitch: number;
  yaw: number;
  roll: number;
  /** Taller and thinner, or if negative, squashed. */
  tall: number;
  /** Turns about its feet at 0, about its middle at 1. */
  pivot: number;
}

export type Kind = ClassId | 'other';
export const still = (): Pose => ({ forward: 0, up: 0, side: 0, pitch: 0, yaw: 0, roll: 0, tall: 0, pivot: 0 });

const { sin, abs, PI } = Math;
const out = (t: number) => 1 - (1 - t) ** 3;
const inn = (t: number) => t * t;
const bell = (t: number) => sin(PI * t);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** How long the second half of an attack takes, in seconds. */
export const FOLLOW: Record<Kind, number> = {
  slr: 0.24, mirrorless: 0.18, compact: 0.26, rangefinder: 0.24, medium: 0.36, instant: 0.3, action: 0.34, cinema: 0.34, drone: 0.36, toy: 0.38, webcam: 0.22, other: 0.24,
};

/**
 * Every kind of camera has its own way of attacking. The first half, `wind`, runs from 0 to 1 while it
 * takes aim. Then the shutter goes, and `go` runs from 0 to 1 while it follows through.
 */
export const ATTACKS: Record<Kind, { wind: (p: Pose, t: number) => void; go: (p: Pose, t: number, far: boolean) => void }> = {
  // The mirror slaps up: it leans back, then nods with its whole weight.
  slr: { wind: (p, t) => { p.pitch = -0.17 * out(t); p.tall = -0.05 * t; }, go: (p, t) => { p.pitch = 0.24 * (1 - out(t)); p.up = 0.07 * bell(t); } },
  // No mirror, no fuss: a quick lean and it is done.
  mirrorless: { wind: (p, t) => { p.roll = 0.13 * out(t); p.side = -0.05 * t; }, go: (p, t) => { p.roll = -0.09 * (1 - out(t)); p.side = 0.05 * (1 - t); } },
  // The lens pops out, and takes the rest along.
  compact: { wind: (p, t) => { p.tall = -0.15 * out(t); }, go: (p, t) => { p.tall = 0.2 * (1 - out(t)) * Math.cos(t * PI * 2); p.up = 0.12 * bell(t); } },
  // A swing from the hip.
  rangefinder: { wind: (p, t) => { p.yaw = -0.75 * out(t); p.pitch = 0.1 * t; }, go: (p, t) => { p.yaw = -0.75 + 1.35 * out(Math.min(1, t * 1.7)) - 0.6 * inn(t); p.roll = 0.2 * bell(t); } },
  // Heavy: a slow breath in, and a shove backwards.
  medium: { wind: (p, t) => { p.pitch = -0.08 * t; p.tall = 0.05 * t; }, go: (p, t, far) => { p.pitch = -0.24 * (1 - out(t)); p.forward = far ? -0.2 * (1 - out(t)) : 0; } },
  // Rattles until the print comes out.
  instant: { wind: (p, t) => { p.roll = sin(t * 26) * 0.07; p.tall = -0.08 * t; }, go: (p, t) => { p.pitch = 0.2 * (1 - out(t)); p.tall = 0.13 * bell(Math.min(1, t * 1.6)); } },
  // A somersault, for the likes.
  action: { wind: (p, t) => { p.tall = -0.16 * out(t); }, go: (p, t) => { p.pivot = 1; p.pitch = 2 * PI * smooth(t); p.up = 0.5 * bell(t); } },
  // Pans across, level and unhurried.
  cinema: { wind: (p, t) => { p.yaw = -0.4 * smooth(t); }, go: (p, t) => { p.yaw = -0.4 + 0.85 * smooth(Math.min(1, t * 1.5)) - 0.45 * smooth(Math.max(0, t * 3 - 2)); } },
  // Climbs, then swoops.
  drone: { wind: (p, t) => { p.up = 0.3 * out(t); p.pitch = -0.12 * t; p.forward = -0.12 * t; }, go: (p, t, far) => { p.up = 0.3 * (1 - t) - 0.42 * bell(t); p.forward = (far ? 0.75 : 0.5) * bell(t) - 0.12 * (1 - t); p.pitch = 0.5 * bell(t); } },
  // Made of plastic and a spring.
  toy: { wind: (p, t) => { p.tall = -0.2 * out(t); }, go: (p, t) => { p.tall = 0.24 * (1 - t) * sin(t * 16); p.roll = 0.14 * (1 - t) * sin(t * 13); } },
  // Pecks at the subject like a hen.
  webcam: { wind: (p, t) => { p.pitch = -0.24 * out(t); }, go: (p, t) => { p.pitch = 0.42 * bell(Math.min(1, t * 1.2)); p.tall = 0.05 * bell(t); } },
  other: { wind: (p, t) => { p.pitch = -0.1 * t; }, go: (p, t) => { p.pitch = 0.14 * (1 - t); } },
};

/** How long going down takes, in seconds. The last fifth is spent disappearing. */
export const FALL: Record<Kind, number> = {
  slr: 0.8, mirrorless: 0.8, compact: 0.75, rangefinder: 0.8, medium: 1, instant: 0.9, action: 0.9, cinema: 0.95, drone: 0.95, toy: 1, webcam: 0.85, other: 0.9,
};

/** Drops, hits the ground and bounces a little: 0 to 1. */
const topple = (t: number) => (t < 0.55 ? inn(t / 0.55) : 1 - 0.1 * abs(sin(((t - 0.55) / 0.45) * PI * 2)) * (1 - t));

/** And its own way of going down. `t` runs from 0 to 1. `lift` is how far off the ground it was. */
export const FALLS: Record<Kind, (p: Pose, t: number, lift: number) => void> = {
  // Flat on its lens.
  slr: (p, t) => { p.pitch = 1.45 * topple(t); p.up = 0.12 * topple(t); },
  // Spins like a dropped coin.
  mirrorless: (p, t) => { p.yaw = 15 * out(t); p.roll = 1.4 * topple(t) + 0.12 * sin(t * 40) * (1 - t); },
  // Pops like a cork.
  compact: (p, t) => { p.pivot = 1; p.up = 1.3 * bell(Math.min(1, t * 1.15)); p.pitch = -8 * out(t); p.tall = 0.2 * (1 - t); },
  // Falls back with some dignity.
  rangefinder: (p, t) => { p.pitch = -1.45 * topple(smooth(t)); p.forward = -0.2 * t; },
  // Sways one way, then the other, and goes over like a tree.
  medium: (p, t) => { p.roll = t < 0.5 ? 0.2 * sin(t * 4 * PI) : 1.45 * topple((t - 0.5) * 2); p.up = t > 0.5 ? 0.12 : 0; },
  // The air goes out of it.
  instant: (p, t) => { p.tall = -0.82 * out(t); p.roll = 0.2 * sin(t * 30) * (1 - t); },
  // Tumbles away over the table.
  action: (p, t) => { p.pivot = 1; p.forward = -2.6 * out(t); p.up = 0.95 * abs(sin(t * PI * 2.5)) * (1 - t); p.pitch = -11 * out(t); },
  // The legs give way first.
  cinema: (p, t) => { p.up = -0.24 * inn(Math.min(1, t * 2.4)); p.roll = 0.16 * sin(Math.min(1, t * 2.4) * PI * 3); p.pitch = t > 0.42 ? 1.2 * topple((t - 0.42) / 0.58) : 0; },
  // Down in a spiral.
  drone: (p, t, lift) => { p.pivot = 1; p.yaw = 17 * t; p.side = 0.5 * sin(t * 12) * (1 - t); p.up = 0.5 * (1 - t) * bell(Math.min(1, t * 1.4)) - lift * inn(t); p.roll = 0.6 * out(t); p.pitch = 0.5 * t; },
  // Bounces on its springs until they give up.
  toy: (p, t) => { const s = abs(sin(t * PI * 3)); p.up = 0.75 * s * (1 - t); p.tall = t < 0.8 ? 0.28 * (s - 0.5) * (1 - t) : -0.7 * ((t - 0.8) / 0.2); p.roll = 0.5 * t; },
  // Hangs its head, and slumps.
  webcam: (p, t) => { p.pitch = 0.9 * smooth(Math.min(1, t * 1.8)); p.tall = -0.35 * smooth(Math.max(0, t * 1.8 - 0.8)); },
  // Something big: staggers, and brings the table down with it.
  other: (p, t) => { p.roll = 0.14 * sin(t * 26) * (1 - t); p.pitch = -1.4 * topple(Math.max(0, t * 1.5 - 0.5)); },
};

/** What falls out of each kind. */
export const INSIDES: Record<Kind, readonly string[]> = {
  slr: ['bit_mirror', 'bit_lens'], mirrorless: ['bit_chip', 'bit_lens'], compact: ['bit_lens', 'bit_spring'], rangefinder: ['bit_knob', 'bit_lens'], medium: ['bit_mirror', 'bit_roll', 'bit_knob'],
  instant: ['bit_print', 'bit_print', 'bit_print'], action: ['bit_chip', 'bit_lens'], cinema: ['bit_reel', 'bit_lens'], drone: ['bit_blade', 'bit_blade', 'bit_chip'],
  toy: ['bit_spring', 'bit_spring', 'bit_roll'], webcam: ['bit_plug', 'bit_chip'], other: ['bit_mirror', 'bit_reel', 'bit_knob', 'bit_lens'],
};
