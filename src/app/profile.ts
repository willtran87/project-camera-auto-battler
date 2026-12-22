import { ACHIEVEMENTS } from '../data/achievements';
import type { AchievementDef } from '../data/achievements';
import { LOOKS, LOOK_BY_ID } from '../data/looks';
import type { Looks } from '../render/gear';
import { MASTERY, levelOf, pointsOf } from '../data/mastery';
import type { Tally } from '../data/mastery';
import { UNIT_BY_ID } from '../data/units';
import { twistOfWeek } from '../data/twists';
import { boardUnits } from '../game/state';
import type { Game, Mode } from '../game/state';
import { get, put } from './store';

export interface RunRecord {
  /** Date and time it ended, in milliseconds. */
  at: number;
  mode: Mode;
  push: number;
  place: number;
  round: number;
  wave: number;
  /** Id of the camera that dealt the most damage. */
  star: string | null;
  daily: string | null;
  /** Since the third round of additions, so older runs don't have these. */
  quick?: boolean;
  twist?: string | null;
  /** Battles won and lost. */
  won?: number;
  lost?: number;
  /** Who stood on the table at the end, as [id, stars]. */
  team?: [string, number][];
}

/** Everything that lasts from one run to the next. */
export interface Profile {
  version: 1;
  runs: RunRecord[];
  battles: number;
  bosses: number;
  /** Which bosses have ever been beaten. */
  giants: string[];
  /** Achievement id to the time it was earned. */
  earned: Record<string, number>;
  /** Secret pairs found, combined kit made, cameras fielded. */
  pairs: string[];
  pro: string[];
  fielded: string[];
  /** Battles against each regular, as [won, lost]. */
  rivals: Record<string, [number, number]>;
  nemesisBeaten: boolean;
  /** Best place in each daily shoot, by date. */
  daily: Record<string, number>;
  wave: number;
  /** Highest Manual tier unlocked. */
  push: number;
  looks: Looks;
  /** How well you know each camera. */
  mastery: Record<string, Tally>;
  /** Best place in each weekly special, by week number. */
  weeks: Record<string, number>;
  /** Puzzles solved. */
  solved: string[];
}

const KEY = 'autofocus.profile';
/** Runs to remember. */
const RUNS = 60;

export const freshProfile = (): Profile => ({
  version: 1, runs: [], battles: 0, bosses: 0, giants: [], earned: {}, pairs: [], pro: [], fielded: [], rivals: {}, nemesisBeaten: false, daily: {}, wave: 0, push: 0,
  looks: { finish: 'finish-none', strap: 'strap-none', sticker: 'sticker-none', paper: 'paper-studio', own: {} }, mastery: {}, weeks: {}, solved: [],
});

export function parseProfile(text: string | null): Profile {
  try {
    const p = JSON.parse(text ?? 'null') as Profile | null;
    if (p?.version !== 1) return freshProfile();
    const f = freshProfile();
    const looks = { ...f.looks, ...p.looks };
    for (const k of ['finish', 'strap', 'sticker', 'paper'] as const) if (LOOK_BY_ID[looks[k]]?.kind !== k) looks[k] = f.looks[k];
    const mastery = Object.fromEntries(Object.entries(p.mastery ?? {}).filter(([id, t]) => UNIT_BY_ID[id] && Array.isArray(t) && t.length === 3 && t.every((n) => Number.isFinite(n) && n >= 0)));
    looks.own = Object.fromEntries(Object.entries(looks.own ?? {}).filter(([id, own]) => ownFinishes(mastery[id]).includes(own)));
    return { ...f, ...p, looks, mastery };
  } catch {
    return freshProfile();
  }
}
export const loadProfile = () => parseProfile(get(KEY));
export const saveProfile = (p: Profile) => put(KEY, JSON.stringify(p));

const add = (list: string[], ids: readonly string[]) => { for (const id of ids) if (!list.includes(id)) list.push(id); };

/** Finishes a camera has earned for itself. */
export const ownFinishes = (t?: Tally) => (t ? MASTERY.slice(0, levelOf(pointsOf(t))).map((m) => m.finish.id) : []);

/** A camera that is better known now than it was before the round. */
export interface Risen {
  id: string;
  level: number;
}

/** Note down a finished round. `kills` is who knocked out how many. Returns anything new worth telling the player about. */
export function noteRound(p: Profile, g: Game, fielded: readonly string[], now = Date.now(), kills: Readonly<Record<string, number>> = {}) {
  const me = g.players.find((x) => x.human)!;
  const r = g.lastResults.find((x) => x.playerId === me.id);
  const pairs = g.stats.pairs.filter((id) => !p.pairs.includes(id));
  add(p.pairs, pairs);
  add(p.pro, g.stats.pro);
  add(p.fielded, fielded);
  add(p.giants, g.stats.giants ?? []);
  const risen: Risen[] = [];
  for (const id of new Set(fielded)) {
    if (!UNIT_BY_ID[id]) continue;
    const t = (p.mastery[id] ??= [0, 0, 0]);
    const before = levelOf(pointsOf(t));
    t[0]++;
    if (r?.won) t[1]++;
    t[2] += kills[id] ?? 0;
    const level = levelOf(pointsOf(t));
    if (level > before) risen.push({ id, level });
  }
  if (r?.won) p.battles++;
  const rival = r && g.players[r.foeId]?.rival;
  if (rival && r.won !== null) {
    const tally = (p.rivals[rival] ??= [0, 0]);
    tally[r.won ? 0 : 1]++;
    if (r.won && r.foeId === g.nemesis) p.nemesisBeaten = true;
  }
  p.wave = Math.max(p.wave, g.endless);
  return { pairs, risen, earned: earn(p, g, now) };
}

/** Note down a finished run. */
export function noteRun(p: Profile, g: Game, now = Date.now()) {
  const me = g.players.find((x) => x.human)!;
  const place = me.place ?? 1;
  if (!g.endless) {
    p.bosses += g.stats.bosses;
    const star = Object.entries(g.stats.damage).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    p.runs.unshift({
      at: now, mode: g.mode, push: g.push, place, round: g.round, wave: 0, star, daily: g.daily, quick: g.quick, twist: g.twist,
      won: g.log.filter((l) => l.won).length, lost: g.log.filter((l) => l.won === false).length, team: boardUnits(me).map((u) => [u.id, u.star]),
    });
    p.runs.length = Math.min(p.runs.length, RUNS);
    const week = twistOfWeek(now);
    if (g.twist === week.twist.id && g.seed === week.seed) p.weeks[week.week] = Math.min(p.weeks[week.week] ?? 9, place);
    if (g.daily) p.daily[g.daily] = Math.min(p.daily[g.daily] ?? 9, place);
    if (place === 1 && g.mode === 'manual') p.push = Math.max(p.push, Math.min(5, g.push + 1));
  } else if (p.runs[0]) p.runs[0].wave = g.endless;
  return { earned: earn(p, g, now) };
}

/** Award whatever has been reached and not yet awarded. */
export function earn(p: Profile, g: Game | null, now = Date.now()): AchievementDef[] {
  const got = ACHIEVEMENTS.filter((a) => {
    if (p.earned[a.id]) return false;
    const [n, goal] = a.progress(p, g);
    return n >= goal;
  });
  for (const a of got) p.earned[a.id] = now;
  return got;
}

export const unlocked = (p: Profile, look: string) => {
  const by = LOOK_BY_ID[look]?.by;
  return !by || Boolean(p.earned[by]);
};
export const looksFrom = (achievement: string) => LOOKS.filter((l) => l.by === achievement);

/** The regular who has beaten you most, once there is a clear one. */
export function nemesisOf(p: Profile): string | undefined {
  const [worst] = Object.entries(p.rivals).map(([id, [won, lost]]) => ({ id, by: lost - won, lost })).sort((a, b) => b.by - a.by || b.lost - a.lost);
  return worst && worst.lost >= 3 && worst.by >= 2 ? worst.id : undefined;
}
