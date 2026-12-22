import type { Combat } from '../sim/combat';

/** Both teams' damage, highest first, as the report shows it. */
export function reportRows(c: Pick<Combat, 'fighters'>) {
  const top = Math.max(1, ...c.fighters.map((f) => f.dealt));
  return ([0, 1] as const).map((team) =>
    c.fighters.filter((f) => f.team === team).sort((a, b) => b.dealt - a.dealt)
      .map((f) => ({ f, share: `${(f.dealt / top) * 100}%`, total: String(Math.round(f.dealt)) })));
}

export interface KeptRow {
  id: string;
  team: number;
  dealt: number;
  taken: number;
  healed: number;
}
/** What is worth keeping of a finished battle: enough to look back at it in the shop. */
export const keepReport = (c: Pick<Combat, 'fighters'>): KeptRow[] =>
  c.fighters.map((f) => ({ id: f.def.id, team: f.team, dealt: Math.round(f.dealt), taken: Math.round(f.taken), healed: Math.round(f.healed) }))
    .sort((a, b) => a.team - b.team || b.dealt - a.dealt);
