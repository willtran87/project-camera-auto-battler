/** Every camera on one shelf, to look through or to pick from. */
import { TRAITS } from '../data/traits';
import type { Star, TraitId, UnitDef } from '../data/types';
import { UNITS, unitDef } from '../data/units';
import { portraitUrl } from '../render/assets';
import { baseStats } from '../sim/combat';
import { abilityText, stars } from './cards';
import { traitIcon } from './icons';

export type Sort = 'cost' | 'name' | 'hp' | 'atk' | 'range';
export interface Sift {
  /** Gold, or 0 for any price. */
  cost: number;
  trait: TraitId | '';
  sort: Sort;
}

const SORTS: [Sort, string][] = [['cost', 'Price'], ['name', 'Name'], ['hp', 'Health'], ['atk', 'Attack'], ['range', 'Range']];
export const traitsOfUnit = (u: UnitDef) => [u.brand, ...u.classes].filter(Boolean) as TraitId[];
/** What a camera is sorted by, and shows on its label. */
const worth = (u: UnitDef, by: Sort) => (by === 'name' ? 0 : by === 'cost' ? u.cost : baseStats(u, 1, [])[by]);

export function sifted({ cost, trait, sort }: Sift): UnitDef[] {
  const list = UNITS.filter((u) => (!cost || u.cost === cost) && (!trait || traitsOfUnit(u).includes(trait)));
  const by = (a: UnitDef, b: UnitDef) => a.name.localeCompare(b.name, 'en');
  // Cheapest first, strongest first.
  return list.sort((a, b) => (sort === 'cost' ? a.cost - b.cost : worth(b, sort) - worth(a, sort)) || by(a, b));
}

const used = Object.keys(TRAITS).filter((t) => UNITS.some((u) => traitsOfUnit(u).includes(t as TraitId))) as TraitId[];
const brands = used.filter((t) => UNITS.some((u) => u.brand === t));
const option = (value: string, text: string, now: string) => `<option value="${value}" ${value === now ? 'selected' : ''}>${text}</option>`;

const controls = ({ cost, trait, sort }: Sift) => `<div class="sift">
  <div role="radiogroup" aria-label="Price">${[0, 1, 2, 3, 4, 5].map((c) => `<button role="radio" class="${c ? `cost-${c}` : ''}" aria-checked="${c === cost}" data-cost="${c}" ${c ? `aria-label="${c} gold"` : ''}>${c || 'Any price'}</button>`).join('')}</div>
  <label>Trait <select data-sift="trait">${option('', 'Any', trait)}<optgroup label="Brands">${brands.map((t) => option(t, TRAITS[t].name, trait)).join('')}</optgroup><optgroup label="Kinds">${used.filter((t) => !brands.includes(t)).map((t) => option(t, TRAITS[t].name, trait)).join('')}</optgroup></select></label>
  <label>Sort by <select data-sift="sort">${SORTS.map(([v, t]) => option(v, t, sort)).join('')}</select></label>
</div>`;

const shelf = (s: Sift, open: string | null) => {
  const list = sifted(s);
  if (!list.length) return `<p class="empty">No camera costs that and has this trait. <button data-act="sift-all">Show them all</button></p>`;
  return `<div class="shelf">${list.map((u) => `<button class="cost-${u.cost}" data-guide="${u.id}" ${open ? `aria-pressed="${u.id === open}"` : ''}><img src="${portraitUrl(u.id)}" alt="" loading="lazy" /><span>${u.name}</span>${s.sort === 'cost' || s.sort === 'name' ? '' : `<small>${worth(u, s.sort)}</small>`}</button>`).join('')}</div>`;
};

/** What there is to read about the camera on the turntable. */
function specimen(id: string, star: Star): string {
  const u = unitDef(id);
  const s = baseStats(u, star, []);
  const rows: [string, string | number][] = [['Health', s.hp], ['Attack', s.atk], ['Speed', s.speed.toFixed(2)], ['Range', s.range], ['Armor', s.armor], ['Coating', s.coat]];
  return `<section class="specimen cost-${u.cost}" aria-label="${u.name}">
    <header><h3>${u.name}</h3><p>${u.cost} gold</p>
      <div role="radiogroup" aria-label="Stars">${([1, 2, 3] as const).map((n) => `<button role="radio" aria-checked="${n === star}" data-star="${n}">${stars(n)}</button>`).join('')}</div></header>
    <ul class="trait-line">${traitsOfUnit(u).map((t) => `<li><button data-pick-trait="${t}" aria-label="Show every ${TRAITS[t].name}">${traitIcon(t)}${TRAITS[t].name}</button></li>`).join('')}</ul>
    <dl class="stats">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p class="ability"><b>${u.ability.name}.</b> ${abilityText(id, star)}</p>
    <div class="poses"><button data-act="stand-attack">See it attack</button><button data-act="stand-ability">See ${u.ability.name}</button></div>
  </section>`;
}

export const guidePage = (s: Sift, id: string, star: Star) =>
  `<header><h2>Meet the cameras</h2><button data-act="close-page">Back</button></header>${specimen(id, star)}${controls(s)}${shelf(s, id)}`;

/** The same shelf, to put cameras on the test table from. */
export const pickPage = (s: Sift, side: string, count: number, most: number) =>
  `<header><h2>Add to the ${side} team</h2><p class="count" role="status">${count} of ${most}</p><button class="primary" data-act="test-back">Done</button></header>${controls(s)}${shelf(s, null)}`;
