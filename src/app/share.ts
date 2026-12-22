import { ITEM_BY_ID, MAX_ITEMS } from '../data/items';
import { PERK_BY_ID } from '../data/choices';
import { UNITS } from '../data/units';
import type { Star } from '../data/types';
import type { Board, Game } from '../game/state';
import { isHomeCell } from '../sim/hex';
import { niceDate } from './daily';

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

/** The line to paste somewhere after a daily shoot: a square per round, without giving anything away. */
export function dailyText(g: Game): string {
  const place = g.players.find((p) => p.human)?.place ?? 1;
  const squares = g.log.map((l) => (l.won ? '🟩' : l.won === null ? '🟨' : '🟥'));
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 10) rows.push(squares.slice(i, i + 10).join(''));
  return `Autofocus daily shoot, ${niceDate(g.daily!)}\nPlace ${place} of ${g.players.length} after ${g.round} rounds\n${rows.join('\n')}`;
}
