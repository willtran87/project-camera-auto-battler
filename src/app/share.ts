import { ITEM_BY_ID, MAX_ITEMS } from '../data/items';
import { ASSIGNMENT_BY_ID, PERK_BY_ID } from '../data/choices';
import { UNITS, UNIT_BY_ID } from '../data/units';
import type { Star } from '../data/types';
import type { Board, Fight, Game } from '../game/state';
import type { FeatureKind, FighterSpec, Side } from '../sim/combat';
import { isHomeCell } from '../sim/hex';
import { niceDate } from './daily';
import { tr } from '../ui/words';

/**
 * A run squeezed into a line of text a friend can paste. It is one board per round, in ids both
 * games know, so there is no server and nothing personal in it beyond the name you typed.
 */
const MARK = 'AF1.';
const NAME = 16;

export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME);

const toBase64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64 = (s: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export function encodeRun(name: string, tape: readonly Board[]): string {
  const boards = tape.map((b) => [b.units.map((u) => [u.id, u.star, u.cell, ...u.items].join(':')).join(','), b.perks.join(',')].join(';'));
  // Most rounds change little, so a round that repeats the one before is left out.
  const short = boards.map((b, i) => (i && boards[i - 1] === b ? '' : b));
  return MARK + toBase64([cleanName(name) || 'A friend', ...short].join('\n'));
}

/** Read a friend's code. Returns null for anything that isn't one, or that names things this game doesn't have. */
export function decodeRun(code: string): { name: string; tape: Board[] } | null {
  const text = code.trim();
  if (!text.startsWith(MARK) || text.length > 60000) return null;
  try {
    const [name, ...lines] = fromBase64(text.slice(MARK.length)).split('\n');
    if (!lines.length || lines.length > 60) return null;
    const tape: Board[] = [];
    for (const line of lines) {
      if (!line) {
        if (!tape.length) return null;
        tape.push(tape.at(-1)!);
        continue;
      }
      const [units, perks = ''] = line.split(';');
      const board: Board = {
        units: units ? units.split(',').map((u) => {
          const [id, star, cell, ...items] = u.split(':');
          return { id, star: +star as Star, cell: +cell, items };
        }) : [],
        perks: perks ? perks.split(',') : [],
      };
      const cells = board.units.map((u) => u.cell);
      const ok = board.units.length <= 12 && new Set(cells).size === cells.length && board.perks.length <= 4 && board.perks.every((p) => PERK_BY_ID[p])
        && board.units.every((u) => UNITS.some((d) => d.id === u.id) && [1, 2, 3].includes(u.star) && Number.isInteger(u.cell) && u.cell >= 0 && isHomeCell(u.cell)
          && u.items.length <= MAX_ITEMS && u.items.every((i) => ITEM_BY_ID[i]));
      if (!ok) return null;
      tape.push(board);
    }
    return { name: cleanName(name) || 'A friend', tape };
  } catch {
    return null;
  }
}

const FIGHT = 'AB1.';
const plainSpec = (u: FighterSpec) => [u.uid, u.id, u.star, u.cell, ...u.items];

/** One battle, with everything needed to fight it again blow for blow. */
export function encodeFight(name: string, f: Fight): string {
  const { rule = null, features = [], harm = 1, sides = [{}, {}] } = f.scene;
  return FIGHT + toBase64(JSON.stringify([cleanName(name || f.you || '') || 'A friend', cleanName(f.foe), f.round, f.seed, f.a.map(plainSpec), f.b.map(plainSpec), rule, features.map((x) => [x.cell, x.kind]), harm, sides.map((s) => [s.scale ?? 1, ...(s.perks ?? [])])]));
}

/** Read somebody's battle. Null for anything that isn't one, or that couldn't have happened in this game. */
export function decodeFight(code: string): Fight | null {
  const text = code.trim();
  if (!text.startsWith(FIGHT) || text.length > 12000) return null;
  try {
    const [you, foe, round, seed, a, b, rule, features, harm, sides] = JSON.parse(fromBase64(text.slice(FIGHT.length)));
    const whole = (n: unknown): n is number => Number.isInteger(n) && Math.abs(n as number) < 2 ** 33;
    const some = (n: unknown): n is number => typeof n === 'number' && n > 0 && n <= 20;
    const uids = new Set<number>();
    const team = (list: unknown[][]): FighterSpec[] => {
      if (!Array.isArray(list) || !list.length || list.length > 14) throw new Error('team');
      const cells = new Set<number>();
      return list.map(([uid, id, star, cell, ...items]) => {
        const ok = whole(uid) && !uids.has(uid) && typeof id === 'string' && UNIT_BY_ID[id] && [1, 2, 3].includes(star as number) && whole(cell) && cell >= 0 && isHomeCell(cell) && !cells.has(cell)
          && items.length <= MAX_ITEMS && items.every((i) => typeof i === 'string' && ITEM_BY_ID[i]);
        if (!ok) throw new Error('camera');
        uids.add(uid as number);
        cells.add(cell as number);
        return { uid, id, star, cell, items } as FighterSpec;
      });
    };
    if (!whole(round) || !whole(seed) || !some(harm) || (rule !== null && !ASSIGNMENT_BY_ID[rule])) return null;
    const fight: Fight = {
      you: cleanName(String(you)) || 'A friend', foe: cleanName(String(foe)) || 'the other side', round, seed, a: team(a), b: team(b),
      scene: {
        rule, harm,
        features: (features as [number, FeatureKind][]).slice(0, 8).map(([cell, kind]) => {
          if (!whole(cell) || cell < 0 || !isHomeCell(cell) || !['light', 'shade', 'box'].includes(kind)) throw new Error('mark');
          return { cell, kind };
        }),
        sides: ([0, 1] as const).map((i) => {
          const [scale, ...perks] = sides[i] as [number, ...string[]];
          if (!some(scale) || perks.length > 6 || !perks.every((p) => PERK_BY_ID[p])) throw new Error('side');
          return { scale, perks };
        }) as unknown as [Side, Side],
      },
    };
    return fight;
  } catch {
    return null;
  }
}

/** The line to paste somewhere after a daily shoot: a square per round, without giving anything away. */
export function dailyText(g: Game): string {
  const place = g.players.find((p) => p.human)?.place ?? 1;
  const squares = g.log.map((l) => (l.won ? '🟩' : l.won === null ? '🟨' : '🟥'));
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(''));
  return `${tr(`Autofocus daily shoot, ${niceDate(g.daily!)}`)}\n${tr(`Place ${place} of ${g.players.length} after ${g.round} rounds`)}\n${rows.join('\n')}`;
}
