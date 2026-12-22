/** What happens in which round. */
import type { Feature } from '../sim/combat';
import { cellOf } from '../sim/hex';
import { Rng } from '../sim/rng';

/** Loose film to catch, four bosses, a copy of your own team, and a mob of press. */
export type Boss = 'sinnar' | 'obscura' | 'durzt' | 'panopticam';
export type Wild = 'treasure' | 'double' | 'paparazzi' | Boss;
/** What can be chosen when the road forks. A flea market is followed by an ordinary battle. */
export type Stop = Wild | 'market';
export const BOSSES: Boss[] = ['sinnar', 'obscura', 'durzt', 'panopticam'];
export const isBoss = (w: Wild | Stop | null | undefined): w is Boss => BOSSES.includes(w as Boss);

/** When things happen in a run. Kit, perks and markets come after the round named; the rest is the round itself. */
interface Plan {
  kit: number[];
  perks: number[];
  market: number[];
  wild: Record<number, 'treasure' | 'double' | 'boss' | 'fork'>;
  /** Rounds to a roll of paper. */
  paper: number;
}
export const FULL: Plan = {
  kit: [1, 3, 6, 9, 12, 15, 18], perks: [2, 8, 14], market: [4, 11, 17],
  wild: { 7: 'treasure', 10: 'fork', 13: 'double', 16: 'fork', 20: 'boss' }, paper: 3,
};
/** About half as long. Everything that matters still happens, only sooner. */
export const QUICK: Plan = {
  kit: [1, 2, 4, 6, 8, 10], perks: [1, 4, 7], market: [3, 8],
  wild: { 5: 'fork', 7: 'double', 10: 'boss' }, paper: 2,
};

/** The parts of a run that decide its schedule. */
export interface Course {
  seed: number;
  quick?: boolean;
  /** What was chosen at each fork, by round. */
  route?: Record<number, Stop>;
}
export const planOf = (c: Course): Plan => (c.quick ? QUICK : FULL);
/** How far along a round is, in rounds of a full run. */
export const pace = (c: Course, round: number) => (c.quick ? round * 2 - 1 : round);

/** The bosses in the order this run would bring them out. */
export const bossOrder = (seed: number): Boss[] => new Rng((seed ^ 0x5bd1e995) | 0).shuffle(BOSSES);
const forks = (c: Course) => Object.entries(planOf(c).wild).filter(([, w]) => w === 'fork').map(([r]) => Number(r));
export const isFork = (c: Course, round: number) => planOf(c).wild[round] === 'fork';

/** The three ways on at a fork: always a boss, and two easier ones that differ from fork to fork. */
export function waysOn(c: Course, round: number): Stop[] {
  const at = forks(c).indexOf(round);
  const others: Stop[] = new Rng((c.seed ^ Math.imul(round, 0x9e3779b1)) | 0).shuffle(['market', 'treasure', 'paparazzi']);
  return [bossOrder(c.seed)[Math.max(0, at)], ...others.slice(0, 2)];
}

export function wildRound(c: Course, round: number): Wild | null {
  const w = planOf(c).wild[round];
  if (!w) return null;
  if (w === 'boss') return bossOrder(c.seed)[forks(c).length];
  if (w !== 'fork') return w;
  const way = c.route?.[round] ?? waysOn(c, round)[0];
  return way === 'market' ? null : way;
}
/** A flea market opens once this round is over. */
export const marketAfter = (c: Course, round: number) => planOf(c).market.includes(round) || (isFork(c, round + 1) && c.route?.[round + 1] === 'market');

/** A new roll of paper goes up every few rounds, and from the second one on it comes with an assignment. */
export const newPaper = (c: Course, round: number) => round > 1 && (round - 1) % planOf(c).paper === 0;
export const rollAt = (c: Course, round: number) => Math.floor((round - 1) / planOf(c).paper);

/** Marks on the table, the same for everybody, changed with the paper. The first roll is plain. */
export function featuresFor(c: Course, round: number): Feature[] {
  const roll = rollAt(c, round);
  if (!roll) return [];
  const r = new Rng((c.seed ^ Math.imul(roll, 0x9e3779b1)) | 0);
  const out: Feature[] = [];
  const add = (kind: Feature['kind'], cols: number[]) => {
    const cells = cols.flatMap((col) => [0, 1, 2, 3, 4, 5].map((row) => cellOf(col, row))).filter((x) => !out.some((f) => f.cell === x));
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
  what: 'kit' | 'perk' | 'market' | 'fork' | Wild | 'assignment';
}
/** The next few things worth waiting for. */
export function comingUp(c: Course, round: number, limit = 3): Coming[] {
  const plan = planOf(c);
  const out: Coming[] = [];
  for (let r = round; r < round + 12 && out.length < limit; r++) {
    const wild = isFork(c, r) && !c.route?.[r] ? 'fork' : wildRound(c, r);
    if (wild) out.push({ round: r, what: wild });
    if (plan.kit.includes(r)) out.push({ round: r, what: 'kit' });
    if (plan.perks.includes(r)) out.push({ round: r, what: 'perk' });
    if (marketAfter(c, r)) out.push({ round: r, what: 'market' });
  }
  return out.slice(0, limit);
}
