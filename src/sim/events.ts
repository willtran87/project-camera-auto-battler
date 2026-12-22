export type DamageKind = 'shot' | 'flash' | 'true';

export type FxEvent = (
  | { t: 'fx'; kind: 'splash' | 'blast'; cell: number; radius: number }
  | { t: 'fx'; kind: 'zone'; cell: number; radius: number; dur: number }
  | { t: 'fx'; kind: 'shot' | 'bolt' | 'print'; from: number; to: number; dur: number }
  | { t: 'fx'; kind: 'beam' | 'wave'; from: number; cell: number; dur: number }
  | { t: 'fx'; kind: 'ring'; from: number; radius: number }
  /** The caster jumps on a cell and back. */
  | { t: 'fx'; kind: 'dive'; from: number; cell: number; dur: number }
  /** Something large lands on a cell. */
  | { t: 'fx'; kind: 'drop'; cell: number; dur: number }
  /** Someone is fenced off. */
  | { t: 'fx'; kind: 'fence'; to: number; dur: number }
  /** Something is about to happen on a cell. */
  | { t: 'fx'; kind: 'aim'; cell: number; dur: number }
  | { t: 'fx'; kind: 'cut' }
) & {
  /** Whose ability it belongs to. */
  by?: number;
};

export type CombatEvent =
  | { t: 'move' | 'leap'; uid: number; from: number; to: number; dur: number }
  | { t: 'attack'; uid: number; target: number; ranged: boolean; windup: number; travel: number }
  | { t: 'damage'; uid: number; src: number; amount: number; kind: DamageKind; crit: boolean; source: 'attack' | 'ability' | 'other' }
  | { t: 'heal'; uid: number; amount: number }
  | { t: 'shield'; uid: number; amount: number; dur: number }
  | { t: 'dodge'; uid: number }
  | { t: 'cast'; uid: number; target: number }
  | { t: 'stun'; uid: number; dur: number; floating: boolean }
  | { t: 'death'; uid: number; src: number }
  /** Knocked out, but not for good. */
  | { t: 'save'; uid: number }
  /** Becomes this many times as strong, and as large as that calls for. */
  | { t: 'grow'; uid: number; by: number }
  /** The bass drops: everyone is faster for a moment. */
  | { t: 'beat' }
  /** From now on everything hits harder and harder. */
  | { t: 'overtime' }
  | { t: 'end'; winner: 0 | 1 | null }
  | FxEvent;
