/** The full-screen and centre-of-the-table pages, as markup. The app decides when to show them. */
import { ALBUM_SIZE } from '../app/photos';
import type { Print } from '../app/photos';
import { looksFrom, unlocked } from '../app/profile';
import type { Profile } from '../app/profile';
import type { Settings } from '../app/settings';
import { ACHIEVEMENTS } from '../data/achievements';
import { ASSIGNMENT_BY_ID, PAIRS, PERK_BY_ID, PUSH, perkBase } from '../data/choices';
import { ITEM_BY_ID } from '../data/items';
import { LOOKS, LOOK_KINDS, PAPER_SETS } from '../data/looks';
import type { LookDef } from '../data/looks';
import type { SetId } from '../data/choices';
import { RIVALS } from '../data/rivals';
import { TEAMS } from '../data/teams';
import { TRAITS, traitsOf } from '../data/traits';
import type { TraitId } from '../data/types';
import { unitDef } from '../data/units';
import { boardUnits } from '../game/state';
import type { Game, Mode, Player } from '../game/state';
import { itemUrl, portraitUrl, setUrl } from '../render/assets';
import { isPro } from './cards';
import { slideName } from './hud';
import { PENCIL_RING, traitIcon } from './icons';
import { escape, kbd, ordinal } from './text';

export const MODES: { id: Mode; name: string; text: string }[] = [
  { id: 'auto', name: 'Auto', text: 'Relaxed. Rivals level late and buy odd things, and losing costs you a third less health.' },
  { id: 'program', name: 'Program', text: 'Balanced. Rivals build proper teams.' },
  { id: 'manual', name: 'Manual', text: 'Tough. Rivals plan ahead and get extra gold.' },
];

/** Something that would throw away the run you are in the middle of. */
export type Asking = 'new' | 'daily' | null;

export function titlePage(s: Settings, saved: Game | null, p: Profile, dailyDone: number | null, asking: Asking = null): string {
  const at = saved && (saved.endless ? `wave ${saved.endless}` : `round ${saved.round}`);
  const m = MODES.find((x) => x.id === s.mode)!;
  const pushing = s.mode === 'manual' && p.push > 0;
  const push = Math.min(s.push, p.push);
  return `
    <h1>Autofocus</h1>
    <p class="pitch">Build a team of cameras, set them on the paper and let them settle it.</p>
    <div class="start">
      <div class="mode" data-mode="${s.mode}">
        <div class="dial" aria-hidden="true"><i></i></div>
        <div role="radiogroup" aria-label="Difficulty">${MODES.map((x) => `<button role="radio" aria-checked="${x.id === s.mode}" data-set-mode="${x.id}">${x.name}</button>`).join('')}</div>
        <div class="about"><p>${pushing && push ? PUSH.slice(0, push).map((x) => x.text).join(' ') : m.text}</p>
          ${pushing ? `<div class="push" role="radiogroup" aria-label="Exposure compensation, for harder rivals">${Array.from({ length: p.push + 1 }, (_, i) => `<button role="radio" aria-checked="${i === push}" data-push="${i}">${i ? `+${i}` : '0'}</button>`).join('')}</div>` : ''}</div>
      </div>
      <div class="ways">
        <div class="go">
          ${asking && saved ? `<p class="ask" role="alert">That ends the run you are in, at ${at}.</p><button class="primary" data-act="title-back">Keep it</button><button data-act="${asking}-now">${asking === 'new' ? 'Start a new game' : 'Start the daily shoot'}</button></div>`
          : `${saved ? `<button class="primary" data-act="continue">Continue ${at}</button><button data-act="new">New game</button>` : '<button class="primary" data-act="new">New game</button>'}
          <button data-act="daily">Daily shoot${dailyDone ? ` <small>best ${ordinal(dailyDone)}</small>` : ''}</button>
        </div>`}
        <nav>
          <button data-act="friend">Play a friend's team</button>
          <button data-act="album">Album</button>
          <button data-act="guide">Meet the cameras</button>
          <button data-act="test">Try out teams</button>
          <button data-act="menu">Settings</button>
        </nav>
      </div>
    </div>`;
}

const page = (title: string, body: string, extra = '') =>
  `<header><h2>${title}</h2>${extra}<button data-act="close-page">Back</button></header>${body}`;

export const friendPage = (problem = '') => page("Play a friend's team", `
  <form class="friend" data-form="friend">
    <p>Ask your friend for a team code. They get one at the end of a run. Their team then takes a seat at your table and plays that run again, round by round.</p>
    <label for="code">Team code</label>
    <textarea id="code" name="code" rows="4" spellcheck="false" autocomplete="off" placeholder="AF1."></textarea>
    ${problem ? `<p class="problem" role="alert">${problem}</p>` : ''}
    <button class="primary">Start with this team</button>
  </form>`);

// ------------------------------------------------------------------ choices during a run

const PEEK = '<button class="peek-button" data-act="peek">Look at the table</button>';

export const kitChoice = (offer: string[], have: ReadonlySet<string>) => `<h2>Choose a piece of kit</h2><div class="offers">${offer.map((id, i) => {
  const makes = [...have].map((h) => Object.values(ITEM_BY_ID).find((x) => x.from?.includes(id) && x.from.includes(h) && (h !== id || x.from[0] === x.from[1]))).filter(Boolean);
  return `<button data-take="${i}"><img class="${isPro(id) ? 'pro' : ''}" src="${itemUrl(id)}" alt="" /><b>${ITEM_BY_ID[id].name}</b><span>${ITEM_BY_ID[id].text}</span>
    ${makes.length ? `<em>Makes a ${makes.map((m) => m!.name.toLowerCase()).join(' or a ')} with what you own</em>` : ''}</button>`;
}).join('')}</div>${PEEK}`;

/** `trade` lists perks you could give up to pick two of these instead of one. */
export const perkChoice = (offer: string[], trade: readonly string[] = [], picks = 1) => `<h2>${picks > 1 ? 'Pick two perks for the rest of the run' : 'Pick a perk for the rest of the run'}</h2><div class="offers perks">${offer.map((id, i) => {
  const { name, text, also } = PERK_BY_ID[id];
  const two = perkBase(id) !== id;
  return `<button data-perk="${i}" class="${two ? 'two' : ''}">${also ? `<span class="swap">${traitIcon(also[0])}${traitIcon(also[1])}</span>` : ''}<b>${name}</b><span>${text}</span>${two ? '<em>Improves the one you have</em>' : ''}</button>`;
}).join('')}</div>${trade.length ? `<p class="trade">Or give one up to pick two: ${trade.map((id) => `<button data-trade="${id}">${PERK_BY_ID[id].name}</button>`).join('')}</p>` : ''}${PEEK}`;

export const copyChoice = (offer: string[]) => `<h2>Your double left something behind</h2><p>Keep a copy of one of these.</p><div class="offers copies">${offer.map((id, i) =>
  `<button data-copy="${i}"><img src="${portraitUrl(id)}" alt="" /><b>${unitDef(id).name}</b></button>`).join('')}</div>${PEEK}`;

/** Teams to build towards, with what you already have picked out. */
export function goalsPage(p: Player, goal: string | null): string {
  const have = new Set(p.units.map((u) => u.id));
  const list = TEAMS.map((t) => ({ t, n: t.units.filter((id) => have.has(id)).length })).sort((a, b) => Number(b.t.id === goal) - Number(a.t.id === goal) || b.n - a.n);
  return page('Teams to build', `<p class="lead">Pin one and its cameras are marked in the shop. They are listed in the order to look for them.</p><ul class="goals">${list.map(({ t, n }) => {
    const on = t.id === goal;
    const traits = traitsOf(t.units).filter((x) => x.level > 1 || x.count > 2).slice(0, 4);
    return `<li class="${on ? 'on' : ''}"><div><h3>${t.name}</h3><p>${t.text}</p><ul class="trait-line">${traits.map((x) => `<li>${traitIcon(x.id)}${TRAITS[x.id].name} ${x.count}</li>`).join('')}</ul></div>
      <ol>${t.units.map((id) => `<li class="cost-${unitDef(id).cost} ${have.has(id) ? 'have' : ''}"><button data-guide="${id}"><img src="${portraitUrl(id)}" alt="${unitDef(id).name}${have.has(id) ? ', yours' : ''}" loading="lazy" /></button></li>`).join('')}</ol>
      <div class="pin"><button class="${on ? '' : 'primary'}" data-goal="${on ? '' : t.id}">${on ? 'Unpin' : 'Pin this team'}</button><small>${n} of ${t.units.length} found</small></div></li>`;
  }).join('')}</ul>`);
}

export const jobChoice = (offer: string[], until: string) => `<h2>Pick the next assignment</h2><p>Everyone at the table shoots it, until the end of ${until}.</p><div class="offers jobs">${offer.map((id, i) => {
  const a = ASSIGNMENT_BY_ID[id];
  return `<button data-job="${i}" class="mood-${a.mood}"><img src="${setUrl(a.set)}" alt="" /><b>${a.name}</b><span>${a.text}</span></button>`;
}).join('')}</div>${PEEK}`;

export function marketPage(g: Game): string {
  const m = g.market!;
  const turn = m.order.length > 0;
  return `<h2>Flea market</h2><p>${turn ? 'Take one camera, with the kit it comes with. Whoever has the least health went first.' : 'All sold. See you next time.'}</p>
    <div class="stall">${m.items.map((x, i) => {
      const d = unitDef(x.id);
      const by = x.by !== null ? g.players[x.by] : null;
      return `<button class="slide cost-${d.cost} ${by ? 'taken' : ''}" data-pick="${i}" ${by || !turn ? 'disabled' : ''} aria-label="${d.name} with ${ITEM_BY_ID[x.kit].name}${by ? `, taken by ${escape(by.name)}` : ''}">
        <span class="window"><img src="${portraitUrl(x.id)}" alt="" /><img class="with" src="${itemUrl(x.kit)}" alt="" title="${ITEM_BY_ID[x.kit].name}" />
          <span class="slide-traits">${([d.brand!, ...d.classes] as TraitId[]).map((t) => `<span>${traitIcon(t)}<span>${TRAITS[t].name}</span></span>`).join('')}</span></span>
        <span class="label"><span>${slideName(d)}</span><b>${d.cost}</b></span>
        ${by ? `<span class="sold">${escape(by.human ? 'Yours' : by.name)}</span>` : ''}</button>`;
    }).join('')}</div>${turn ? PEEK : '<button class="primary" data-act="leave-market">Back to the shop</button>'}`;
}

// ------------------------------------------------------------------ menu

const SET_NAMES: Record<SetId, string> = { studio: 'Studio', street: 'Street', beach: 'Beach', moon: 'Moon' };
const slider = (id: string, label: string, v: number) => `<label for="${id}">${label}</label><input type="range" id="${id}" data-volume="${id}" min="0" max="1" step="0.05" value="${v}" />`;
const toggle = (id: string, label: string, on: boolean) => `<button role="switch" aria-checked="${on}" data-toggle="${id}"><span>${label}</span><i aria-hidden="true"></i></button>`;

/** One of a few, as a row of buttons. */
const choice = (label: string, attr: string, now: string | number, of: readonly (readonly [string | number, string])[], note = '') => `<div class="one-of" role="radiogroup" aria-label="${label}"><span>${label}${note ? `<small>${note}</small>` : ''}</span>${of.map(([v, t]) =>
  `<button role="radio" aria-checked="${now === v}" data-${attr}="${v}">${t}</button>`).join('')}</div>`;

const KEYS: [string, string][] = [['Space', 'Start battle'], ['1 to 6', 'Buy a slide'], ['D', 'New slides'], ['F', 'Buy experience'], ['E', 'Sell the camera under the pointer'], ['Arrows', 'Move over the table'], ['Enter', 'Pick up a camera, or put it down'], ['Z', 'Undo a sale'], ['M', 'Sound on or off'], ['Esc', 'This menu']];

export interface MenuState {
  inRun: boolean;
  /** Leaving loses nothing. */
  passing: boolean;
  /** Asking whether to throw the run away. */
  asking?: boolean;
  /** There is something here that can vibrate. */
  buzz: boolean;
  /** When the copy that was opened dates from, while asking whether to use it. */
  copyFrom?: number | null;
}

export const menuPage = (s: Settings, { inRun, passing, asking, buzz, copyFrom }: MenuState) => `
  <h2>${inRun ? 'Paused' : 'Settings'}</h2>
  ${asking ? '<div class="run"><p role="alert">Start again from round 1? This run will be gone.</p><button class="primary" data-act="menu">Keep playing</button><button data-act="restart-now">Restart</button></div>' : inRun ? `<div class="run"><button class="primary" data-act="resume">Resume</button>
    ${passing ? '' : '<button data-act="restart">Restart run</button>'}<button data-act="leave">${passing ? 'Leave' : 'Save and leave'}</button></div>` : ''}
  <div class="set">
    ${toggle('sound', 'Sound', !s.muted)}
    <div class="volume">${slider('music', 'Music', s.music)}${slider('effects', 'Effects', s.effects)}${slider('around', 'Surroundings', s.around)}</div>
    ${inRun ? '' : `<div class="one-of"><span id="tunes">Hear the tune for</span>${(Object.keys(SET_NAMES) as SetId[]).map((k) => `<button data-tune="${k}" aria-pressed="false" aria-describedby="tunes">${SET_NAMES[k]}</button>`).join('')}</div>`}
    ${toggle('shake', 'Screen shake', s.shake)}
    ${buzz ? toggle('buzz', 'Vibration', s.buzz) : ''}
    ${toggle('safeColours', 'Colour-blind friendly colours', s.safeColours)}
    ${choice('Text size', 'text', s.text, [[1, 'Normal'], [1.15, 'Large'], [1.3, 'Largest']])}
    ${choice('Picture', 'quality', s.quality, [['auto', 'Automatic'], ['best', 'Best'], ['light', 'Lighter']], s.quality === 'auto' && s.eased.level ? 'Lighter for now, to keep it smooth' : '')}
    <button class="again" data-act="coach">Show the beginner's guide ${inRun ? 'from here' : 'in my next run'}</button>
  </div>
  <dl class="keys">${KEYS.map(([k, t]) => `<div class="${k === 'Enter' ? 'key-only' : ''}"><dt>${kbd(k)}</dt><dd>${t}</dd></div>`).join('')}<div class="pad-only"><dt>${kbd('Stick')}</dt><dd>Move the pointer</dd></div><div class="pad-only"><dt>${kbd('Enter')}</dt><dd>Press, or hold to drag</dd></div></dl>
  ${inRun ? '' : `<div class="takeaway">${copyFrom ? `<p role="alert">Replace your album, achievements, settings and run with the copy from ${nice(copyFrom)}?</p><button class="primary" data-act="copy-drop">Keep what I have</button><button data-act="copy-use">Replace it all</button>`
    : '<p>Your progress is kept in this browser. Take a copy to move it somewhere else.</p><button data-act="copy-save">Save a copy</button><label class="as-button">Open a copy<input type="file" accept=".json,application/json" data-copy-file /></label>'}</div>
  <button class="primary close" data-act="close-page">Done</button>`}`;

// ------------------------------------------------------------------ album

export type AlbumTab = 'prints' | 'awards' | 'looks' | 'rivals' | 'pairs';
const TABS: [AlbumTab, string][] = [['prints', 'Prints'], ['awards', 'Achievements'], ['looks', 'Looks'], ['rivals', 'Rivals'], ['pairs', 'Secret pairs']];

export const nice = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function albumPage(tab: AlbumTab, p: Profile, prints: Print[]): string {
  const body: Record<AlbumTab, () => string> = {
    prints: () => `${runsLine(p)}${prints.length ? `<div class="prints">${prints.map((x) => `<figure class="print"><img src="${x.src}" alt="${escape(x.caption)}" loading="lazy" /><figcaption>${escape(x.caption)}<small>${nice(x.at)}</small></figcaption><button data-bin="${x.id}" aria-label="Throw away: ${escape(x.caption)}">Throw away</button></figure>`).join('')}</div>`
      : `<p class="empty">No prints yet. The last knockout of every battle you win is photographed. Keep the ones you like when the run ends. There is room for ${ALBUM_SIZE}.</p>`}`,
    awards: () => `<ul class="achievements">${ACHIEVEMENTS.map((a) => {
      const got = p.earned[a.id];
      const [n, goal] = a.progress(p, null);
      const gives = looksFrom(a.id);
      return `<li class="${got ? 'got' : ''}"><b>${a.name}</b><span>${a.text}</span>${got ? `<small>${nice(got)}</small>` : goal > 1 && n ? `<small>${n} of ${goal}</small>` : ''}
        ${gives.length ? `<em>${gives.map((l) => `${swatch(l)}${l.name}`).join('')}</em>` : ''}</li>`;
    }).join('')}</ul>`,
    looks: () => LOOK_KINDS.map((k) => `<section class="looks"><h3>${k.name}</h3><div role="radiogroup" aria-label="${k.name}">${LOOKS.filter((l) => l.kind === k.id).map((l) => {
      const open = unlocked(p, l.id);
      const by = ACHIEVEMENTS.find((a) => a.id === l.by);
      return `<button role="radio" aria-checked="${p.looks[k.id] === l.id}" data-look="${l.id}" ${open ? '' : 'disabled'}>${swatch(l)}<b>${l.name}</b>${open ? '' : `<span>${by!.name}: ${by!.text}</span>`}</button>`;
    }).join('')}</div></section>`).join(''),
    rivals: () => `<ul class="rivals">${RIVALS.map((r) => {
      const [won, lost] = p.rivals[r.id] ?? [0, 0];
      return `<li><img src="${portraitUrl(r.avatar)}" alt="" loading="lazy" /><div><b>${r.name}</b><span>${r.habit}</span></div><p><b>${won}</b> won<br /><b>${lost}</b> lost</p></li>`;
    }).join('')}</ul>`,
    pairs: () => `<p class="lead">Some cameras have history. Put the right two on the table together to find out.</p><ul class="pairs">${PAIRS.map((x) => {
      const found = p.pairs.includes(x.id);
      const face = (id: string) => `<img class="${found ? '' : 'dark'}" src="${portraitUrl(id)}" alt="${found ? unitDef(id).name : 'Unknown camera'}" />`;
      return `<li class="${found ? 'found' : ''}">${face(x.a)}${face(x.b)}<div><b>${found ? x.name : 'Not found yet'}</b>${found ? `<span>${x.text}</span>` : ''}</div></li>`;
    }).join('')}</ul>`,
  };
  const count = `${Object.keys(p.earned).length} of ${ACHIEVEMENTS.length}`;
  return page('Album', `<div role="tabpanel">${body[tab]()}</div>`,
    `<nav role="tablist">${TABS.map(([id, name]) => `<button role="tab" aria-selected="${id === tab}" data-tab="${id}">${name}${id === 'awards' ? ` <small>${count}</small>` : ''}</button>`).join('')}</nav>`);
}

function swatch(l: LookDef): string {
  if (l.kind === 'paper') return `<i class="swatch paper" aria-hidden="true">${PAPER_SETS[l.id].slice(0, 5).map(([, c]) => `<i style="background:${c}"></i>`).join('')}</i>`;
  if (l.kind === 'sticker') return `<i class="swatch pin" aria-hidden="true">${{ sticker_star: '★', sticker_heart: '♥', sticker_bolt: 'ϟ', sticker_smile: '☺' }[l.id] ?? ''}</i>`;
  return `<i class="swatch ${l.kind}" style="background:${l.colour ?? '#e6edf0'}" aria-hidden="true"></i>`;
}

function runsLine(p: Profile): string {
  if (!p.runs.length) return '';
  const wins = p.runs.filter((r) => r.place === 1).length;
  const best = Math.min(...p.runs.map((r) => r.place));
  return `<p class="lead">${p.runs.length} ${p.runs.length === 1 ? 'run' : 'runs'}, ${wins ? `${wins} won` : `best finish ${ordinal(best)}`}. ${p.battles} ${p.battles === 1 ? 'battle' : 'battles'} won.${p.wave ? ` Endless mode reached wave ${p.wave}.` : ''}</p>`;
}

// ------------------------------------------------------------------ the end of a run

export interface Ending {
  g: Game;
  me: Player;
  prints: Print[];
  kept: ReadonlySet<number>;
  /** Whether the lobby is still playing without you. */
  canWatch: boolean;
}

export function resultsPage({ g, me, prints, kept, canWatch }: Ending): string {
  const place = me.place ?? 1;
  const line = g.endless ? 'Every wave was stronger than the last.' : place === 1 ? 'Every other camera is back in its case.' : place <= 4 ? 'A strong showing. The podium was close.' : 'Back to the darkroom to try another team.';
  const order = [...g.players].sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || b.hp - a.hp);
  const s = g.stats;
  const star = Object.entries(s.damage).sort((a, b) => b[1] - a[1])[0];
  const facts: [string, string, string?][] = [];
  if (star) facts.push(['Best camera', `${unitDef(star[0]).name}, ${star[1].toLocaleString('en-GB')} damage and ${s.kills[star[0]] ?? 0} knockouts`, star[0]]);
  if (s.best) facts.push(['Biggest hit', `${s.best.n.toLocaleString('en-GB')} by ${unitDef(s.best.id).name}`, s.best.id]);
  if (s.closest) facts.push(['Closest win', `Round ${s.closest.round} against ${escape(s.closest.foe)}, with ${s.closest.left < 0.95 ? `${Math.max(1, Math.round(s.closest.left * 100))}% of one camera's health` : s.closest.left < 1.05 ? 'one camera' : `${s.closest.left.toFixed(1)} cameras' worth of health`} left`]);
  if (s.streak > 1) facts.push(['Longest streak', `${s.streak} wins in a row`]);
  const winner = place === 1;
  return `<h2>${g.endless ? `You reached wave ${g.endless}` : winner ? 'You won the shoot' : `You finished ${ordinal(place)}`}</h2><p>${line}</p>
    <div class="go">
      ${winner && !g.endless ? '<button class="primary" data-act="endless">Keep shooting</button>' : ''}
      <button class="${winner && !g.endless ? '' : 'primary'}" data-act="${g.daily ? 'daily' : 'new'}">${g.daily ? 'Shoot it again' : 'New game'}</button>
      ${canWatch ? '<button data-act="watch">Keep watching</button>' : ''}
      ${g.last && !g.spectating ? '<button data-act="replay">Watch the last battle again</button>' : ''}
      <button data-act="title">Back to title</button>
    </div>
    ${g.log.length > 1 && !g.endless ? healthChart(g, me) : ''}
    ${facts.length ? `<dl class="facts">${facts.map(([t, d, id]) => `<div>${id ? `<img src="${portraitUrl(id)}" alt="" />` : '<i></i>'}<dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>` : ''}
    ${prints.length ? `<h3>Click a frame to keep it in your album</h3><div class="contact">${prints.map((p) =>
      `<button data-keep="${p.id}" aria-pressed="${kept.has(p.id)}" title="${escape(p.caption)}"><img src="${p.src}" alt="${escape(p.caption)}" />${kept.has(p.id) ? PENCIL_RING : ''}</button>`).join('')}</div>` : ''}
    <div class="share">${g.daily ? '<button data-act="copy-daily">Copy your daily result</button>' : ''}
      ${g.tape.length ? `<label for="name">Your name</label><input id="name" maxlength="16" autocomplete="off" spellcheck="false" placeholder="A friend" /><button data-act="copy-team">Copy a team code for a friend</button>` : ''}</div>
    <ol>${order.map((q) => `<li class="${q === me ? 'me' : ''}"><img src="${portraitUrl(q.avatar)}" alt="" /><span>${escape(q.name)}</span>
      <span class="mini">${boardUnits(q).map((u) => `<img src="${portraitUrl(u.id)}" alt="${unitDef(u.id).name}" title="${unitDef(u.id).name}" />`).join('')}</span>
      <b>${q.place ? ordinal(q.place) : 'Still in'}</b></li>`).join('')}</ol>`;
}

const W = 640;
const H = 150;
const X = (i: number, n: number) => 26 + (i / Math.max(1, n - 1)) * (W - 70);
const Y = (hp: number) => 10 + (1 - Math.max(0, Math.min(100, hp)) / 100) * (H - 34);

/** Everyone's health over the run. Only your line is in colour; the rest are there to compare with. */
function healthChart(g: Game, me: Player): string {
  const n = g.log.length;
  const line = (id: number) => {
    // A line ends where its photographer went out.
    const out = g.log.findIndex((l) => l.hp[id] <= 0);
    return g.log.slice(0, out < 0 ? n : out + 1).map((l, i) => `${X(i, n).toFixed(1)},${Y(l.hp[id]).toFixed(1)}`).join(' ');
  };
  const last = g.log.findIndex((l) => l.hp[me.id] <= 0);
  const end = last < 0 ? n - 1 : last;
  const every = n > 14 ? 5 : n > 7 ? 2 : 1;
  return `<figure class="health"><figcaption>Health by round, you against everyone else</figcaption>
    <svg viewBox="0 0 ${W} ${H}" data-chart role="img" aria-label="Your health went from ${g.log[0].hp[me.id]} after round 1 to ${g.log[end].hp[me.id]} after round ${g.log[end].round}.">
      ${[0, 50, 100].map((v) => `<line class="grid" x1="26" x2="${W - 44}" y1="${Y(v)}" y2="${Y(v)}" /><text x="20" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${g.log.map((l, i) => (l.round % every === 0 || i === 0 ? `<text x="${X(i, n)}" y="${H - 4}" text-anchor="middle">${l.round}</text>` : '')).join('')}
      ${g.players.filter((p) => p !== me).map((p) => `<polyline class="other" points="${line(p.id)}" />`).join('')}
      <polyline class="mine" points="${line(me.id)}" />
      <circle class="dot" cx="${X(end, n)}" cy="${Y(g.log[end].hp[me.id])}" r="4.500" />
      <text class="you" x="${X(end, n) + 9}" y="${Y(g.log[end].hp[me.id]) + 4}">You</text>
      <line class="cross" y1="6" y2="${H - 22}" visibility="hidden" />
    </svg><output hidden></output></figure>`;
}

/** Show the round under the pointer: who you met, how it went, and where that left you. */
export function chartHover(svg: SVGSVGElement, clientX: number | null, g: Game, me: Player) {
  const out = svg.parentElement!.querySelector('output')!;
  const cross = svg.querySelector('.cross')!;
  if (clientX === null) {
    out.hidden = true;
    cross.setAttribute('visibility', 'hidden');
    return;
  }
  const box = svg.getBoundingClientRect();
  const n = g.log.length;
  const x = ((clientX - box.left) / box.width) * W;
  const i = Math.max(0, Math.min(n - 1, Math.round(((x - 26) / (W - 70)) * (n - 1))));
  const l = g.log[i];
  const at = X(i, n);
  cross.setAttribute('x1', String(at));
  cross.setAttribute('x2', String(at));
  cross.setAttribute('visibility', 'visible');
  const rank = 1 + l.hp.filter((h) => h > l.hp[me.id]).length;
  out.innerHTML = `<b>Round ${l.round}</b> ${l.foe ? `${l.won ? 'Beat' : l.won === null ? 'Drew with' : 'Lost to'} ${escape(l.foe)}. ` : ''}${l.hp[me.id]} health, ${ordinal(rank)} of ${l.hp.length}.`;
  out.style.left = `${Math.max(18, Math.min(82, (at / W) * 100))}%`;
  out.hidden = false;
}
