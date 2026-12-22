import { page } from './sheets';

/** Whose work this stands on. The build puts the licences themselves next to the game (scripts/licences.mjs). */
export const creditsPage = () => page('Credits', `<div class="prose">
  <p>Autofocus is a parody. Every camera in it is made up. The names, shapes and marks play on famous ones for a laugh, and no camera maker had anything to do with it or has approved it.</p>
  <h3>Made with</h3>
  <ul>
    <li><b>Blender</b>, for every model and every picture of one.</li>
    <li><b>Three.js</b>, for drawing them. MIT licence.</li>
    <li><b>Barlow Semi Condensed</b> by Jeremy Tribby, for the lettering. SIL Open Font License.</li>
    <li><b>DSEG</b> by Keshikan, for the displays. SIL Open Font License.</li>
    <li><b>Barlow Condensed</b>, <b>Kaushan Script</b>, <b>Zilla Slab</b> and <b>Krona One</b>, for the names on the cameras. SIL Open Font License.</li>
  </ul>
  <p>The music, the voices and every other sound are worked out as you play. There are no recordings in it.</p>
  <p><span>This is version ${__VERSION__}.</span>${import.meta.env.DEV ? '' : ' <a href="./LICENCES.txt" target="_blank" rel="noopener">Read the licences</a>'}</p>
  <h3>What it keeps</h3>
  <p>Your runs, album and settings stay in this browser. Nothing is sent anywhere, except when you play with friends or send in a daily result yourself. Then the name you typed and your team or result go to the server you chose.</p>
</div>`);
