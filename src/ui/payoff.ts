import { portraitUrl } from '../render/assets';
import { escape, lcd } from './text';

export interface Payoff {
  name: string;
  avatar: string;
  /** Health before and what each shot takes. The first is what every loss costs; the rest come from the winner's survivors. */
  hp: number;
  hits: { x: number; y: number; n: number }[];
  /** Whether it is you on the card. */
  mine: boolean;
  quip?: string;
  speed: number;
}

/**
 * The winner's cameras take their shots at the loser's portrait, and the health runs down with
 * each one. Resolves when it is over; calling the returned `skip` ends it at once.
 */
export function payoff(root: HTMLElement, o: Payoff, onHit: (i: number, total: number) => void): { done: Promise<void>; skip: () => void } {
  const card = document.createElement('div');
  card.className = `faceoff ${o.mine ? 'mine' : ''}`;
  card.innerHTML = `<img src="${portraitUrl(o.avatar)}" alt="" /><div><b>${escape(o.name)}</b><p class="lcd small">${lcd(String(o.hp))}</p></div>${o.quip ? `<q>${o.quip}</q>` : ''}`;
  root.append(card);
  let skip = () => {};
  const skipped = new Promise<void>((r) => (skip = r));
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms / o.speed));
  const less = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hp = o.hp;
  const total = o.hits.reduce((s, h) => s + h.n, 0);
  const show = () => (card.querySelector('.lcd')!.innerHTML = lcd(String(Math.max(0, hp))));

  const run = async () => {
    await wait(320);
    const to = card.querySelector('img')!.getBoundingClientRect();
    const target = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
    await Promise.all(o.hits.map(async (h, i) => {
      await wait(i * 120);
      const b = document.createElement('i');
      b.className = 'tracer';
      root.append(b);
      const angle = Math.atan2(target.y - h.y, target.x - h.x);
      const place = (p: { x: number; y: number }) => `translate(${p.x}px,${p.y}px) rotate(${angle}rad)`;
      await b.animate([{ transform: place(h) }, { transform: place(target) }], { duration: 230 / o.speed, easing: 'cubic-bezier(.5,0,1,.7)' }).finished.catch(() => {});
      b.remove();
      hp -= h.n;
      show();
      onHit(i, o.hits.length);
      const n = document.createElement('span');
      n.className = 'taken';
      n.textContent = `-${h.n}`;
      n.style.setProperty('--x', `${(i % 5) * 1.3 - 2.6}rem`);
      card.append(n);
      if (!less) card.animate([{ translate: '0 0' }, { translate: '0.6rem -0.2rem' }, { translate: '-0.4rem 0.2rem' }, { translate: '0 0' }], { duration: 150 });
    }));
    await wait(hp <= 0 ? 1100 : 620);
  };
  const done = Promise.race([run(), skipped]).then(() => {
    hp = o.hp - total;
    show();
    card.classList.add('leaving');
    root.querySelectorAll('.tracer').forEach((t) => t.remove());
    setTimeout(() => card.remove(), 200);
  });
  return { done, skip };
}
