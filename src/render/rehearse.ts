import type * as THREE from 'three';

type Drawable = THREE.Object3D & { material?: unknown };

/**
 * Some of Three's helpers draw with shaders of their own, which the browser would have to compile on
 * the spot, freezing the page. This hands such a helper a renderer that only compiles when asked to
 * draw, in the background. Run the helper once, wait for ready(), and from then on it draws for real.
 */
export function rehearsed<T>(renderer: THREE.WebGLRenderer, make: (r: THREE.WebGLRenderer) => T) {
  const seen = new Set<unknown>();
  const waiting: Promise<unknown>[] = [];
  let live = false;
  const compile = (scene: Drawable, camera: THREE.Camera) => {
    // A helper may use one mesh for several materials, or draw the same scene from several sides.
    const what = scene.material ?? scene;
    if (seen.has(what)) return;
    seen.add(what);
    waiting.push(renderer.compileAsync(scene, camera));
  };
  const stand = new Proxy(renderer, {
    get: (r, k) => (k === 'render' && !live ? compile : Reflect.get(r, k)),
    set: (r, k, v) => Reflect.set(r, k, v),
  });
  return {
    tool: make(stand),
    async ready() {
      await Promise.all(waiting);
      live = true;
    },
  };
}
