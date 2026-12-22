import type { Server } from 'node:http';

export type Pace = Record<'shop' | 'more' | 'most' | 'battle' | 'grace' | 'gone' | 'idle', number>;
export const PACE: Pace;
export function makeServer(options?: { files?: string | null; data?: string | null; pace?: Pace; rooms?: number; proxy?: boolean }): Server;
