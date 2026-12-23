/**
 * The opening: what happens when. It has no words at all. The first camera there ever was takes the light from all the
 * others, except from the one that never ran on any power. `app/opening.ts` directs it and `overture.ts` plays it, both
 * by the times in here.
 */

/** Who is in it, in the order they stand on the title screen afterwards: four at the back, then five with the hero in the middle. */
export const HEROES = ['vrapture', 'eff3', 'eoz5dee', 'seeem500', 'x100vee', 'emm6', 'kay1000', 'alfa7', 'sxseventea'] as const;
export const HERO = 'kay1000';
/** Where the hero's strap is fastened: the lugs at its left and right side, measured from its body, as built by blender/build_cameras.py. */
export const LUGS = [[-0.668, 0.58, 0], [0.668, 0.58, 0]] as const;
/** The old one, who gets up first. */
export const ELDER = 'emm6';
/** What they are up against, and who comes after that. */
export const VILLAINS = ['obscura', 'sinnar', 'durzt', 'panopticam'] as const;

export type ShotId =
  | 'dawn' | 'shade' | 'dark' | 'giant' | 'drain' | 'swell' | 'pull' | 'mirror' | 'stare' | 'counter' | 'wake' | 'panels'
  | 'charge' | 'slam' | 'left' | 'right' | 'pinned' | 'run' | 'leap' | 'iris' | 'cut' | 'print' | 'three' | 'lock';

/** When each shot begins, in seconds. From the panels on, everything falls on a beat of 0.4. */
export const SHOTS: readonly (readonly [at: number, id: ShotId])[] = [
  [0, 'dawn'], [4, 'shade'], [5.6, 'dark'], [8, 'giant'], [11.2, 'drain'], [16, 'swell'], [17.6, 'pull'], [21.2, 'mirror'], [23.2, 'stare'], [26, 'counter'], [28, 'wake'],
  [32, 'panels'], [35.2, 'charge'], [37.6, 'slam'], [39.2, 'left'], [40, 'right'], [40.8, 'pinned'], [41.6, 'run'], [43.2, 'leap'], [46.4, 'iris'],
  [50, 'cut'], [52.8, 'print'], [57.6, 'three'], [61.6, 'lock'],
];
export const LENGTH = 65.4;
export const startOf = (id: ShotId) => SHOTS.find((s) => s[1] === id)![0];

/** Moments that picture and sound share. */
export const BEATS = {
  /** The last of the sun goes. */
  snap: 6.4,
  /** Something heavy is on its way. */
  tremor: [7, 7.5],
  lands: 8.4,
  /** The great one opens its eye. */
  opens: 9.6,
  /** The light is torn out of one after another. */
  drain: [12, 13.2, 14.3],
  /** It tries the same with the hero, then tries harder, and gives up. */
  pull: [18, 19.3, 20.6],
  /** Inside the hero: the mirror flips up, the first curtain uncovers the film, the second covers it again, and the mirror falls back. The film lies still for as long as there is light on it. It is wound on afterwards, in 'counter'. */
  mirror: [21.75, 21.95, 22.5, 22.75],
  /** It doesn't understand. */
  tilt: 24.2,
  step: 25.2,
  /** The lever is wound, and the last number comes up. */
  wind: 26.3,
  click: 27.2,
  /** A spark leaps from lens to lens. When it arrives, they get up. */
  sparks: [28.5, 29.6, 29.8, 30.3, 30.4, 30.7],
  /** Six of them, one after another. */
  panels: [32, 32.4, 32.8, 33.2, 33.6, 34],
  slam: 38,
  /** The blades of the lens, stop by stop. */
  stops: [47.25, 47.5, 47.75, 48, 48.25, 48.5, 48.75, 49],
  shutter: 50,
  /** A line of light goes through the picture. Then one part slides off the other. */
  crack: 50.42,
  parts: 50.7,
  settles: 55,
  eyes: [58.4, 59.2, 60],
  /** In focus. */
  sharp: 64,
  last: 64.8,
} as const;

/** Who gets a panel of their own, row by row. */
export const PANELS = ['eoz5dee', 'eff3', 'alfa7', 'x100vee', 'vrapture', 'seeem500'] as const;
/** Who loses their light, one after another. */
export const DRAINED = ['eoz5dee', 'x100vee', 'seeem500'] as const;
