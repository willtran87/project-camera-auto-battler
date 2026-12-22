import type { PuzzleDef } from '../data/puzzles';
import { ITEM_BY_ID } from '../data/items';
import { ASSIGNMENT_BY_ID } from '../data/choices';
import { unitDef } from '../data/units';
import { portraitUrl } from '../render/assets';
import { page } from './sheets';
import { kbd } from './text';

export const puzzleList = (list: readonly PuzzleDef[], solved: ReadonlySet<string>) => page('Puzzles', `
  <p class="lead">You get a few cameras and one battle to win with them. Nothing here is down to luck: the same set-up always ends the same way.</p>
  <ol class="puzzle-shelf">${list.map((p, i) => `<li><button data-puzzle="${p.id}" class="${solved.has(p.id) ? 'got' : ''}"><b>${i + 1}. ${p.name}</b><span>${p.text}</span>
    <span class="mini">${p.yours.map((u) => `<img src="${portraitUrl(u.id)}" alt="${unitDef(u.id).name}" loading="lazy" />`).join('')}</span>${solved.has(p.id) ? '<small>Solved</small>' : ''}</button></li>`).join('')}</ol>`,
`<p class="count">${list.filter((p) => solved.has(p.id)).length} of ${list.length} solved</p>`);

export interface PuzzleState {
  out: number;
  result: string;
  solved: boolean;
  hint: string | null;
  mayHint: boolean;
  /** Kit that is still in the bag. */
  kit: readonly string[];
}

/** What to do, and the shutter. */
export const puzzleDesk = (p: PuzzleDef, i: number, of: number, s: PuzzleState) => {
  const won = s.result === 'Solved.';
  return `<div class="brief"><h2>${i + 1}. ${p.name}</h2><p>${p.text}</p>
    ${p.rule ? `<p><b>${ASSIGNMENT_BY_ID[p.rule].name}:</b> ${ASSIGNMENT_BY_ID[p.rule].text}</p>` : ''}
    <p class="soft">${s.out} of ${p.slots} on the table.${s.kit.length ? ` Kit to hand out: ${s.kit.map((k) => ITEM_BY_ID[k].name.toLowerCase()).join(', ')}.` : ''}</p></div>
  <div class="try">
    <button class="release" data-act="puzzle-try" data-key="puzzle-try"><i aria-hidden="true"></i><span>Start battle</span>${kbd('Space')}</button>
    <div><p role="status">${s.result && s.result !== 'kit' ? s.result : s.hint ? `<span>Hint:</span> <span>${s.hint}</span>` : s.out < p.slots ? 'Drag your cameras onto the left half.' : 'Ready when you are.'}</p>
      ${won || s.solved ? `<button class="${won ? 'primary' : ''}" data-act="puzzle-next" data-key="puzzle-next">${i + 1 < of ? 'Next puzzle' : 'First puzzle'}</button>` : s.mayHint && !s.hint ? '<button data-act="puzzle-hint" data-key="puzzle-hint">Give me a hint</button>' : ''}
      <button data-act="puzzle-again" data-key="puzzle-again">Start over</button><button data-act="title" data-key="leave">Leave</button></div>
  </div>`;
};
