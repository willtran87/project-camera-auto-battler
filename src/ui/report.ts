import type { Combat } from '../sim/combat';

/** What the bars beside a battle can show. */
export type Measure = 'dealt' | 'taken' | 'healed';
export const MEASURES: { id: Measure; name: string }[] = [{ id: 'dealt', name: 'Dealt' }, { id: 'taken', name: 'Taken' }, { id: 'healed', name: 'Healed' }];

export const measures = (now: Measure) => `<div class="measures" role="radiogroup" aria-label="What the bars show">${MEASURES.map((m) => `<button role="radio" aria-checked="${m.id === now}" data-measure="${m.id}" data-key="m-${m.id}">${m.name}</button>`).join('')}</div>`;

/** Both teams' damage, or whatever is being looked at, highest first, as the report shows it. */
export function reportRows(c: Pick<Combat, 'fighters'>, by: Measure = 'dealt') {
  const top = Math.max(1, ...c.fighters.map((f) => f[by]));
  return ([0, 1] as const).map((team) =>
    c.fighters.filter((f) => f.team === team).sort((a, b) => b[by] - a[by])
      .map((f) => ({ f, share: `${(f[by] / top) * 100}%`, total: String(Math.round(f[by])) })));
}

export interface KeptRow {
  id: string;
  star: number;
  team: number;
  dealt: number;
  taken: number;
  healed: number;
  kills: number;
  /** When it was knocked out, in seconds, or null if it was still standing. */
  fell: number | null;
}
/** What is worth keeping of a finished battle: enough to look back at it in the shop. */
export const keepReport = (c: Pick<Combat, 'fighters'>): KeptRow[] =>
  c.fighters.map((f) => ({ id: f.def.id, star: f.star, team: f.team, dealt: Math.round(f.dealt), taken: Math.round(f.taken), healed: Math.round(f.healed), kills: f.kills, fell: f.alive ? null : f.fell }))
    .sort((a, b) => a.team - b.team || b.dealt - a.dealt);

/** The course of a battle: how much health each side had left, and who went down when. */
export interface Story {
  winner: 0 | 1 | null;
  foe: string;
  time: number;
  course: { at: number; left: [number, number] }[];
  falls: { at: number; id: string; team: number; by: string }[];
}
export function keepStory(c: Combat, foe: string): Story {
  const who = new Map(c.fighters.map((f) => [f.uid, f]));
  return {
    winner: c.winner, foe, time: c.time, course: c.course.map((p) => ({ at: p.at, left: [...p.left] })),
    falls: c.falls.map((f) => ({ at: f.at, id: who.get(f.uid)!.def.id, team: who.get(f.uid)!.team, by: who.get(f.by)?.def.id ?? '' })),
  };
}

/** Share of its first health each side has left at every point. */
const shares = (s: Story) => {
  const [a, b] = s.course[0].left.map((n) => Math.max(1, n));
  return s.course.map((p) => ({ at: p.at, left: [p.left[0] / a, p.left[1] / b] as [number, number] }));
};

/**
 * The moment a battle was decided: when the winner took the lead for good or, if they led all the way, when the gap
 * grew the most. With it goes the knockout that had the most to do with it, if there was one close by.
 */
export function turningPoint(s: Story): { at: number; behind: boolean; fall: Story['falls'][number] | null } | null {
  if (s.winner === null || s.course.length < 4) return null;
  const line = shares(s);
  const lead = line.map((p) => p.left[s.winner!] - p.left[1 - s.winner!]);
  let last = -1;
  lead.forEach((n, i) => { if (n < -0.02) last = i; });
  const behind = last >= 0;
  let i = Math.min(line.length - 1, last + 1);
  if (!behind) {
    let best = -1;
    for (let k = 0; k + 3 < lead.length; k++) if (lead[k + 3] - lead[k] > best) [best, i] = [lead[k + 3] - lead[k], k + 2];
  }
  const { at } = line[i];
  const near = s.falls.filter((f) => f.team !== s.winner && Math.abs(f.at - at) < 2.5).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
  return { at: near?.at ?? at, behind, fall: near ?? null };
}
