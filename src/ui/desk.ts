/** The test table's controls. */
import { ALL_ITEMS, ITEM_BY_ID } from '../data/items';
import { TEAMS } from '../data/teams';
import { unitDef } from '../data/units';
import type { OwnedUnit } from '../game/state';
import { itemUrl } from '../render/assets';
import { isPro, stars, unitCard } from './cards';
import { kbd } from './text';

const teamPart = (side: 0 | 1, count: number, saved: boolean) => {
  const name = side ? 'right' : 'left';
  return `<div class="team side${side}">
    <select data-team="${side}" data-key="team-${side}" aria-label="Choose the ${name} team"><option value="">${[side ? 'Right team' : 'Left team', count === 1 ? '1 camera' : `${count} cameras`].join(', ')}</option>
      <option value="none">Nobody</option><option value="copy">Same as the other side</option>${saved ? '<option value="run">My team from the run I saved</option>' : ''}
      <optgroup label="Teams to build">${TEAMS.map((t) => `<option value="${t.id}">${t.name}</option>`).join('')}</optgroup></select>
    <div role="group" aria-label="Stars for the whole ${name} team">${[1, 2, 3].map((n) => `<button data-everyone="${side}${n}" data-key="all-${side}${n}">${stars(n)}</button>`).join('')}</div>
    <button data-add="${side}" data-key="add-${side}">Add a camera</button>
  </div>`;
};

export const deskMarkup = (counts: [number, number], result: string, counting: boolean, saved: boolean) => `
  ${teamPart(0, counts[0], saved)}
  <div class="try">
    <button class="release" data-act="test-fight" data-key="test-fight"><i aria-hidden="true"></i><span>Start battle</span>${kbd('Space')}</button>
    <div><p role="status">${result || 'Drag cameras anywhere. Click one to change its stars and kit.'}</p>
      <button data-act="test-many" data-key="test-many" ${counting ? 'disabled' : ''}>Fight it 40 times</button><button data-act="title" data-key="leave">Leave</button></div>
  </div>
  ${teamPart(1, counts[1], saved)}`;

/** A camera's details, and everything about it that can be changed. */
export const tweakCard = (u: OwnedUnit) => unitCard(u, `<div class="tweak">
  <div role="radiogroup" aria-label="Stars">${([1, 2, 3] as const).map((n) => `<button role="radio" aria-checked="${n === u.star}" data-star="${n}">${stars(n)}</button>`).join('')}</div>
  <button data-act="test-kit">Choose kit</button><button data-act="test-remove">Put away ${kbd('E')}</button></div>`);

export const kitPage = (u: OwnedUnit) => `<header><h2>Kit for the ${unitDef(u.id).name}</h2><p class="count" role="status">${u.items.length} of 3</p><button class="primary" data-act="test-back">Done</button></header>
  <div class="racks">${ALL_ITEMS.map((i) => `<button data-wear="${i.id}" aria-pressed="${u.items.includes(i.id)}"><img class="${isPro(i.id) ? 'pro' : ''}" src="${itemUrl(i.id)}" alt="" loading="lazy" /><b>${ITEM_BY_ID[i.id].name}</b><span>${ITEM_BY_ID[i.id].text}</span></button>`).join('')}</div>`;
