import { unitDef } from '../data/units';
import { portraitUrl } from '../render/assets';
import { stars } from './cards';
import type { KeptRow, Story } from './report';
import { turningPoint } from './report';
import { page } from './sheets';
import { escape } from './text';

const [W, H, L, R, T, B] = [900, 260, 44, 118, 16, 34];
const seconds = (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'second' : 'seconds'}`;

/** What decided it, in a sentence. */
export function verdict(s: Story): string {
  const t = turningPoint(s);
  if (!t) return 'Neither side ever got the better of the other.';
  const mine = s.winner === 0;
  const them = escape(s.foe);
  const when = seconds(t.at);
  if (t.fall) {
    const who = unitDef(t.fall.id).name;
    const by = t.fall.by ? unitDef(t.fall.by).name : '';
    const what = t.fall.team === 0 ? (by ? `your ${who} went down to their ${by}` : `your ${who} went down`) : by ? `their ${who} went down to your ${by}` : `their ${who} went down`;
    if (t.behind) return `After ${when}, ${what}. ${mine ? 'From then on you were ahead for good.' : `From then on ${them} was ahead for good.`}`;
    return `${mine ? 'You were ahead all along.' : `${them} was ahead all along.`} After ${when}, ${what}. That settled it.`;
  }
  if (t.behind) return mine ? `You took the lead after ${when} and never gave it back.` : `${them} took the lead after ${when} and never gave it back.`;
  return mine ? `You were ahead from the start and pulled away after ${when}.` : `${them} was ahead from the start and pulled away after ${when}.`;
}

function chart(s: Story): string {
  const first = s.course[0].left.map((n) => Math.max(1, n));
  const share = (i: number, team: number) => Math.min(1.1, s.course[i].left[team] / first[team]);
  const x = (at: number) => L + (at / Math.max(1, s.time)) * (W - L - R);
  const y = (k: number) => T + (1 - Math.max(0, k) / 1.1) * (H - T - B);
  const line = (team: number) => s.course.map((p, i) => `${x(p.at).toFixed(1)},${y(share(i, team)).toFixed(1)}`).join(' ');
  const t = turningPoint(s);
  const step = s.time > 45 ? 15 : s.time > 24 ? 10 : 5;
  const last = s.course.length - 1;
  const names = ['You', s.foe.length > 14 ? `${s.foe.slice(0, 13)}…` : s.foe];
  // Names at the ends of the lines, kept apart.
  const ends = [0, 1].map((team) => y(share(last, team)));
  if (Math.abs(ends[0] - ends[1]) < 18) ends[ends[0] < ends[1] || (ends[0] === ends[1] && s.winner === 0) ? 0 : 1] = Math.max(T + 6, Math.max(...ends) - 18);
  return `<figure class="health story"><figcaption>Health left, as a share of what each side started with</figcaption>
    <ul class="legend"><li class="us">You</li><li class="them">${escape(s.foe)}</li><li class="fall">A knockout</li></ul>
    <svg viewBox="0 0 ${W} ${H}" data-story role="img" aria-label="${escape(verdict(s))}">
      ${[0, 0.5, 1].map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" /><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')}
      ${Array.from({ length: Math.floor(s.time / step) + 1 }, (_, i) => `<text x="${x(i * step)}" y="${H - 10}" text-anchor="middle">${i * step}s</text>`).join('')}
      ${t ? `<line class="turn" x1="${x(t.at)}" x2="${x(t.at)}" y1="${T - 6}" y2="${H - B}" /><text class="you" x="${x(t.at) + (x(t.at) > W * 0.62 ? -7 : 7)}" y="${T + 4}" text-anchor="${x(t.at) > W * 0.62 ? 'end' : 'start'}">Turning point</text>` : ''}
      <polyline class="them" points="${line(1)}" /><polyline class="us" points="${line(0)}" />
      ${s.falls.map((f) => {
        const i = Math.min(last, s.course.findIndex((p) => p.at >= f.at) < 0 ? last : s.course.findIndex((p) => p.at >= f.at));
        const [cx, cy] = [x(f.at), y(share(i, f.team))];
        return `<g class="fall ${f.team ? 'them' : 'us'}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><circle r="5.500" /><path d="M-2.600-2.600 2.600 2.600M2.600-2.600-2.600 2.600" /></g>`;
      }).join('')}
      ${[0, 1].map((team) => `<text class="you" x="${W - R + 9}" y="${ends[team] + 4}">${escape(names[team])}</text>`).join('')}
      <line class="cross" y1="${T}" y2="${H - B}" visibility="hidden" />
    </svg><output hidden></output></figure>`;
}

export function storyPage(s: Story, rows: readonly KeptRow[], why: string): string {
  const head = s.winner === null ? `You and ${escape(s.foe)} knocked each other out` : s.winner === 0 ? `You beat ${escape(s.foe)}` : `${escape(s.foe)} won`;
  return page(head, `<div class="battle-story"><p class="lead">${verdict(s)}${why ? ` ${why}` : ''}</p>${chart(s)}
    <div class="tallies">${[0, 1].map((team) => `<table><caption>${team ? escape(s.foe) : 'You'}</caption><thead><tr><th scope="col">Camera</th><th scope="col">Dealt</th><th scope="col">Taken</th><th scope="col">Healed</th><th scope="col">Knockouts</th><th scope="col">Lasted</th></tr></thead><tbody>
      ${rows.filter((r) => r.team === team).map((r) => `<tr><th scope="row"><img src="${portraitUrl(r.id)}" alt="" /><span>${unitDef(r.id).name} ${stars(r.star)}</span></th><td>${r.dealt.toLocaleString('en-GB')}</td><td>${r.taken.toLocaleString('en-GB')}</td><td>${r.healed.toLocaleString('en-GB')}</td><td>${r.kills}</td><td>${r.fell === null ? 'To the end' : `${Math.round(r.fell)}s`}</td></tr>`).join('')}</tbody></table>`).join('')}</div></div>`,
  '<button data-act="replay">Watch it again</button><button data-act="copy-battle">Copy as a code</button>');
}

/** Show the moment under the pointer: what each side had left, and who had just gone down. */
export function storyHover(svg: SVGSVGElement, clientX: number | null, s: Story) {
  const out = svg.parentElement!.querySelector('output')!;
  const cross = svg.querySelector('.cross')!;
  if (clientX === null) {
    out.hidden = true;
    return cross.setAttribute('visibility', 'hidden');
  }
  const box = svg.getBoundingClientRect();
  const at = Math.max(0, Math.min(s.time, (((clientX - box.left) / box.width) * W - L) / (W - L - R) * s.time));
  const p = s.course.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a));
  const x = L + (p.at / Math.max(1, s.time)) * (W - L - R);
  for (const k of ['x1', 'x2']) cross.setAttribute(k, String(x));
  cross.setAttribute('visibility', 'visible');
  const pct = (team: 0 | 1) => `${Math.round((p.left[team] / Math.max(1, s.course[0].left[team])) * 100)}%`;
  const fell = s.falls.filter((f) => Math.abs(f.at - p.at) <= 0.5).map((f) => (f.team ? `their ${unitDef(f.id).name} went down` : `your ${unitDef(f.id).name} went down`));
  out.innerHTML = `<b>${p.at.toFixed(1)}s</b> ${[`<span>You ${pct(0)}</span>`, `<span>${escape(s.foe)} ${pct(1)}</span>`, ...fell.map((f) => `<span>${f}</span>`)].join(', ')}`;
  out.style.left = `${Math.max(16, Math.min(84, (x / W) * 100))}%`;
  out.hidden = false;
}
