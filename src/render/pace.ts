/** Milliseconds of loading work to do before letting the browser draw. */
const SLICE = 8;

const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel();
const waiting: (() => void)[] = [];
if (channel) channel.port1.onmessage = () => waiting.shift()?.();

/** Let the browser get on with other work. Unlike timers and animation frames, this keeps its pace in a background tab. */
export function pause(): Promise<void> {
  return new Promise((r) => {
    if (!channel) return void setTimeout(r);
    waiting.push(r);
    channel.port2.postMessage(0);
  });
}

/** Wait until the page as it is now is on the screen. A tab that nobody is looking at shows nothing, so there is nothing to wait for. */
export function shown(): Promise<void> {
  if (document.hidden) return pause();
  return new Promise((r) => {
    // The first comes just before it is drawn, the second after.
    requestAnimationFrame(() => requestAnimationFrame(() => r()));
    // Browsers may hold these back for other reasons too.
    setTimeout(r, 250);
  });
}

/** Wait until the graphics card has done all it was asked to. Many questions to it hold up the page for just as long; this one doesn't. */
export async function caughtUp(gl: WebGL2RenderingContext, patience = 2000): Promise<void> {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!mark) return;
  gl.flush();
  const from = performance.now();
  while (gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED && performance.now() - from < patience) await new Promise((r) => setTimeout(r, 4));
  gl.deleteSync(mark);
}

let since = 0;
/** Pause, but only if the current slice of work has used up its time. */
export async function breathe(now = performance.now()): Promise<boolean> {
  if (now - since < SLICE) return false;
  await pause();
  since = performance.now();
  return true;
}
