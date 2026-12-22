/** Two tabs would overwrite each other's run, so only one may play. The browser hands out the lock and takes it back when a tab closes. */
const NAME = 'autofocus';
const forever = () => new Promise<void>(() => {});

/** Ask for the table. `taken` is called if another tab takes over later on. */
export async function holdTable(taken: () => void): Promise<boolean> {
  const { locks } = navigator;
  if (!locks) return true;
  const ask = () => new Promise<boolean>((answer) => {
    let held = false;
    locks.request(NAME, { ifAvailable: true }, (lock) => {
      answer((held = lock !== null));
      return lock ? forever() : undefined;
      // Without a lock to begin with, this browser doesn't do locks here, and that shouldn't stop anyone.
    }).catch(() => (held ? taken() : answer(true)));
  });
  // A page that is being reloaded may not have let go yet.
  for (let i = 0; i < 4; i++) {
    if (await ask()) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

/** Take the table from whichever tab has it. */
export const takeTable = () => new Promise<void>((done) => {
  void navigator.locks.request(NAME, { steal: true }, () => {
    done();
    return forever();
  }).catch(() => {});
});
