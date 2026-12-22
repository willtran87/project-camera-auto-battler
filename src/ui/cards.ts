import { ASSIGNMENT_BY_ID, PERK_BY_ID } from '../data/choices';
import { ITEM_BY_ID, recipesWith } from '../data/items';
import { TRAITS } from '../data/traits';
import type { Star, TraitId } from '../data/types';
import { unitDef } from '../data/units';
import { itemUrl, portraitUrl } from '../render/assets';
import { baseStats } from '../sim/combat';
import type { FeatureKind, Fighter } from '../sim/combat';
import { STATUS, traitIcon } from './icons';
import { statusOf } from './status';
import { tr } from './words';

const round = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Ability text with every star level shown and the current one picked out. */
export function abilityText(id: string, star: Star): string {
  const { text, values } = unitDef(id).ability;
  // Translated here, as a whole: on the page the numbers cut it into pieces.
  return `<span translate="no">${tr(text).replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = values[key];
    if (v[0] === v[1] && v[1] === v[2]) return `<b>${tr(round(v[0]))}</b>`;
    return `<span class="per-star">${v.map((n, i) => (i === star - 1 ? `<b>${tr(round(n))}</b>` : tr(round(n)))).join('/')}</span>`;
  })}</span>`;
}

export const stars = (n: number) => `<span class="stars s${n}" role="img" aria-label="${n} star">${'★'.repeat(n)}</span>`;
export const isPro = (id: string) => Boolean(ITEM_BY_ID[id].from);
const kitImage = (id: string) => `<img class="${isPro(id) ? 'pro' : ''}" src="${itemUrl(id)}" alt="" />`;

const stat = (label: string, value: string) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

/** What a camera in the shop would do for your team. */
export interface Outlook {
  /** Traits it counts towards, with the count now and once it is on the table. */
  traits: { id: TraitId; now: number; then: number; need: number; on: boolean }[];
  left: number;
  all: number;
  owned: number;
}
export function unitCard(u: { id: string; star: Star; items: string[] }, action = '', outlook?: Outlook): string {
  const d = unitDef(u.id);
  const s = baseStats(d, u.star, u.items);
  const traits = [d.brand, ...d.classes].filter(Boolean) as TraitId[];
  return `
    <header class="cost-${d.cost}">
      <img src="${portraitUrl(d.id)}" alt="" width="96" height="96" />
      <div>
        <h3>${d.name}</h3>
        <p>${stars(u.star)} ${d.brand ? `<span class="price">${d.cost} gold</span>` : ''}</p>
        <ul class="trait-line">${traits.map((t) => `<li>${traitIcon(t)}${TRAITS[t].name}</li>`).join('')}</ul>
      </div>
    </header>
    ${outlook ? outlookLines(outlook) : ''}
    <dl class="stats">
      ${stat('Health', String(s.hp))}${stat('Attack', String(s.atk))}${stat('Speed', s.speed.toFixed(2))}
      ${stat('Range', String(s.range))}${stat('Armor', String(s.armor))}${stat('Coating', String(s.coat))}
    </dl>
    <section>
      <h4>${d.ability.name} <small>${Math.min(s.startMana, s.mana)}/${s.mana} exposure</small></h4>
      <p>${abilityText(u.id, u.star)}</p>
    </section>
    ${u.items.length ? `<ul class="kit-line">${u.items.map((i) => `<li>${kitImage(i)}<span><b>${ITEM_BY_ID[i].name}</b> ${ITEM_BY_ID[i].text}</span></li>`).join('')}</ul>` : ''}
    ${action}`;
}

const barText = (now: number, max: number, shield: number) => (shield > 0 ? `${now}/${max} and ${shield} shield` : `${now}/${max}`);

/** What a camera would do for one of your traits. */
function goesTo({ id, now, then, need, on }: Outlook['traits'][number]): string {
  const { name, levels } = TRAITS[id];
  if (on) return `${name} goes from ${now} to ${then}, which switches on ${levels.find((l) => l.need === then)!.text}`;
  return need > then ? `${name} goes from ${now} to ${then}, ${need} needed` : `${name} goes from ${now} to ${then}`;
}

/** A camera's numbers while it fights. */
export function liveCard(f: Fighter, time: number): string {
  const d = f.def;
  const bar = (label: string, now: number, max: number, cls: string, extra = 0) => `<div class="${cls}"><dt>${label}</dt><dd><i style="--d:${Math.max(0, Math.min(1, now / max)) * 100}%"></i><b>${barText(Math.min(Math.ceil(now), Math.round(max)), Math.round(max), Math.round(extra))}</b></dd></div>`;
  const list = statusOf(f, time, false);
  const t = f.target?.alive ? f.target : null;
  return `
    <header class="cost-${d.cost}"><img src="${portraitUrl(d.id)}" alt="" width="64" height="64" /><div><h3>${d.name}</h3><p>${stars(f.star)}</p></div></header>
    <dl class="bars team${f.team}">${bar('Health', f.hp, f.maxHp, 'hp', f.shield)}${bar('Exposure', f.mana, f.maxMana, 'mp')}</dl>
    <dl class="stats">
      ${stat('Attack', String(Math.round(f.atk)))}${stat('Speed', f.attackSpeed.toFixed(2))}${stat('Range', String(f.range))}
      ${stat('Armor', String(Math.round(f.armor + f.buffSum('armor'))))}${stat('Coating', String(Math.round(f.coat + f.buffSum('coat'))))}${stat('Power', `${Math.round(f.power * 100)}%`)}
    </dl>
    ${list.length ? `<ul class="signs">${list.map((s) => `<li><span class="${s}">${STATUS[s].icon}</span>${STATUS[s].name}</li>`).join('')}</ul>` : ''}
    <p class="aim">${t ? `<img src="${portraitUrl(t.def.id)}" alt="" width="32" height="32" /><span>${f.range > 1 ? 'Shooting at' : 'Up against'} <b>${t.def.name}</b></span>` : '<span>Looking for a target</span>'}</p>
    <dl class="stats tally">${stat('Dealt', String(Math.round(f.dealt)))}${stat('Taken', String(Math.round(f.taken)))}${stat('Healed', String(Math.round(f.healed)))}${stat('Knockouts', String(f.kills))}</dl>`;
}

const outlookLines = ({ traits, left, all, owned }: Outlook) => `<section class="outlook">
    ${traits.length ? `<ul>${traits.map((t) => `<li class="${t.on ? 'on' : ''}">${traitIcon(t.id)}<span>${goesTo(t)}</span></li>`).join('')}</ul>`
    : '<p>Already on the table, so no new traits.</p>'}
    <p>${left} of ${all} copies left to find.${owned ? ` You have ${owned}.` : ''}</p></section>`;

/** Chances of each price for a new slide, now and one level up. */
export const oddsCard = (level: number, now: readonly number[], next?: readonly number[]) => `<header class="plain"><div><h3>What new slides cost</h3></div></header>
  <section><table class="chances"><tr><td></td>${now.map((_, i) => `<th class="cost-${i + 1}"><b>${i + 1}</b></th>`).join('')}</tr>
  ${([[level, now], ...(next ? [[level + 1, next]] : [])] as [number, readonly number[]][]).map(([l, odds], i) => `<tr><th>${i ? `Level ${l}` : `Level ${l}, now`}</th>${odds.map((n) => `<td>${n ? `${n}%` : ''}</td>`).join('')}</tr>`).join('')}</table>
  <p>Buy experience to reach the dearer cameras sooner.</p></section>`;

export function traitCard(id: TraitId, level: number, count: number, owned: Set<string>, members: { id: string }[]): string {
  const t = TRAITS[id];
  return `
    <header class="plain">${traitIcon(id)}<div><h3>${t.name}</h3></div></header>
    <section>
      <p>${t.text}</p>
      <ol class="levels">${t.levels.map((l, i) => `<li class="${i + 1 === level ? 'on' : ''} ${l.rare ? 'rare' : ''}"><b>${l.need}</b> ${l.text}</li>`).join('')}</ol>
      <ul class="members" aria-label="${count} on the table">${members.map((m) => `<li class="cost-${unitDef(m.id).cost} ${owned.has(m.id) ? 'have' : ''}"><img src="${portraitUrl(m.id)}" alt="${unitDef(m.id).name}" title="${unitDef(m.id).name}" /></li>`).join('')}</ul>
    </section>`;
}

/** What a piece of kit does, and what it can be made into. `have` marks the partners you own. */
export function itemCard(id: string, have: ReadonlySet<string> = new Set()): string {
  const it = ITEM_BY_ID[id];
  const makes = recipesWith(id);
  return `<header class="plain">${kitImage(id)}<div><h3>${it.name}</h3><p>${it.text}</p></div></header>
    ${makes.length ? `<section class="recipes"><h4>Fits together with</h4><ul>${makes.map(({ other, makes: m }) =>
      `<li class="${have.has(other) ? 'have' : ''}">${kitImage(other)}<span><b>${m.name}</b> ${m.text}</span></li>`).join('')}</ul></section>` : ''}`;
}

export const noteCard = (name: string, text: string, extra = '') =>
  `<header class="plain"><div><h3>${name}</h3><p>${text}</p>${extra ? `<p class="extra">${extra}</p>` : ''}</div></header>`;

/** The card for a perk or an assignment, given as "perk:wide" or "job:golden". */
export function choiceCard(ref: string, until?: string): string {
  const [kind, id] = ref.split(':');
  if (kind === 'perk') return noteCard(PERK_BY_ID[id].name, PERK_BY_ID[id].text);
  return noteCard(ASSIGNMENT_BY_ID[id].name, ASSIGNMENT_BY_ID[id].text, until ? `Everyone shoots this until the end of ${until}.` : '');
}

const FEATURES: Record<FeatureKind, [string, string]> = {
  light: ['Under the softbox', 'Whoever stands here gains 7 exposure a second.'],
  shade: ['In the shade', 'Whoever stands here takes 20% less damage.'],
  box: ['Apple box', 'Whoever stands here deals 20% more damage.'],
};
export const featureCard = (kind: FeatureKind) => noteCard(FEATURES[kind][0], FEATURES[kind][1], 'There is one in the same place on the other side.');
