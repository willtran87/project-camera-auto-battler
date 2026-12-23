/** Everything there is to know, taken from the same data the game runs on, so that it can't fall behind. */
import { ASSIGNMENTS, PERKS } from '../data/choices';
import { ALL_ITEMS, ITEM_BY_ID } from '../data/items';
import { MASTERY } from '../data/mastery';
import { TRAITS } from '../data/traits';
import { TWISTS } from '../data/twists';
import type { TraitId } from '../data/types';
import { UNITS } from '../data/units';
import { SHOP_ODDS, WILD_NAMES, XP_TO_NEXT } from '../game/state';
import { itemUrl } from '../render/assets';
import { STATUS, traitIcon } from './icons';
import { escape, kbd } from './text';
import { tr } from './words';

interface Entry {
  title: string;
  body: string;
  picture?: string;
}
interface Chapter {
  title: string;
  entries: Entry[];
}

const e = (title: string, body: string, picture?: string): Entry => ({ title, body, picture });
const used = (Object.keys(TRAITS) as TraitId[]).filter((t) => UNITS.some((u) => u.brand === t || (u.classes as TraitId[]).includes(t)));

const chapters = (): Chapter[] => [
  { title: 'A run', entries: [
    e('What you are trying to do', 'Eight photographers sit at the table. Every round you meet one of them, and your cameras fight theirs by themselves. Whoever loses a battle loses health. The last one with any health left wins.'),
    e('Losing health', 'A loss costs a little for the round you are in, and more for every camera of theirs that is still standing. Stronger cameras cost you more.'),
    e('Special rounds', `Now and then everyone meets something else than a rival: ${Object.values(WILD_NAMES).join(', ')}. Win and there is something to take home. Twice in a run you choose what comes next.`),
    e('Quick runs', 'About 10 rounds instead of 20. Kit, perks, markets and bosses all come sooner.'),
    e('Difficulty', 'On Auto rivals level late and losing costs half as much health. Program is the balanced one. On Manual they plan ahead. Win on Manual to open harder tiers.'),
  ] },
  { title: 'The shop', entries: [
    e('Buying cameras', `Click a slide to buy that camera. New slides cost 2 gold. The slides are new every round unless you keep them. <span class="with-key">The number keys buy slides, and ${kbd('D')} deals new ones.</span>`),
    e('Two and three stars', 'Three of the same camera with the same number of stars become one with a star more. Two stars nearly double its health and attack.'),
    e('The case and the table', 'Cameras wait in the case until you drag them onto the left half of the paper. Your level is how many you may field.'),
    e('Selling', `Drag a camera over the shop to sell it. <span class="with-key">${kbd('E')} sells the camera under the pointer, and ${kbd('Z')} takes the last sale back.</span>`),
    e('Gold and interest', 'You are paid every round. Every 10 gold you keep pays 1 more, up to 5. A row of wins pays extra, and so does a row of losses.'),
    e('Experience and levels', `Buying experience raises your level. That means one more camera on the table and better slides. It takes ${Object.values(XP_TO_NEXT).filter((n) => n > 0).join(', ')} points for each next level.`),
    e('What turns up', `Dear cameras are rare at first. At level 5 the chances for 1 to 5 gold are ${SHOP_ODDS[5].map((n) => `${n}%`).join(', ')}. At level 9 they are ${SHOP_ODDS[9].map((n) => `${n}%`).join(', ')}. There are only so many copies of each camera, for everyone together.`),
    e('Flea market', 'Everyone picks one camera from the same table. Whoever has the least health goes first.'),
  ] },
  { title: 'A battle', entries: [
    e('Who attacks whom', 'A camera goes for the nearest enemy. Range is how many hexagons away it can shoot. Those with range 1 have to walk up, so put them in front.'),
    e('Exposure', 'The blue bar. It fills with every attack made and every hit taken. When it is full the camera uses its ability.'),
    e('Shots and flash', 'Ordinary attacks do shot damage, which armor softens. Most abilities do flash damage, which coating softens. 100 of either halves the damage.'),
    e('Overtime', 'When a battle takes too long, every hit starts to land harder and harder until it is over.'),
    e('Marks on the table', 'Whoever stands under the softbox gains exposure, in the shade takes less damage, and on the apple box deals more. The same marks are on both sides.'),
    e('Signs over a camera', `<span class="sign-list">${Object.entries(STATUS).map(([k, s]) => `<span><span class="signs"><span class="${k}">${s.icon}</span></span>${s.name}</span>`).join('')}</span>`),
  ] },
  { title: 'Traits', entries: used.map((t) => e(TRAITS[t].name, `${TRAITS[t].text} ${TRAITS[t].levels.map((l) => `<b>${l.need}</b> ${l.text}`).join('. ')}.`.replace('..', '.'), traitIcon(t))) },
  { title: 'Kit', entries: [
    e('Wearing kit', 'Drag kit onto a camera. It holds three pieces and keeps them until you sell it. Two plain pieces on one camera join into something better.'),
    ...ALL_ITEMS.map((i) => e(i.name, `${i.text}${i.from ? ` <span>Made from ${i.from.map((f) => ITEM_BY_ID[f].name.toLowerCase()).join(' and ')}.</span>` : ''}`, `<img src="${itemUrl(i.id)}" alt="" loading="lazy" />`)),
  ] },
  { title: 'Perks', entries: PERKS.map((p) => e(p.name, p.text)) },
  { title: 'Assignments', entries: [e('How they work', 'With every new roll of paper you choose a job that changes the rules for everyone until the next roll.'), ...ASSIGNMENTS.map((a) => e(a.name, a.text))] },
  { title: 'Other ways to play', entries: [
    e('Special runs', 'Every week there is one run with a twist that is the same for everybody. You can also pick a twist yourself.'),
    e('The daily shoot', 'One run a day, the same for everybody. If your game is connected to a server you can send in your result and see how others did.'),
    e('Playing with friends', 'Up to eight people can share a table. One starts it and passes on the code, the others join with it, and rivals fill the empty seats. Everybody shops at the same time, and the battles begin when all are ready or the time is up.'),
    e('Puzzles', 'A battle that is lost unless you set it up right. Nothing is left to luck, so the same set-up always ends the same way.'),
    e('Codes', 'A team code seats your team at the table of a friend. A battle code lets somebody else watch one of your battles.'),
  ] },
  { title: 'Getting better known', entries: [
    e('Mastery', `Every camera remembers its battles, its wins and its knockouts. At ${MASTERY.map((m) => m.points).join(', ')} points it gets a finish that only this camera can wear.`),
    e('Achievements and looks', 'Achievements unlock finishes, straps, pins and paper. Choose them in the album.'),
    e('Photo mode', 'Walk round the table during a run and take pictures for your album, or save them to a file. You find it in the menu.'),
  ] },
  { title: 'Twists', entries: TWISTS.map((t) => e(t.name, t.text)) },
];

/** What somebody reading it sees, in their own language. */
const bare = (html: string) => html.split(/<[^>]*>/).map(tr).join(' ').toLowerCase();

export function howtoPage(find: string): string {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const all = chapters();
  const shown = all.map((c) => ({ ...c, entries: words.length ? c.entries.filter((x) => { const t = bare(`${c.title} ${x.title} ${x.body}`); return words.every((w) => t.includes(w)); }) : c.entries })).filter((c) => c.entries.length);
  const n = shown.reduce((s, c) => s + c.entries.length, 0);
  return `<header><h2>How it works</h2><label class="find">Search <input id="find" type="search" autocomplete="off" spellcheck="false" value="${escape(find)}" /></label><button data-act="close-page">Back</button></header>
    <div class="answers"><p class="aloud" role="status">${words.length ? `${n} found` : ''}</p>${shown.length ? shown.map((c) => `<section><h3>${c.title}</h3><dl>${c.entries.map((x) => `<div class="${x.picture ? 'with' : ''}">${x.picture ?? ''}<dt>${x.title}</dt><dd>${x.body}</dd></div>`).join('')}</dl></section>`).join('')
      : `<p class="empty">Nothing about "${escape(find)}". Try one word, such as armor or interest.</p>`}</div>`;
}
