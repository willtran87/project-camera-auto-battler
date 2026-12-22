export type LookKind = 'finish' | 'strap' | 'sticker' | 'paper';

export interface LookDef {
  id: string;
  kind: LookKind;
  name: string;
  /** Finish or strap colour. */
  colour?: string;
  /** Achievement that unlocks it. Without one it is there from the start. */
  by?: string;
}

/** Purely for show. The first of each kind is how a camera comes out of the box. */
export const LOOKS: LookDef[] = [
  { id: 'finish-none', kind: 'finish', name: 'As made' },
  { id: 'finish-champagne', kind: 'finish', name: 'Champagne', colour: '#ffe3b8', by: 'podium' },
  { id: 'finish-rose', kind: 'finish', name: 'Rose', colour: '#ffb0bf', by: 'pair' },
  { id: 'finish-arctic', kind: 'finish', name: 'Arctic', colour: '#bfe0ff', by: 'streak' },
  { id: 'finish-forest', kind: 'finish', name: 'Forest', colour: '#bfe6b8', by: 'pros' },
  { id: 'finish-gold', kind: 'finish', name: 'Gold edition', colour: '#ffca4a', by: 'manual' },
  { id: 'finish-infrared', kind: 'finish', name: 'Infrared', colour: '#ff6a78', by: 'push5' },

  { id: 'strap-none', kind: 'strap', name: 'No strap' },
  { id: 'strap-red', kind: 'strap', name: 'Red rope', colour: '#d4322c' },
  { id: 'strap-tan', kind: 'strap', name: 'Tan leather', colour: '#b87a45', by: 'first' },
  { id: 'strap-blue', kind: 'strap', name: 'Climbing blue', colour: '#2c6fc4', by: 'boss' },
  { id: 'strap-green', kind: 'strap', name: 'Field green', colour: '#46944a', by: 'daily' },
  { id: 'strap-yellow', kind: 'strap', name: 'Press yellow', colour: '#f7c51e', by: 'daily5' },
  { id: 'strap-violet', kind: 'strap', name: 'Backstage violet', colour: '#7f5fd0', by: 'endless5' },

  { id: 'sticker-none', kind: 'sticker', name: 'No pin' },
  { id: 'sticker_smile', kind: 'sticker', name: 'Smile' },
  { id: 'sticker_heart', kind: 'sticker', name: 'Heart', by: 'friend' },
  { id: 'sticker_bolt', kind: 'sticker', name: 'Bolt', by: 'bighit' },
  { id: 'sticker_star', kind: 'sticker', name: 'Star', by: 'winner' },

  { id: 'paper-studio', kind: 'paper', name: 'Studio colours' },
  { id: 'paper-pastel', kind: 'paper', name: 'Pastels', by: 'star3' },
  { id: 'paper-deep', kind: 'paper', name: 'Deep tones', by: 'cameras' },
  { id: 'paper-grey', kind: 'paper', name: 'Grey card', by: 'safe' },
];
export const LOOK_BY_ID: Record<string, LookDef> = Object.fromEntries(LOOKS.map((l) => [l.id, l]));
const NOUN: Record<LookKind, string> = { finish: 'finish', strap: 'strap', sticker: 'pin', paper: 'paper' };
/** As it reads in a sentence: "champagne finish". */
export const lookPhrase = (l: LookDef) => `${l.name.toLowerCase()} ${NOUN[l.kind]}`;
export const LOOK_KINDS: { id: LookKind; name: string }[] = [
  { id: 'finish', name: 'Finish' }, { id: 'strap', name: 'Strap' }, { id: 'sticker', name: 'Pin' }, { id: 'paper', name: 'Paper' },
];

/** Paper rolls in each set, as [name, colour]. All light enough for the hex marks to show. */
export const PAPER_SETS: Record<string, [string, string][]> = {
  'paper-studio': [['Marigold', '#eeb03c'], ['Lagoon', '#57a9a3'], ['Coral', '#e27a63'], ['Lilac', '#9a90cf'], ['Moss', '#8ba65a'], ['Cobalt', '#4f7fc4'], ['Blush', '#e39ab0']],
  'paper-pastel': [['Butter', '#f3dc9a'], ['Mint', '#b4dcc6'], ['Peach', '#f2c0a5'], ['Haze', '#c5c3e6'], ['Sky', '#b1d2ea'], ['Petal', '#efc3d2']],
  'paper-deep': [['Rust', '#b4552f'], ['Bottle', '#3f7a62'], ['Plum', '#7d4f82'], ['Ink', '#3f5f94'], ['Mustard', '#b98a26']],
  'paper-grey': [['Eighteen per cent', '#9a9a98'], ['Warm grey', '#aca296'], ['Cool grey', '#93a0a9']],
};
