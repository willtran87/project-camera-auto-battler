/**
 * What the band plays: for each place a round can be shot in, a calm piece for the shop and a battle. All of them grow out of
 * the six notes the opening film begins and ends with (sixth, fifth, third, then fourth, third, home), each in its own way.
 */
import type { SetId } from './data/choices';
import type { Hit, Who } from './orchestra';

export type Part = 'tune' | 'keys' | 'pad' | 'bass' | 'pulse' | 'drums' | 'tick';

/** Somebody who accompanies: the same figure in every bar, on whatever the chord is. */
interface Row {
  who: Who;
  part: Part;
  gain: number;
  /** How long a note is held, in sixteenths. */
  long: number;
  /**
   * The sixteenths it plays on, and which note of the chord: counted from the lowest and on into the next octave, or ALL.
   * A `low` one counts root, third, fifth, seventh, octave down in the bass, and NEXT leads into the next bar's root.
   */
  on: readonly (readonly [step: number, note: number])[];
  low?: boolean;
  /** Semitones up. */
  up?: number;
  /** The bar it joins in, and whether it only plays every so many bars. */
  from?: number;
  every?: number;
}

export interface Piece {
  /** Evens out how loud they are, measured from recordings. */
  level: number;
  bpm: number;
  /** How late the off-beat sixteenths come, as a share of one. */
  swing: number;
  /** Sixteen bars, a chord each. */
  chords: string;
  /** The melody, bar by bar: notes and how many sixteenths they last. */
  tune: string;
  /** Who has the melody, and how many semitones up. The next ones take over each time round. */
  leads: readonly (readonly (readonly [Who, number])[])[];
  rows: readonly Row[];
  /** A bar of sixteenths each: X loud, x less so, o soft. */
  drums: Partial<Record<Hit, string>>;
  /** What the drums do instead in every eighth bar. */
  fill?: Partial<Record<Hit, string>>;
}

export interface Score {
  /** The note endings are built on. */
  key: number;
  calm: Piece;
  battle: Piece;
}

const ALL = -1;
const NEXT = -2;
/** Up and down through the chord in eighths. */
const ROLL = [[0, 0], [2, 1], [4, 2], [6, 1], [8, 0], [10, 1], [12, 2], [14, 1]] as const;
/** Three, three, two: what makes a bar run. */
const PUSH = [[0, 0], [3, 0], [6, 0], [8, 0], [11, 0], [14, 2]] as const;
const HOLD = [[0, ALL]] as const;

export const SCORES: Record<SetId, Score> = {
  // Home. A piano in an empty hall, as at the end of the film; the battle is the film's charge.
  studio: {
    key: 53,
    calm: {
      level: 1.05, bpm: 92, swing: 0.1,
      chords: 'F Dm7 Gm7 C7 F Am Bb C Bb C Am Dm Gm7 Bb Csus C7',
      tune: `D5:4 C5:2 A4:10 | Bb4:4 A4:2 F4:10 | G4:4 A4:2 Bb4:6 D5:4 | C5:12 -:4 | D5:4 C5:2 F5:10 | E5:4 C5:2 A4:10 | Bb4:4 C5:2 D5:6 F5:4 | E5:6 D5:2 C5:8 |
        F5:6 D5:2 Bb4:8 | G5:6 E5:2 C5:8 | A5:4 G5:2 E5:10 | F5:4 E5:2 D5:10 | Bb4:4 C5:2 D5:6 G5:4 | F5:6 D5:2 F5:8 | G5:8 F5:4 D5:4 | E5:4 D5:2 C5:6 -:4`,
      leads: [[['piano', 0]], [['flute', 0]], [['strings', 0]], [['flute', 0], ['glass', 12]]],
      rows: [
        { who: 'piano', part: 'keys', gain: 0.085, long: 5, on: ROLL },
        { who: 'harp', part: 'keys', gain: 0.06, long: 8, up: 12, from: 8, on: [[0, 0], [2, 1], [4, 2], [6, 3], [8, 4], [10, 3]] },
        { who: 'strings', part: 'pad', gain: 0.115, long: 16, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.24, long: 7, low: true, on: [[0, 0], [8, 2], [14, 4]] },
      ],
      drums: { kick: 'x.......o.......', brush: '....x.......x...', winder: '..o...o...o...o.' },
    },
    battle: {
      level: 0.75, bpm: 126, swing: 0,
      chords: 'Dm Dm Bb C Dm F C A Gm Dm Bb F Gm Bb A7 A7',
      tune: `D5:6 C5:2 A4:8 | D5:6 E5:2 F5:8 | F5:6 E5:2 D5:8 | E5:6 D5:2 C5:8 | D5:6 C5:2 A4:8 | C5:6 Bb4:2 A4:8 | G4:4 C5:4 E5:4 G5:4 | C#5:8 E5:8 |
        D5:4 C5:2 Bb4:10 | A4:4 D5:2 F5:10 | F5:4 D5:2 Bb4:6 D5:4 | C5:12 A4:4 | Bb4:4 C5:4 D5:4 G5:4 | F5:6 D5:2 Bb4:8 | A4:4 C#5:4 E5:4 G5:4 | A5:8 E5:4 C#5:4`,
      leads: [[['horns', 0]], [['trumpet', 0], ['horns', -12]], [['strings', 0], ['horns', 0]]],
      rows: [
        { who: 'short', part: 'pulse', gain: 0.204, long: 2, low: true, up: 12, on: [[0, 0], [2, 0], [3, 0], [4, 2], [6, 0], [8, 0], [10, 0], [11, 0], [12, 2], [14, 4]] },
        { who: 'short', part: 'pulse', gain: 0.12, long: 2, from: 4, on: [[0, 0], [3, 1], [6, 2], [8, 0], [11, 1], [14, 2]] },
        { who: 'strings', part: 'pad', gain: 0.103, long: 16, on: HOLD },
        { who: 'choir', part: 'pad', gain: 0.115, long: 16, from: 8, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.22, long: 3, low: true, on: PUSH },
        { who: 'timp', part: 'drums', gain: 0.3, long: 8, low: true, every: 4, on: [[0, 0]] },
      ],
      drums: { taiko: 'X..x..x.X..x..xo', shutter: '....x.......x...', winder: 'x.o.x.o.x.o.x.o.' },
      fill: { taiko: 'X..x..x.X.X.XxXx', shutter: '....x.......x.xx', winder: 'x.o.x.o.x.o.x.o.' },
    },
  },
  // Rain on the asphalt, a muted trumpet and a bass that never stops walking. The battle is a chase across town.
  street: {
    key: 62,
    calm: {
      level: 0.78, bpm: 112, swing: 0.34,
      chords: 'Dm9 G13 Dm9 G13 Gm7 C9 Fmaj7 Bbmaj7 Em7b5 A7 Dm9 G13 Bb7 A7 Dm9 A7',
      tune: `-:2 D5:4 C5:2 A4:8 | -:2 B4:4 A4:2 F4:8 | -:2 D5:4 C5:2 A4:4 C5:4 | D5:6 -:2 F5:2 E5:2 D5:4 | -:2 D5:4 C5:2 Bb4:8 | -:2 Bb4:2 C5:2 D5:2 E5:8 | E5:2 C5:2 A4:8 -:4 | -:4 A4:2 C5:2 D5:8 |
        E5:6 D5:2 Bb4:8 | C#5:6 E5:2 G5:4 E5:4 | F5:6 E5:2 D5:4 A4:4 | B4:8 -:8 | D5:4 F5:2 Ab5:6 F5:4 | G5:4 E5:2 C#5:6 A4:4 | D5:12 -:4 | -:16`,
      leads: [[['trumpet', 0]], [['marimba', 0], ['glass', 0]], [['piano', 0]], [['flute', 0]]],
      rows: [
        { who: 'piano', part: 'keys', gain: 0.095, long: 3, on: [[3, ALL], [10, ALL]] },
        { who: 'strings', part: 'pad', gain: 0.069, long: 16, from: 8, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.3, long: 4, low: true, on: [[0, 0], [4, 1], [8, 2], [12, NEXT]] },
      ],
      drums: { kick: 'o.........o.....', brush: '....x.......x..o', winder: 'x...x..ox...x..o' },
    },
    battle: {
      level: 0.81, bpm: 136, swing: 0.16,
      chords: 'Dm Dm Gm Dm Bb Bb A A Dm Dm Gm Dm Bb A Dm A7',
      tune: `D5:3 C5:3 A4:6 -:4 | D5:3 F5:3 D5:6 -:4 | Bb4:3 D5:3 G5:6 Bb4:4 | D5:8 -:8 | F5:3 D5:3 Bb4:6 D5:4 | F5:3 G5:3 F5:10 | E5:3 C#5:3 A4:6 C#5:4 | E5:6 A5:6 E5:4 |
        A5:3 G5:3 F5:6 D5:4 | F5:3 E5:3 D5:6 -:4 | D5:3 C5:3 Bb4:6 D5:4 | A4:8 D5:8 | F5:6 D5:6 Bb4:4 | C#5:6 E5:6 A5:4 | F5:6 E5:2 D5:8 | C#5:8 -:8`,
      leads: [[['trumpet', 0]], [['horns', 0]], [['trumpet', 0], ['strings', 0]]],
      rows: [
        { who: 'piano', part: 'pulse', gain: 0.156, long: 2, low: true, up: 12, on: [[0, 0], [3, 0], [6, 2], [8, 0], [11, 4], [14, 2]] },
        { who: 'short', part: 'pulse', gain: 0.12, long: 2, on: [[2, 0], [6, 1], [10, 2], [14, 1]] },
        { who: 'horns', part: 'keys', gain: 0.11, long: 2, from: 4, every: 2, on: [[6, ALL], [14, ALL]] },
        { who: 'strings', part: 'pad', gain: 0.081, long: 16, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.26, long: 2, low: true, on: [[0, 0], [2, 0], [4, 1], [6, 1], [8, 2], [10, 2], [12, 4], [14, NEXT]] },
      ],
      drums: { kick: 'X.....x.X.....x.', shutter: '....X.......X..o', winder: 'x.xox.xox.xox.xo', high: 'o..o..x...o.x.x.' },
      fill: { kick: 'X.....x.X.....x.', shutter: '....X.......X.xx', low: 'x..x..x...x.x.X.', high: '..x..x..x...x.xx' },
    },
  },
  // A small guitar on the off-beat and a marimba with sand in it. In battle the guitar goes surfing.
  beach: {
    key: 55,
    calm: {
      level: 1.26, bpm: 104, swing: 0.08,
      chords: 'G Em C D G Em Am D C D Bm Em Am C D D7',
      tune: `E5:3 D5:3 B4:6 -:4 | E5:3 D5:3 B4:4 G4:6 | C5:3 B4:3 G4:6 C5:4 | D5:8 F#5:4 D5:4 | E5:3 D5:3 G5:6 -:4 | G5:3 F#5:3 E5:6 B4:4 | C5:3 D5:3 E5:6 C5:4 | D5:12 -:4 |
        E5:3 G5:3 E5:6 C5:4 | F#5:3 A5:3 F#5:6 D5:4 | D5:3 F#5:3 D5:6 B4:4 | E5:3 D5:3 B4:10 | A4:3 C5:3 E5:6 A5:4 | G5:3 E5:3 C5:6 E5:4 | F#5:6 E5:2 D5:8 | A4:4 C5:4 D5:4 -:4`,
      leads: [[['marimba', 0]], [['flute', 0]], [['twang', 0]], [['marimba', 0], ['flute', 12]]],
      rows: [
        { who: 'twang', part: 'keys', gain: 0.085, long: 2, on: [[2, ALL], [6, ALL], [10, ALL], [14, ALL]] },
        { who: 'harp', part: 'keys', gain: 0.06, long: 6, up: 12, from: 8, on: [[0, 0], [3, 1], [6, 2], [8, 3], [11, 2], [14, 1]] },
        { who: 'strings', part: 'pad', gain: 0.057, long: 16, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.28, long: 4, low: true, on: [[0, 0], [6, 2], [8, 0], [12, 2]] },
      ],
      drums: { kick: 'x.......x.......', shaker: 'xoxoxoxoxoxoxoxo', clave: 'x..x..x...x.x...', high: '......o.......oo' },
    },
    battle: {
      level: 1.1, bpm: 130, swing: 0,
      chords: 'Em Em C D Em G D B Am Em C G Am C B7 B7',
      tune: `E5:3 D5:3 B4:6 G4:4 | E5:3 F#5:3 G5:6 E5:4 | G5:3 E5:3 C5:6 E5:4 | F#5:3 D5:3 A4:6 D5:4 | E5:3 D5:3 B4:10 | D5:3 B4:3 G4:6 B4:4 | A4:3 D5:3 F#5:6 A5:4 | F#5:8 D#5:8 |
        E5:3 C5:3 A4:6 C5:4 | B4:3 E5:3 G5:6 E5:4 | G5:3 E5:3 C5:6 G4:4 | B4:3 D5:3 G5:10 | A5:3 G5:3 E5:6 C5:4 | G5:3 E5:3 C5:10 | B4:4 D#5:4 F#5:4 A5:4 | B5:8 F#5:4 D#5:4`,
      leads: [[['twang', 0]], [['trumpet', 0], ['twang', 0]], [['twang', 0], ['strings', 0]]],
      rows: [
        { who: 'twang', part: 'pulse', gain: 0.12, long: 2, low: true, up: 12, on: [[0, 0], [2, 0], [4, 0], [6, 2], [8, 0], [10, 0], [12, 4], [14, 2]] },
        { who: 'short', part: 'pulse', gain: 0.108, long: 2, from: 8, on: [[0, 0], [3, 1], [6, 2], [8, 0], [11, 1], [14, 2]] },
        { who: 'organ', part: 'pad', gain: 0.081, long: 2, on: [[2, ALL], [6, ALL], [10, ALL], [14, ALL]] },
        { who: 'strings', part: 'pad', gain: 0.081, long: 16, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.26, long: 3, low: true, on: PUSH },
      ],
      drums: { kick: 'X.....x.X.x.....', shutter: '....X.xx....X...', winder: 'x.x.x.x.x.x.x.x.', low: 'x..o....x..o....' },
      fill: { kick: 'X...X...X...X...', low: '........xxx.x.x.', high: 'xxx.x.x.....x.xx', shutter: '....X.......X.X.' },
    },
  },
  // Glass, voices and a great deal of nothing. The battle has an organ in it, because there is room for one.
  moon: {
    key: 52,
    calm: {
      level: 0.85, bpm: 72, swing: 0,
      chords: 'E E F#/E F#/E C#m C#m A B E E G#m7 A F#m A B B',
      tune: `C#5:6 B4:2 G#4:8 | -:16 | A#4:6 G#4:2 F#4:8 | C#5:12 -:4 | E5:8 C#5:8 | G#4:12 -:4 | A4:4 B4:4 C#5:8 | D#5:12 -:4 |
        C#5:6 B4:2 E5:8 | G#5:12 -:4 | F#5:6 D#5:2 B4:8 | E5:6 C#5:2 A4:8 | A4:4 C#5:4 F#5:8 | E5:8 C#5:8 | D#5:8 F#5:8 | B4:12 -:4`,
      leads: [[['flute', 0]], [['choir', 0]], [['glass', 12]], [['strings', 0]]],
      rows: [
        { who: 'glass', part: 'keys', gain: 0.13, long: 9, up: 12, on: [[0, 0], [3, 1], [6, 2], [10, 3], [13, 2]] },
        { who: 'choir', part: 'pad', gain: 0.103, long: 16, on: HOLD },
        { who: 'strings', part: 'pad', gain: 0.081, long: 16, from: 8, up: 12, on: HOLD },
        { who: 'strings', part: 'bass', gain: 0.14, long: 16, low: true, on: [[0, 0]] },
      ],
      drums: { taiko: 'o...............', winder: '....o.........o.' },
    },
    battle: {
      level: 0.84, bpm: 120, swing: 0,
      chords: 'C#m C#m A B C#m E B G# F#m C#m A E F#m A G# G#7',
      tune: `C#5:6 B4:2 G#4:8 | G#4:8 C#5:8 | E5:8 C#5:4 A4:4 | D#5:12 F#5:4 | G#5:8 E5:4 C#5:4 | B4:8 E5:8 | D#5:8 B4:8 | C5:8 D#5:8 |
        C#5:8 A4:4 F#4:4 | G#4:8 C#5:8 | C#5:8 E5:8 | G#5:8 E5:8 | A5:8 F#5:4 C#5:4 | E5:8 C#5:8 | D#5:8 C5:8 | G#4:8 D#5:8`,
      leads: [[['horns', 0]], [['choir', 0], ['horns', -12]], [['trumpet', 0], ['choir', 0]]],
      rows: [
        { who: 'organ', part: 'pulse', gain: 0.084, long: 2, up: 12, on: [[0, 0], [2, 1], [4, 2], [6, 3], [8, 2], [10, 1], [12, 0], [14, 1]] },
        { who: 'short', part: 'pulse', gain: 0.204, long: 2, low: true, up: 12, on: PUSH },
        { who: 'organ', part: 'pad', gain: 0.069, long: 16, from: 8, on: HOLD },
        { who: 'choir', part: 'pad', gain: 0.103, long: 16, on: HOLD },
        { who: 'strings', part: 'bass', gain: 0.15, long: 16, low: true, on: [[0, 0]] },
        { who: 'timp', part: 'drums', gain: 0.3, long: 8, low: true, every: 2, on: [[0, 0], [14, 0]] },
      ],
      drums: { taiko: 'X.....x.X.....xo', shutter: '........x.......', tick: 'x...x...x...x...' },
      fill: { taiko: 'X.....x.X.x.XxXx', shutter: '........x...x.x.', tick: 'x...x...x...x...' },
    },
  },
  // Behind the stage, somebody is still tuning. Then the doors open.
  concert: {
    key: 52,
    calm: {
      level: 1.03, bpm: 132, swing: 0,
      chords: 'Em Em C D Em Em C D G D Am C G D C B',
      tune: `E5:4 D5:2 B4:6 -:4 | -:4 G4:2 A4:2 B4:8 | C5:4 B4:2 G4:6 -:4 | A4:6 D5:2 F#5:8 | E5:4 D5:2 B4:6 -:4 | G5:4 F#5:2 E5:10 | E5:4 D5:2 C5:6 G4:4 | A4:12 -:4 |
        B4:4 D5:2 G5:10 | F#5:4 E5:2 D5:10 | C5:4 E5:2 A5:6 E5:4 | G5:12 -:4 | D5:4 B4:2 D5:6 G5:4 | A5:4 F#5:2 D5:10 | E5:4 D5:2 C5:6 E5:4 | D#5:8 F#5:8`,
      leads: [[['organ', 0]], [['twang', 0]], [['lead', 0]]],
      rows: [
        { who: 'twang', part: 'keys', gain: 0.075, long: 5, on: ROLL },
        { who: 'organ', part: 'pad', gain: 0.051, long: 16, from: 4, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.26, long: 5, low: true, on: [[0, 0], [6, 0], [8, 0], [14, 2]] },
      ],
      drums: { kick: 'x.....x.x.......', brush: '....x.......x...', winder: 'x.o.x.o.x.o.x.o.' },
    },
    battle: {
      level: 0.9, bpm: 132, swing: 0,
      chords: 'Em C G D Em C G D Am Em C D Am C B B7',
      tune: `E5:6 D5:2 B4:4 D5:4 | E5:6 D5:2 C5:4 G4:4 | B4:3 D5:3 G5:6 D5:4 | F#5:6 E5:2 D5:8 | G5:6 F#5:2 E5:4 B4:4 | E5:3 G5:3 E5:6 C5:4 | D5:6 B4:2 G4:8 | A4:4 D5:4 F#5:4 A5:4 |
        C5:3 E5:3 A5:6 E5:4 | G5:3 E5:3 B4:6 E5:4 | G5:6 E5:2 C5:8 | F#5:6 A5:2 F#5:8 | A5:6 E5:2 C5:8 | G5:6 E5:2 G5:8 | F#5:6 D#5:2 B4:8 | B4:4 D#5:4 F#5:4 B5:4`,
      leads: [[['lead', 0]], [['lead', 0], ['trumpet', 0]], [['organ', 0], ['lead', -12]]],
      rows: [
        { who: 'power', part: 'pulse', gain: 0.22, long: 3, low: true, up: 12, on: [[0, 0], [3, 0], [6, 0], [8, 0], [11, 0], [14, 0]] },
        { who: 'organ', part: 'pad', gain: 0.069, long: 16, on: HOLD },
        { who: 'short', part: 'pulse', gain: 0.108, long: 2, from: 8, up: 12, on: ROLL },
        { who: 'bass', part: 'bass', gain: 0.25, long: 2, low: true, on: [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0], [12, 0], [14, 2]] },
      ],
      drums: { kick: 'X.....x.X.x.....', shutter: '....X.......X...', winder: 'x.o.x.o.x.o.x.o.' },
      fill: { kick: 'X...X...X...X...', shutter: '....X.......X.XX', high: 'xx..x...........', low: '......xx..xx.x..' },
    },
  },
  // Marimba in threes against drums in fours, with a flute above the grass. The battle is a hunt, with everyone singing.
  safari: {
    key: 58,
    calm: {
      level: 0.82, bpm: 112, swing: 0.08,
      chords: 'Bb Bb Eb F Bb Gm Eb F Eb Bb Cm F Eb Eb F F7',
      tune: `G5:3 F5:3 D5:6 -:4 | Bb4:3 C5:3 D5:10 | Eb5:3 D5:3 Bb4:6 -:4 | C5:6 D5:2 C5:8 | G5:3 F5:3 Bb5:6 F5:4 | G5:3 F5:3 D5:10 | G5:3 Eb5:3 Bb4:6 Eb5:4 | F5:12 -:4 |
        Bb4:3 Eb5:3 G5:10 | F5:3 D5:3 Bb4:10 | G5:3 Eb5:3 C5:6 Eb5:4 | F5:3 C5:3 A4:10 | G5:3 Bb5:3 G5:6 Eb5:4 | G5:3 F5:3 Eb5:10 | A5:3 F5:3 C5:6 F5:4 | C5:4 Eb5:4 F5:4 -:4`,
      leads: [[['flute', 0]], [['choir', 0]], [['flute', 0], ['marimba', 0]], [['harp', 0], ['glass', 0]]],
      rows: [
        { who: 'marimba', part: 'keys', gain: 0.11, long: 3, on: [[0, 0], [3, 1], [6, 2], [8, 0], [11, 2], [14, 1]] },
        { who: 'harp', part: 'keys', gain: 0.055, long: 4, on: [[2, 3], [5, 4], [10, 3], [13, 4]] },
        { who: 'choir', part: 'pad', gain: 0.069, long: 16, from: 8, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.27, long: 3, low: true, on: [[0, 0], [3, 2], [8, 0], [11, 4], [14, 2]] },
      ],
      drums: { low: 'x..o..x...x.....', high: '..x..x..x...x.x.', shaker: 'xoxoxoxoxoxoxoxo', taiko: 'o...............' },
    },
    battle: {
      level: 0.85, bpm: 126, swing: 0,
      chords: 'Gm Gm Eb F Gm Bb F D Cm Gm Eb Bb Cm Eb D D7',
      tune: `G5:3 F5:3 D5:6 -:4 | Bb4:3 D5:3 G5:6 -:4 | G5:3 Eb5:3 Bb4:6 Eb5:4 | F5:3 C5:3 A4:6 C5:4 | D5:3 F5:3 G5:6 D5:4 | F5:3 D5:3 Bb4:6 D5:4 | C5:3 F5:3 A5:6 F5:4 | F#5:8 D5:8 |
        Eb5:3 C5:3 G4:6 C5:4 | D5:3 Bb4:3 G4:6 Bb4:4 | Eb5:3 G5:3 Eb5:6 Bb4:4 | D5:3 F5:3 Bb5:6 F5:4 | G5:3 Eb5:3 C5:6 Eb5:4 | G5:6 Bb5:6 G5:4 | A5:3 F#5:3 D5:6 F#5:4 | D5:4 F#5:4 A5:4 -:4`,
      leads: [[['choir', 0], ['horns', -12]], [['horns', 0]], [['flute', 12], ['choir', 0]]],
      rows: [
        { who: 'marimba', part: 'pulse', gain: 0.144, long: 2, on: [[0, 0], [3, 1], [6, 2], [8, 0], [10, 1], [11, 2], [14, 1]] },
        { who: 'short', part: 'pulse', gain: 0.192, long: 2, low: true, up: 12, on: PUSH },
        { who: 'strings', part: 'pad', gain: 0.081, long: 16, on: HOLD },
        { who: 'bass', part: 'bass', gain: 0.24, long: 3, low: true, on: PUSH },
        { who: 'timp', part: 'drums', gain: 0.28, long: 8, low: true, every: 4, on: [[0, 0], [6, 0]] },
      ],
      drums: { taiko: 'X..x..X...x.x...', low: 'x..x..x.x..x..x.', high: '..x..x..x.x..x.x', shaker: 'xoxoxoxoxoxoxoxo' },
      fill: { taiko: 'X..X..X.X.X.XXXX', low: 'x..x..x.x.x.x.x.', high: '.x..x..x.x.x.x.x', shaker: 'xoxoxoxoxoxoxoxo' },
    },
  },
};

// ------------------------------------------------------------ reading it

export const BARS = 16;
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const sharp = (s: string) => (s === '#' ? 1 : s === 'b' ? -1 : 0);
/** What a chord is made of, in semitones above its root. The last three are what it is known by, if there are more than that. */
const KINDS: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], sus: [0, 5, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m7b5: [0, 3, 6, 10], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], 13: [0, 4, 7, 10, 21],
};

export interface Chord {
  /** Root, third, fifth, seventh and octave in the bass. */
  low: number[];
  /** The rest of it, close together around middle C, from the bottom up. */
  high: number[];
  /** Every note in it, whatever the octave. */
  names: Set<number>;
}

/** Bass notes go from E, the lowest string of a bass, to the D sharp above. */
const deep = (name: number) => 28 + ((((name - 28) % 12) + 12) % 12);

export function chordOf(name: string): Chord {
  const [, letter, bend, kind, over, overBend] = /^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G])([#b]?))?$/.exec(name)!;
  const root = NAMES[letter] + sharp(bend);
  const made = KINDS[kind];
  const bottom = deep(over ? NAMES[over] + sharp(overBend) : root);
  // With four notes or more, the root is left to the bass.
  const high = (made.length > 3 ? made.slice(1) : made).map((n) => 55 + ((((root + n - 55) % 12) + 12) % 12)).sort((a, b) => a - b);
  // Two neighbours rub against each other. With one of them an octave down they shine instead.
  for (let i = high.length - 1; i > 0; i--) if (high[i] - high[i - 1] === 1) high.unshift(high.splice(i, 1)[0] - 12);
  return {
    low: over ? [bottom, bottom, bottom, bottom, bottom + 12] : [bottom, bottom + made[1], bottom + made[2], bottom + (made[3] ?? 12), bottom + 12],
    high, names: new Set([...made.map((n) => (root + n) % 12), bottom % 12]),
  };
}

/** One note of the melody: the sixteenth it starts on, the note, and how many sixteenths it lasts. */
export type Sung = readonly [step: number, midi: number, long: number];

/** The melody of one bar. */
export function phrase(bar: number, { tune }: Piece): Sung[] {
  let at = 0;
  const out: Sung[] = [];
  for (const [, letter, bend, octave, long] of tune.split('|')[bar].matchAll(/(?:([A-G])([#b]?)(\d)|-):(\d+)/g)) {
    if (letter) out.push([at, NAMES[letter] + sharp(bend) + 12 * (Number(octave) + 1), Number(long)]);
    at += Number(long);
  }
  return out;
}

/** Something to be played: in which sixteenth of the bar, by whom, which note (0 for what is hit), for how many sixteenths, how loud, and as which part. */
export interface Played {
  step: number;
  who: Who | Hit;
  midi: number;
  long: number;
  gain: number;
  part: Part;
}

const LOUD: Record<string, number> = { X: 1, x: 0.62, o: 0.34 };
/** How much louder somebody has to play to be heard above the others as well as a piano is. */
const FRONT: Partial<Record<Who, number>> = { flute: 0.76, strings: 1.35, trumpet: 0.95, horns: 1.2, choir: 1.35, marimba: 1.15, twang: 1.25, organ: 1.3, lead: 0.95 };

/** Everything the band does in one bar, the `turn`th time round. */
export function barOf(piece: Piece, bar: number, turn: number): Played[] {
  const names = piece.chords.split(' ');
  const chord = chordOf(names[bar]);
  const next = chordOf(names[(bar + 1) % BARS]).low[0];
  const out: Played[] = [];
  const leads = piece.leads[turn % piece.leads.length];
  for (const [who, up] of leads) for (const [step, midi, long] of phrase(bar, piece)) out.push({ step, who, midi: midi + up, long, gain: (0.3 * (FRONT[who] ?? 1)) / Math.sqrt(leads.length), part: 'tune' });
  for (const { who, part, gain, long, on, low, up = 0, from = 0, every = 1 } of piece.rows) {
    if (bar < from || bar % every) continue;
    const notes = low ? chord.low : chord.high;
    for (const [step, n] of on) {
      const play = n === ALL ? notes : [n === NEXT ? next + (next > chord.low[0] ? -1 : 1) : notes[n % notes.length] + (low ? 0 : 12 * Math.floor(n / notes.length))];
      // The first of the bar carries it.
      for (const midi of play) out.push({ step, who, midi: midi + up, long, gain: gain * (step % 8 ? 0.86 : 1), part });
    }
  }
  const beat = piece.fill && bar % 8 === 7 ? piece.fill : piece.drums;
  for (const [who, steps] of Object.entries(beat) as [Hit, string][]) for (let step = 0; step < 16; step++) if (steps[step] !== '.') out.push({ step, who, midi: 0, long: 0, gain: 0.42 * LOUD[steps[step]], part: 'drums' });
  if (piece.fill && bar % 8 === 0) out.push({ step: 0, who: 'crash', midi: 0, long: 0, gain: 0.4, part: 'drums' });
  // When it is nearly over: a clock, and a heart.
  for (const step of [0, 4, 8, 12]) out.push({ step, who: 'tick', midi: 0, long: 0, gain: step % 8 ? 0.3 : 0.45, part: 'tick' });
  for (const step of [0, 3]) out.push({ step, who: 'taiko', midi: 0, long: 0, gain: step ? 0.22 : 0.32, part: 'tick' });
  return out;
}

export type Ending = 'won' | 'lost' | 'draw' | 'boss' | 'down' | 'run';
/** One note of an ending: when, how high above the key note, for how long, and who plays it. */
export type Note = readonly [at: number, up: number, long: number, who: 'brass' | 'bell' | 'low' | 'hit'];

const stab = (at: number, notes: readonly number[], long: number): Note[] => notes.map((n) => [at, n, long, 'brass']);

/** What to play when something is over, in the key of whatever was playing. */
export const ENDINGS: Record<Ending, readonly Note[]> = {
  // Four, five, one, and a flourish on top.
  won: [...stab(0, [5, 9, 12], 0.2), ...stab(0.24, [7, 11, 14], 0.2), ...stab(0.5, [12, 16, 19], 0.95), [0, 5, 0.3, 'low'], [0.24, 7, 0.3, 'low'], [0.5, 0, 1.1, 'low'],
    [0.5, 0, 0.3, 'hit'], [0.62, 24, 0.5, 'bell'], [0.74, 28, 0.5, 'bell'], [0.86, 31, 0.9, 'bell']],
  // Down the stairs, and one step too far.
  lost: [[0, 15, 0.26, 'brass'], [0.24, 12, 0.26, 'brass'], [0.48, 8, 0.26, 'brass'], ...stab(0.76, [0, 3, 6], 1.1), [0.76, 0, 1.2, 'low'], [0.76, 0, 0.3, 'hit']],
  draw: [...stab(0, [0, 7], 0.22), ...stab(0.26, [0, 7], 0.22), ...stab(0.52, [2, 7, 12], 0.8), [0.52, 7, 0.9, 'low']],
  // Two low notes that mean trouble.
  boss: [[0, 0, 0.5, 'low'], [0, 0, 0.4, 'hit'], [0.42, 1, 0.5, 'low'], [0.42, 0, 0.4, 'hit'], [0.84, 0, 0.5, 'low'], [0.84, 0, 0.4, 'hit'], ...stab(1.26, [0, 1, 6, 12], 1.2), [1.26, 0, 1.5, 'low'], [1.26, 0, 0.6, 'hit']],
  // The big one goes down.
  down: [...stab(0, [0, 7, 12], 0.16), ...stab(0.18, [0, 7, 12], 0.16), ...stab(0.36, [0, 7, 12], 0.16), ...stab(0.54, [8, 12, 15], 0.4), ...stab(0.98, [10, 14, 17], 0.4), ...stab(1.42, [12, 16, 19, 24], 1.5),
    [0, 0, 0.3, 'hit'], [0.54, 8, 0.5, 'low'], [0.98, 10, 0.5, 'low'], [1.42, 0, 1.6, 'low'], [1.42, 0, 0.6, 'hit'], ...[24, 28, 31, 36].map((n, i): Note => [1.6 + i * 0.12, n, 0.9, 'bell'])],
  run: [...stab(0, [0, 4, 7], 0.2), ...stab(0.22, [0, 4, 7], 0.12), ...stab(0.36, [0, 4, 7], 0.12), ...stab(0.5, [5, 9, 12], 0.5), ...stab(1.05, [7, 11, 14], 0.5), ...stab(1.6, [9, 12, 16], 0.5), ...stab(2.15, [10, 14, 17], 0.5),
    ...stab(2.7, [12, 16, 19, 24], 2.4), [0, 0, 0.4, 'hit'], [0.5, 5, 0.6, 'low'], [1.05, 7, 0.6, 'low'], [1.6, 9, 0.6, 'low'], [2.15, 10, 0.6, 'low'], [2.7, 0, 2.6, 'low'], [2.7, 0, 0.8, 'hit'],
    ...[24, 28, 31, 36, 40, 43].map((n, i): Note => [2.85 + i * 0.11, n, 1.3, 'bell'])],
};
/** How long an ending goes on, in seconds. */
export const lengthOf = (e: Ending) => Math.max(...ENDINGS[e].map(([at, , long]) => at + long));
