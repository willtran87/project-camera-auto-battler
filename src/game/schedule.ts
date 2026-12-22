/** What happens in which round. */
import { ASSIGNMENT_ROUNDS } from '../data/choices';
import type { Feature } from '../sim/combat';
import { cellOf } from '../sim/hex';
import { Rng } from '../sim/rng';

/** Rounds that end with something to choose. */
export const KIT_ROUNDS = [1, 3, 6, 9, 12, 15, 18];
export const PERK_ROUNDS = [2, 8, 14];
export const MARKET_ROUNDS = [4, 11, 17];
export const TREASURE_ROUNDS = [7, 16];
export const BOSS_ROUNDS = [10, 20];

export type Wild = 'treasure' | 'boss';
export const wildRound = (round: number): Wild | null =>
  BOSS_ROUNDS.includes(round) ? 'boss' : TREASURE_ROUNDS.includes(round) ? 'treasure' : null;

/** A new roll of paper goes up every three rounds, and from the second one on it comes with an assignment. */
export const newPaper = (round: number) => round > 1 && (round - 1) % ASSIGNMENT_ROUNDS === 0;

/** Marks on the table, the same for everybody, changed with the paper. The first roll is plain. */
export function featuresFor(seed: number, round: number): Feature[] {
  const roll = Math.floor((round - 1) / ASSIGNMENT_ROUNDS);
  if (!roll) return [];
  const r = new Rng((seed ^ Math.imul(roll, 0x9e3779b1)) | 0);
  const out: Feature[] = [];
  const add = (kind: Feature['kind'], cols: number[]) => {
    const cells = cols.flatMap((c) => [0, 1, 2, 3, 4, 5].map((row) => cellOf(c, row))).filter((c) => !out.some((f) => f.cell === c));
    out.push({ kind, cell: r.pick(cells) });
  };
  add('light', [0, 1, 2]);
  add('shade', [2, 3]);
  add('box', [0, 1, 2, 3]);
  if (roll >= 3) add(r.pick(['light', 'shade', 'box'] as const), [0, 1, 2, 3]);
  return out;
}

export interface Coming {
  round: number;
  what: 'kit' | 'perk' | 'market' | Wild | 'assignment';
}
/** The next few things worth waiting for. */
export function comingUp(round: number, limit = 3): Coming[] {
  const out: Coming[] = [];
  for (let r = round; r < round + 12 && out.length < limit; r++) {
    const wild = wildRound(r);
    if (wild) out.push({ round: r, what: wild });
    if (KIT_ROUNDS.includes(r)) out.push({ round: r, what: 'kit' });
    if (PERK_ROUNDS.includes(r)) out.push({ round: r, what: 'perk' });
    if (MARKET_ROUNDS.includes(r)) out.push({ round: r, what: 'market' });
  }
  return out.slice(0, limit);
}
