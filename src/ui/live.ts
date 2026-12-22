/** Playing with friends: the way in, the table before a game, and who is ready during one. Also the daily board. */
import { cardUrl, portraitUrl } from '../render/assets';
import { FACES } from '../game/state';
import { page } from './sheets';
import { escape, ordinal } from './text';

export interface Lobby { code: string; me: number; host: number; names: string[]; here: boolean[]; quick: boolean; playing: boolean }

const beside = (id: string) => `<img class="beside" src="${cardUrl(id)}" alt="" />`;
const problemLine = (p: string) => (p ? `<p class="problem" role="alert">${escape(p)}</p>` : '');

export const lookingPage = (title: string) => page(title, '<p class="lead" role="status">Looking for the server.</p>');

/** Nobody answers where the game came from. */
export const noServerPage = (title: string, address: string, problem = '', wants = 'friends') => page(title, `
  <div class="door">
    <section><h3>This needs a server</h3>
      <p>Everything else in Autofocus works without one. If a friend runs a server, put its address here.</p>
      <form class="friend" data-form="server" data-wants="${wants}">
        <label for="server">Address of the server</label>
        <input id="server" name="server" value="${escape(address)}" inputmode="url" spellcheck="false" autocomplete="off" placeholder="https://" />
        ${problemLine(problem)}
        <button class="primary">Connect</button>
      </form></section>
    <section><h3>Or run it yourself</h3>
      <p>The server comes with the game. In the game's folder, run <code>npm run serve -- --host 0.0.0.0</code>. Friends on the same network can then open the address of your computer.</p></section>
  </div>`);

/** Start a table, or sit down at one. */
export const doorPage = (name: string, code: string, elsewhere: string | null, problem = '') => page('Play with friends', `
  <p class="lead">Two to eight people, each on their own screen, in the same run. Rivals fill the empty seats.</p>
  ${problemLine(problem)}
  <form class="door" data-form="table">
    <div class="who"><label for="who">Your name, as the others will see it</label><input id="who" name="who" value="${escape(name)}" maxlength="16" autocomplete="off" spellcheck="false" placeholder="A friend" /></div>
    <section><h3>Join a table</h3>
      <label for="table-code">Code you were given</label>
      <input id="table-code" class="code" name="table" value="${escape(code)}" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE" />
      <button class="${code ? 'primary' : ''}" name="go" value="join">Join</button></section>
    <section><h3>Start a table</h3>
      <p>You get a code to give to your friends.</p>
      <button class="${code ? '' : 'primary'}" name="go" value="new">Start a table</button></section>
  </form>
  ${beside('page_table')}
  ${elsewhere ? `<p class="soft">Connected to ${escape(elsewhere)}. <button class="plain" data-act="live-server">Use another server</button></p>` : ''}`);

/** The table before a game. */
export function lobbyPage(l: Lobby): string {
  const mine = l.me === l.host;
  const there = l.here.filter(Boolean).length;
  return `<header><h2>Your table</h2><button data-act="live-leave">Leave the table</button></header>
  <div class="gather">
    <section class="invite"><p>Code for your friends</p><b class="code" aria-label="${[...l.code].join(' ')}">${l.code}</b><button data-act="live-copy">Copy a link instead</button></section>
    <section class="seated"><h3>${there === 1 ? 'Only you so far' : `${there} at the table`}</h3>
      <ol>${l.names.map((n, i) => `<li class="${i === l.me ? 'me' : ''} ${l.here[i] ? '' : 'away'}"><img src="${portraitUrl(FACES[i])}" alt="" /><span>${escape(n)}</span><small>${i === l.me ? 'You' : l.here[i] ? '' : 'Away'}</small></li>`).join('')}${l.names.length < 8 ? `<li class="free"><i></i><span>${l.names.length === 7 ? '1 rival fills the last seat' : `${8 - l.names.length} rivals fill the other seats`}</span></li>` : ''}</ol>
      ${l.playing ? '<p class="soft" role="status">They are still playing. You are in the next game.</p>' : mine ? `
        <div class="length" role="radiogroup" aria-label="Length of the run"><button role="radio" aria-checked="${!l.quick}" data-act="live-full">Full run</button><button role="radio" aria-checked="${l.quick}" data-act="live-quick">Quick run</button></div>
        <p class="soft">${l.quick ? 'About 10 rounds.' : 'About 20 rounds.'} Everyone shops at the same time, against the clock.</p>
        <button class="primary" data-act="live-start" ${there < 2 ? 'disabled' : ''}>${there < 2 ? 'Waiting for a friend' : 'Start the run'}</button>`
      : `<p class="soft" role="status">${escape(l.names[l.host])} starts the run when everybody is here.</p>`}</section>
  </div>${beside('page_table')}`;
}

export interface Seat { name: string; state: 'out' | 'away' | 'ready' | 'busy'; me: boolean }

/** Who is ready, and how long there is. */
export function seatsBar(seats: Seat[], left: number | null, handed: boolean, watching: boolean): string {
  const SAY = { out: 'Out', away: 'Away', ready: 'Ready', busy: 'Choosing' };
  const wait = seats.filter((s) => s.state === 'busy' && !s.me).map((s) => s.name);
  const who = wait.length ? wait.length > 2 ? `${wait.length} others` : wait.map(escape).join(' and ') : 'the next round';
  return `<ul>${seats.map((s) => `<li class="${s.state} ${s.me ? 'me' : ''}"><i aria-hidden="true"></i><span>${s.me ? 'You' : escape(s.name)}</span><small>${SAY[s.state]}</small></li>`).join('')}</ul>
    ${left === null ? '' : `<b class="left ${left <= 10 ? 'soon' : ''}" role="timer" aria-label="${left} seconds left">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b>`}
    ${handed || watching ? `<p role="status">Waiting for ${who}</p>` : ''}${handed ? '<button data-act="live-back">Change something</button>' : ''}`;
}

export interface Row { rank: number; name: string; place: number; round: number; hp: number; me: boolean }
export interface Board { date: string; all: number; top: Row[]; mine: Row | null }

const how = (r: Row) => (r.place === 1 ? `Won in ${r.round} rounds, ${r.hp} health left` : `${ordinal(r.place)}, out in round ${r.round}`);

/** Today's results of everybody who sent theirs in. */
export function boardPage(b: Board, day: string, problem = ''): string {
  const row = (r: Row) => `<li class="${r.me ? 'me' : ''}" value="${r.rank}"><b>${r.rank}</b><span>${escape(r.name)}</span><small>${how(r)}</small></li>`;
  const below = b.mine && !b.top.some((r) => r.me) ? b.mine : null;
  return page('The daily board', `<p class="lead">${day}. ${b.all ? `${b.all === 1 ? 'One result' : `${b.all} results`} so far.` : 'Nobody has sent in a result yet. Play the daily shoot and be the first.'}</p>
    ${problemLine(problem)}
    ${b.all ? `<ol class="board">${b.top.map(row).join('')}${below ? `<li class="gap" aria-hidden="true"></li>${row({ ...below, me: true })}` : ''}</ol>` : '<button class="primary" data-act="daily">Play the daily shoot</button>'}
    ${b.all ? '<p class="soft">The same rivals and slides for everybody, until midnight UTC. Results are taken on trust.</p>' : ''}${beside('page_board')}`);
}
