import * as THREE from 'three';
import { caughtUp, pause } from './pace';

/** How many rows of a picture go at a time. */
const ROWS = 128;

/**
 * Send a picture to the graphics card in strips, with a chance for the page to do something else after each. In one piece,
 * a large one holds everything up for as long as it takes. Not for pictures that need smaller versions of themselves:
 * those would be made again for every strip. Stops as soon as it is no longer wanted.
 */
export async function strips(r: THREE.WebGLRenderer, texture: THREE.Texture, wanted: () => boolean, rows = ROWS) {
  const { width, height } = texture.image as ImageBitmap;
  // Makes room for it, and leaves that empty. Should the graphics card be reset, Three sends all of it by itself.
  texture.source.dataReady = false;
  r.initTexture(texture);
  texture.source.dataReady = true;
  // Making room takes a while, and Three has questions before every strip.
  await caughtUp(r.getContext() as WebGL2RenderingContext);
  // Never gets to the graphics card, so Three takes the dots from the picture itself.
  const from = new THREE.Texture(texture.image as ImageBitmap);
  const part = new THREE.Box2();
  for (let y = 0; y < height; y += rows) {
    await pause();
    if (!wanted()) return;
    part.min.set(0, y);
    part.max.set(width, Math.min(height, y + rows));
    r.copyTextureToTexture(from, texture, part, part.min);
  }
}
