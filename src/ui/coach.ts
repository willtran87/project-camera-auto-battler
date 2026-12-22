import type { Game, Player } from '../game/state';
import { boardUnits, teamSize } from '../game/state';

/** What the guide can see when deciding whether a step is over. */
export interface Lesson {
  g: Game;
  me: Player;
  battle: boolean;
}

interface Step {
  id: string;
  /** What to point at: part of the page, or the case of cameras on the table. */
  at: string | 'case' | 'front';
  text: string;
  /** The first moment it makes sense. */
  when: (l: Lesson) => boolean;
  /** Moves on by itself once this holds. Without it, there is a button. */
  done?: (l: Lesson) => boolean;
}

export const STEPS: Step[] = [
  { id: 'buy', at: '.slides', text: 'These slides are for sale. Click one to buy that camera.', when: (l) => !l.battle, done: (l) => l.me.units.length > 0 },
  { id: 'more', at: '.slides', text: 'You can field three cameras to start with. Buy two more.', when: (l) => !l.battle, done: (l) => l.me.units.length >= 3 || !l.me.shop.some((s) => s) || l.me.gold < 1 || l.battle },
  { id: 'place', at: 'case', text: 'Your cameras wait in this case. Drag them onto the left half of the paper.', when: (l) => !l.battle, done: (l) => l.battle || boardUnits(l.me).length >= Math.min(teamSize(l.me), l.me.units.length) },
  { id: 'front', at: 'front', text: 'Cameras with a range of 1 belong here, nearest the enemy. The rest are safer behind them. Click a camera to see its range.', when: (l) => !l.battle },
  { id: 'fight', at: '.release', text: 'Press the shutter when your team is ready.', when: (l) => !l.battle, done: (l) => l.battle || l.g.round > 1 },
  { id: 'watch', at: '.lobby', text: 'They fight on their own. The blue bar is exposure. When it is full, that camera uses its ability.', when: (l) => l.battle, done: (l) => !l.battle },
  { id: 'traits', at: '.traits', text: 'Cameras that share a brand or a class switch on traits. Click a strip of tape to see what it gives you.', when: (l) => !l.battle && l.g.round >= 2 },
  { id: 'kit', at: '.kit', text: 'Drag this kit onto a camera. Some pieces join into something better when one camera has both.', when: (l) => !l.battle && l.me.kit.length > 0, done: (l) => !l.me.kit.length || l.g.round > 4 },
  { id: 'three', at: '.slides', text: 'Three of the same camera become one with two stars, and it is far stronger. A red ring marks a slide that completes a set.', when: (l) => !l.battle && l.g.round >= 2 },
  { id: 'interest', at: '.purse', text: 'Every 10 gold you keep pays 1 more each round, up to 5. Saving is a strategy too.', when: (l) => !l.battle && l.g.round >= 3 },
  { id: 'level', at: '[data-act="xp"]', text: 'Experience raises your level. Each level is one more camera on the table, and better slides.', when: (l) => !l.battle && l.g.round >= 3 },
  { id: 'scout', at: '.lobby .next', text: "This is who you meet next. Click anyone to see their team and how they like to play. That's everything. Good luck!", when: (l) => !l.battle && l.g.round >= 3 },
];

/** Points at one thing at a time during the first run. */
export class Coach {
  private readonly el: HTMLElement;
  private i = 0;
  private shownFor = '';

  constructor(root: HTMLElement, private readonly locate: (at: 'case' | 'front') => { x: number; y: number }, private readonly over: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'coach';
    this.el.setAttribute('role', 'status');
    this.el.hidden = true;
    root.append(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.coach === 'skip') this.finish();
      else this.i++;
      this.hide();
    });
  }

  private hide() {
    this.el.hidden = true;
    this.shownFor = '';
  }

  finish() {
    this.i = STEPS.length;
    this.hide();
    this.el.remove();
    this.over();
  }

  /** Look at where the run is and show, move or hide the bubble. `quiet` hides it, such as while a choice is open. */
  update(l: Lesson, quiet: boolean) {
    while (this.i < STEPS.length && STEPS[this.i].done?.(l)) this.i++;
    if (this.i >= STEPS.length) return this.finish();
    const step = STEPS[this.i];
    if (quiet || !step.when(l)) return this.hide();
    let target: { x: number; y: number; up: boolean } | null = null;
    if (step.at === 'case' || step.at === 'front') target = { ...this.locate(step.at), up: step.at === 'case' };
    else {
      const r = document.querySelector(step.at)?.getBoundingClientRect();
      if (r && r.width) {
        // Above things at the bottom of the screen, below things at the top.
        const up = r.top > innerHeight * 0.5;
        target = { x: r.left + r.width / 2, y: up ? r.top : Math.min(r.bottom, r.top + 220), up };
      }
    }
    if (!target) return this.hide();
    if (this.shownFor !== step.id) {
      this.shownFor = step.id;
      this.el.innerHTML = `<p>${step.text}</p><div>${step.done ? '' : '<button data-coach="next">Got it</button>'}<button class="quiet" data-coach="skip">Skip the guide</button></div>`;
      this.el.hidden = false;
    }
    const w = this.el.offsetWidth;
    const h = this.el.offsetHeight;
    const x = Math.max(10, Math.min(innerWidth - w - 10, target.x - w / 2));
    const y = Math.max(10, Math.min(innerHeight - h - 10, target.up ? target.y - h - 18 : target.y + 18));
    this.el.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
    this.el.style.setProperty('--tip', `${Math.max(20, Math.min(w - 20, target.x - x)).toFixed(0)}px`);
    this.el.classList.toggle('up', target.up);
  }
}
