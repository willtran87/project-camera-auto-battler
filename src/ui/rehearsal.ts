import { ASSIGNMENTS, PERKS } from '../data/choices';
import { ITEMS } from '../data/items';
import { UNITS } from '../data/units';
import { portraitUrl } from '../render/assets';
import { unitCard } from './cards';
import { jobChoice, kitChoice, perkChoice } from './sheets';

/**
 * Some of what the first battle and the choices after it put over the picture. The first time a browser meets a
 * kind of shadow, gradient or cut-out it has to work out how to draw it, and the whole page waits for that, for as
 * long as a third of a second. Behind the closed shutter before the first battle nobody notices.
 */
export function rehearsal(): string {
  // One picture stands in for all of them, so that no more than that is fetched.
  const picture = portraitUrl(UNITS[0].id);
  const sheet = (html: string) => `<div class="sheet choice show">${html}</div>`;
  return `<div class="run-through" translate="no">
    <div class="plate battle team0"><div class="top"><span class="stars s1">★</span><span class="stars s2">★</span><span class="stars s3">★</span></div><div class="hp"><i style="width:50%"></i><s style="width:20%"></s></div><div class="mp"><i style="width:50%"></i></div></div>
    <span class="float">0</span><span class="float crit">0</span><span class="float name">0</span>
    <div class="card">${unitCard({ id: UNITS[0].id, star: 3, items: [] })}</div>
    <div class="banner show with-print"><figure class="print developing"><canvas width="8" height="6"></canvas></figure><div><h2>0</h2></div></div>
    ${sheet(kitChoice(ITEMS.slice(0, 3).map((x) => x.id), new Set()))}
    ${sheet(perkChoice(PERKS.slice(0, 3).map((x) => x.id)))}
    ${sheet(jobChoice(ASSIGNMENTS.slice(0, 4).map((x) => x.id), ''))}
  </div>`.replace(/ src="[^"]*"/g, ` src="${picture}"`).replace(/ (data-[\w-]+|id)="[^"]*"/g, '');
}
