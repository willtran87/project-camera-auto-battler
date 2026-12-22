import { TWIST_BY_ID } from '../data/twists';
import { unitDef } from '../data/units';
import { boardUnits } from '../game/state';
import type { Game, Player } from '../game/state';
import { portraitUrl } from '../render/assets';
import { ordinal } from '../ui/text';
import type { Print } from './photos';
import { tr } from '../ui/words';

const W = 1200;
const H = 675;
const COST = ['', '#8a979e', '#3f8f4f', '#2c6fc4', '#8a4fc0', '#d18a10'];
const FONT = '"Barlow Semi Condensed", sans-serif';

const load = (src: string) => new Promise<HTMLImageElement | null>((done) => {
  const i = new Image();
  i.onload = () => done(i);
  i.onerror = () => done(null);
  i.src = src;
});

/** One picture that says how a run went: the place, the team, a print and how every round ended. */
export async function posterOf(g: Game, me: Player, print: Print | null): Promise<HTMLCanvasElement> {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d')!;
  const team = boardUnits(me).sort((a, b) => unitDef(b.id).cost - unitDef(a.id).cost || b.star - a.star);
  const [faces, photo] = await Promise.all([Promise.all(team.map((u) => load(portraitUrl(u.id)))), print ? load(print.src) : null, document.fonts.load(`700 40px ${FONT}`)]);
  const text = (s: string, px: number, at: [number, number], color = '#14181b', weight = 600, align: CanvasTextAlign = 'left') => {
    x.font = `${weight} ${px}px ${FONT}`;
    x.textAlign = align;
    x.fillStyle = color;
    x.fillText(tr(s), ...at);
  };
  // A light table, with the edge of its casing along the bottom.
  x.fillStyle = '#eef3f5';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#20262b';
  x.fillRect(0, H - 74, W, 74);

  const place = me.place ?? 1;
  text(g.endless ? `Wave ${g.endless}` : place === 1 ? 'Won the shoot' : `Finished ${ordinal(place)}`, 92, [56, 124], '#14181b', 700);
  const what = [`${{ auto: 'Auto', program: 'Program', manual: 'Manual' }[g.mode]}${g.push ? ` +${g.push}` : ''}`, g.quick ? 'quick run' : '', g.twist ? TWIST_BY_ID[g.twist]?.name ?? '' : '', g.daily ? `daily shoot of ${g.daily}` : ''].filter(Boolean).join(', ');
  text([`${what}.`, `${g.log.filter((l) => l.won).length} battles won, ${g.log.filter((l) => l.won === false).length} lost.`].join(' '), 30, [58, 172], '#4c5a63', 500);

  // The print, taped on at a slight angle.
  if (photo) {
    x.save();
    x.translate(985, 196);
    x.rotate(0.045);
    x.shadowColor = 'rgb(15 22 28 / 0.4)';
    x.shadowBlur = 26;
    x.shadowOffsetY = 8;
    x.fillStyle = '#fdfdfa';
    x.fillRect(-150, -160, 300, 350);
    x.shadowColor = 'transparent';
    const s = Math.min(photo.width, photo.height);
    x.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, -134, -144, 268, 268);
    x.fillStyle = 'rgb(212 50 44 / 0.85)';
    x.fillRect(-52, -178, 104, 30);
    x.restore();
  }

  // The team, as slides.
  const wide = photo ? 740 : 1088;
  const per = Math.min(Math.max(5, Math.ceil(team.length / 2)), 6);
  const w = Math.min(138, (wide - 14 * (per - 1)) / per);
  const h = w * 1.16;
  const top = team.length > per ? 210 : 280;
  team.forEach((u, i) => {
    const [px, py] = [56 + (i % per) * (w + 14), top + Math.floor(i / per) * (h + 14)];
    x.fillStyle = '#fff';
    x.beginPath();
    x.roundRect(px, py, w, h, 8);
    x.fill();
    x.fillStyle = COST[unitDef(u.id).cost];
    x.globalAlpha = 0.82;
    x.fillRect(px + 7, py + 7, w - 14, w * 0.74);
    x.globalAlpha = 1;
    const f = faces[i];
    if (f) x.drawImage(f, px + (w - w * 0.8) / 2, py + 4, w * 0.8, w * 0.8);
    text('★'.repeat(u.star), 21, [px + w / 2, py + w * 0.78 + 14], u.star === 3 ? '#c98a00' : '#5d6870', 700, 'center');
    let px2 = 19;
    x.font = `600 ${px2}px ${FONT}`;
    while (x.measureText(unitDef(u.id).name).width > w - 12 && px2 > 11) x.font = `600 ${--px2}px ${FONT}`;
    text(unitDef(u.id).name, px2, [px + w / 2, py + h - 10], '#14181b', 600, 'center');
  });

  // Every round, as a strip of film.
  const rounds = g.log.slice(-30);
  rounds.forEach((l, i) => {
    x.fillStyle = l.won ? '#58b368' : l.won === null ? '#e3b341' : '#d4524a';
    x.fillRect(56 + i * 24, H - 48, 18, 22);
  });
  text('Autofocus', 40, [W - 56, H - 24], '#fff', 700, 'right');
  return c;
}
