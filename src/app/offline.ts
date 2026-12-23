/** Keeps a copy of the game in the browser, so that it starts without a connection and can be installed. The worker itself is scripts/sw.js. */
let waiting: ServiceWorker | null = null;

/** `fresh` is called when a newer version has been downloaded and is ready to be switched to. */
export async function keepOffline(fresh: () => void) {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('./sw.js');
  const ready = (w: ServiceWorker | null) => {
    // The very first copy is just that. There is nothing older to replace.
    if (!w || !navigator.serviceWorker.controller) return;
    waiting = w;
    fresh();
  };
  ready(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => w.state === 'installed' && ready(w));
  });
}

/** Start again, with the newer version if there is one. */
export function renew() {
  if (!waiting) return location.reload();
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  waiting.postMessage('switch');
  // Normally that takes a moment. But while this page keeps the old version busy, the browser may put it off for as long as
  // the page is there. Then start again all the same: the new version takes over in between, and fetches the page once more (scripts/sw.js).
  setTimeout(() => location.reload(), 1500);
}
