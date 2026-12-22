import { kbd } from './text';

/** The strip under the picture in photo mode. */
export const photoBar = (films: readonly { id: string; name: string; css: string }[], now: string) => `
  <div class="films" role="radiogroup" aria-label="Film">${films.map((f) => `<button role="radio" aria-checked="${f.id === now}" data-film="${f.id}"><i style="filter:${f.css}" aria-hidden="true"></i>${f.name}</button>`).join('')}</div>
  <p>Drag to walk round, scroll to move closer, hold Shift to step aside.</p>
  <button class="release" data-act="photo-take"><i aria-hidden="true"></i><span>Take the picture</span>${kbd('Enter')}</button>
  <button data-act="photo-file">Save to a file</button>
  <button data-act="photo-close">Done ${kbd('Esc')}</button>`;
