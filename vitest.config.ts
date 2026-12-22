import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config.ts';

export default mergeConfig(base, defineConfig({
  test: {
    // One kind after the other: they don't run equally many at a time.
    projects: [
      { extends: true, test: { name: 'rules', include: ['tests/*.test.ts'], sequence: { groupOrder: 0 } } },
      {
        extends: true,
        // Plays the real game in a browser nobody sees. setup.ts starts it and always closes it again.
        test: { name: 'browser', include: ['tests/browser/*.test.ts'], globalSetup: 'tests/browser/setup.ts', testTimeout: 60_000, hookTimeout: 60_000, maxWorkers: 3, sequence: { groupOrder: 1 } },
      },
      { extends: true, test: { name: 'long', include: ['tests/long/*.test.ts'], globalSetup: 'tests/browser/setup.ts', hookTimeout: 60_000, disableConsoleIntercept: true, sequence: { groupOrder: 2 } } },
    ],
  },
}));
