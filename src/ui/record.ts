/** What the album remembers about past runs, and about each camera. */
import { MASTERY, levelOf, pointsOf } from '../data/mastery';
import { TWIST_BY_ID } from '../data/twists';
import { UNITS, UNIT_BY_ID, unitDef } from '../data/units';
import { ownFinishes } from '../app/profile';
import type { Profile, RunRecord } from '../app/profile';
import { niceDate } from '../app/daily';
import { cardUrl, portraitUrl } from '../render/assets';
import { stars } from './cards';
import { nice, ordinal } from './text';

const MODE = { auto: 'Auto', program: 'Program', manual: 'Manual' };

const kindOf = (r: RunRecord) => [
  r.daily ? `Daily shoot of ${niceDate(r.daily)}` : `${MODE[r.mode]}${r.push ? ` +${r.push}` : ''}`,
  r.quick ? 'quick run' : '',
  r.twist ? TWIST_BY_ID[r.twist]?.name ?? '' : '',
].filter(Boolean).join(', ');

export function runsTab(p: Profile): string {
  if (!p.runs.length) return '<p class="empty"><img src="' + cardUrl('page_runs') + '" alt="" />No runs yet. When you finish one, it is written down here with the team you ended on. <button data-act="new">Start a run</button></p>';
  const wins = p.runs.filter((r) => r.place === 1).length;
  const top = p.runs.filter((r) => r.place <= 4).length;
  return `<dl class="sums"><div><dt>Runs</dt><dd>${p.runs.length}</dd></div><div><dt>Won</dt><dd>${wins}</dd></div><div><dt>Top four</dt><dd>${top}</dd></div><div><dt>Battles won</dt><dd>${p.battles}</dd></div>${p.wave ? `<div><dt>Best endless wave</dt><dd>${p.wave}</dd></div>` : ''}</dl>
    <ol class="history">${p.runs.map((r) => `<li class="${r.place === 1 ? 'first' : r.place <= 4 ? 'top' : ''}">
      <b>${ordinal(r.place)}</b>
      <div><h3>${kindOf(r)}</h3><p><time>${nice(r.at)}</time> <span>${r.wave === 1 ? 'Won, then one endless wave.' : r.wave ? `Won, then ${r.wave} endless waves.` : `Round ${r.round}.`}</span>${r.won !== undefined ? ` <span>${r.won} won, ${r.lost} lost.</span>` : ''}</p></div>
      <span class="mini">${(r.team ?? (r.star ? [[r.star, 0] as [string, number]] : [])).filter(([id]) => UNIT_BY_ID[id]).map(([id, star]) =>
        `<span class="cost-${unitDef(id).cost}"><img src="${portraitUrl(id)}" alt="${unitDef(id).name}" title="${id === r.star ? `${unitDef(id).name}, did the most damage` : unitDef(id).name}" loading="lazy" />${star ? stars(star) : ''}</span>`).join('')}</span></li>`).join('')}</ol>`;
}

/** Every camera, the best known first, with the finishes it has earned. */
export function masteryTab(p: Profile): string {
  const list = UNITS.map((u) => ({ u, t: p.mastery[u.id], n: p.mastery[u.id] ? pointsOf(p.mastery[u.id]) : 0 })).sort((a, b) => b.n - a.n || a.u.cost - b.u.cost);
  return `<p class="lead">A camera earns a point for every battle it stands in, another for every win, and one for every two knockouts. Each level brings a finish for that camera alone.</p>
    <ul class="mastery">${list.map(({ u, t, n }) => {
      const level = levelOf(n);
      const next = MASTERY[level];
      const from = level ? MASTERY[level - 1].points : 0;
      const open = ownFinishes(t);
      const now = p.looks.own?.[u.id] ?? '';
      return `<li class="cost-${u.cost} ${n ? '' : 'new'}"><img src="${portraitUrl(u.id)}" alt="" loading="lazy" />
        <div><h3>${u.name}</h3><p><b>${level ? MASTERY[level - 1].name : n ? 'Getting to know it' : 'Not fielded yet'}</b>${t ? ` <span>${t[1]} of ${t[0]} battles won, ${t[2] === 1 ? 'one knockout' : `${t[2]} knockouts`}</span>` : ''}</p>
          <i class="meter" style="--d:${next ? ((n - from) / (next.points - from)) * 100 : 100}%" role="img" aria-label="${next ? `${n} of ${next.points} points to the next level` : 'Highest level'}"></i>
          ${open.length ? `<div role="radiogroup" aria-label="Finish for the ${u.name}"><button role="radio" aria-checked="${!now}" data-own="${u.id}:">Like the team</button>${MASTERY.map((m) => `<button role="radio" aria-checked="${now === m.finish.id}" data-own="${u.id}:${m.finish.id}" ${open.includes(m.finish.id) ? '' : 'disabled'}><i class="swatch finish" style="background:${m.finish.colour}" aria-hidden="true"></i>${m.finish.name}</button>`).join('')}</div>` : ''}</div></li>`;
    }).join('')}</ul>`;
}
