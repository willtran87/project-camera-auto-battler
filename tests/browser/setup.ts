import { chromium } from 'playwright-core';
import type { BrowserServer } from 'playwright-core';
import { createServer } from 'vite';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    /** Address of the game, and of the browser to look at it with. */
    game: string;
    browser: string;
    /** Take new pictures to compare with, instead of comparing: `npm run pictures:new`. */
    retake: boolean;
  }
}

/** Chrome or Edge, whichever is installed, without a window but with the real graphics card. */
async function launch(): Promise<BrowserServer> {
  const problems: string[] = [];
  const { platform } = (globalThis as unknown as { process: { platform: string } }).process;
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launchServer({ channel, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
    } catch (e) {
      problems.push((e as Error).message.split('\n')[0]);
    }
  }
  throw new Error(`The browser tests need Chrome or Edge.\n${problems.join('\n')}`);
}

export default async function setup(project: TestProject) {
  const server = await createServer({ logLevel: 'error', server: { port: 0, hmr: false, watch: null } });
  let browser: BrowserServer | undefined;
  const close = async () => {
    await browser?.close();
    await server.close();
  };
  try {
    await server.listen();
    browser = await launch();
    const address = server.httpServer!.address() as { port: number };
    project.provide('game', `http://localhost:${address.port}/`);
    project.provide('browser', browser.wsEndpoint());
    project.provide('retake', project.config.snapshotOptions.updateSnapshot === 'all');
  } catch (e) {
    await close();
    throw e;
  }
  return close;
}
