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

let since = 0;
/** Pause, but only if the current slice of work has used up its time. */
export async function breathe(now = performance.now()): Promise<boolean> {
  if (now - since < SLICE) return false;
  await pause();
  since = performance.now();
  return true;
}
