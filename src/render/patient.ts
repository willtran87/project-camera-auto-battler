import type * as THREE from 'three';

/** How long to wait, in milliseconds, without a single shader being reported as ready. */
const PATIENCE = 3000;
/** How often to look, in milliseconds. */
const LOOK = 250;

interface Compiled {
  isReady(): boolean;
  program: WebGLProgram;
}

/**
 * Shaders are compiled away from the main thread, and the browser is asked now and then whether they are ready. With
 * several pages open at once, Chrome at times stops telling: everything has long been compiled, it goes on saying "not yet",
 * and the loading screen would stay for ever. Asked directly for the outcome of one of them, it remembers them all.
 * That question makes the page wait for an answer, so it is only asked when nothing has become ready for a while.
 */
export function patient(renderer: THREE.WebGLRenderer, patience = PATIENCE, look = LOOK) {
  const compile = renderer.compileAsync.bind(renderer);
  let jobs = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let left = 0;
  let since = 0;
  const waiting = () => ((renderer.info.programs ?? []) as unknown as Compiled[]).filter((p) => !p.isReady());
  const check = () => {
    const list = waiting();
    const now = performance.now();
    if (list.length !== left) [left, since] = [list.length, now];
    if (!left || now - since < patience) return;
    since = now;
    const gl = renderer.getContext();
    gl.getProgramParameter(list[0].program, gl.LINK_STATUS);
  };
  renderer.compileAsync = async (...what) => {
    if (!jobs++) {
      [left, since] = [-1, performance.now()];
      timer = setInterval(check, look);
    }
    try {
      return await compile(...what);
    } finally {
      if (!--jobs) clearInterval(timer);
    }
  };
}
