/** Runs that are different: with a twist, against a friend's team, or a battle somebody sent. */
import type { Profile } from '../app/profile';
import { TWISTS, twistOfWeek } from '../data/twists';
import { cardUrl } from '../render/assets';
import { ordinal } from './text';

/** Days until the next one, in words. */
const leftOf = (week: number, now: number) => {
  const days = Math.ceil(((week + 1) * 7 - 3) - now / 864e5);
  return days <= 1 ? 'Until tonight' : `For ${days} more days`;
};

export function specialPage(p: Profile, problem = '', now = Date.now()): string {
  const { week, twist } = twistOfWeek(now);
  const best = p.weeks[week];
  return `<header><h2>Special runs</h2><button data-act="close-page">Back</button></header>
  <div class="special">
    <section class="week"><img src="${cardUrl(`twist_${twist.id}`)}" alt="" /><h3>${twist.name}</h3><p>${twist.text}</p><p class="soft">This week's special. The same run for everybody. ${leftOf(week, now)}.${best ? ` Your best is ${ordinal(best)}.` : ''}</p><button class="primary" data-act="week">Play this week's run</button></section>
    <section><h3>Or pick a twist yourself</h3><ul class="twists">${TWISTS.map((t) => `<li><button data-twist="${t.id}"><img src="${cardUrl(`twist_${t.id}`)}" alt="" /><b>${t.name}</b><span>${t.text}</span></button></li>`).join('')}</ul></section>
    <section class="aside"><img src="${cardUrl('page_board')}" alt="" /><h3>The daily shoot</h3><p>See how others did today, or play it from the title screen and send in your own result.</p><button data-act="board">Today's board</button></section>
    <section><h3>Got a code?</h3>
      <form class="friend" data-form="friend">
        <label for="code">Paste a team code to have a friend's team sit at your table, or a battle code to watch that battle</label>
        <textarea id="code" name="code" rows="2" spellcheck="false" autocomplete="off" placeholder="AF1.… / AB1.…"></textarea>
        ${problem ? `<p class="problem" role="alert">${problem}</p>` : ''}
        <button class="primary">Use this code</button>
      </form>
      <p class="soft">You get a team code at the end of a run, and a battle code from the report after any battle.</p></section>
  </div>`;
}
