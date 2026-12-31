import { Injectable, InjectionToken, inject } from '@angular/core';
import type { AllActions } from '@server/index';

/** Every request, its input and its answer, taken straight from the server's own rules. */
export type { AllActions };
export type Out<K extends keyof AllActions> = Awaited<ReturnType<AllActions[K]['run']>>;
export type In<K extends keyof AllActions> = Parameters<AllActions[K]['run']>[1];
export interface Later { key: string; at: number }
export interface ApiError { code: string; message: string }

/** How requests reach the hospital. The preview build swaps this for a hospital that runs inside the page. */
export interface Transport {
  send(action: string, input: object, token: string | null, later?: Later): Promise<any>;
  /** Calls back whenever anything changes at the hospital. Reconnects by itself. */
  listen(token: string, onChange: () => void): () => void;
  /** Only the preview can start over as an empty hospital. */
  startEmpty?(): Promise<string>;
  /** Only the preview can go back to how the sample hospital was at first. */
  startAgain?(): Promise<unknown>;
}
export const TRANSPORT = new InjectionToken<Transport>('transport');

@Injectable()
export class HttpTransport implements Transport {
  async send(action: string, input: object, token: string | null, later?: Later) {
    let res: Response;
    try {
      res = await fetch(`/api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(later ? { 'x-once': later.key, 'x-at': String(later.at) } : {}) }, body: JSON.stringify(input) });
    } catch { throw { code: 'offline', message: 'No connection to the hospital. Check your internet and try again' } satisfies ApiError; }
    const body = await res.json().catch(() => ({ code: 'server', message: 'The hospital’s server gave an answer the app could not read' }));
    if (!res.ok) throw body;
    return body;
  }
  listen(token: string, onChange: () => void) {
    let socket: WebSocket | null = null, stopped = false, wait = 1000, timer: ReturnType<typeof setTimeout>;
    const open = () => {
      socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/live');
      socket.onopen = () => { wait = 1000; socket?.send(token); };
      socket.onmessage = onChange;
      socket.onclose = () => { if (!stopped) timer = setTimeout(open, wait = Math.min(wait * 2, 30_000)); };
    };
    open();
    return () => { stopped = true; clearTimeout(timer); socket?.close(); };
  }
}
export const injectTransport = () => inject(TRANSPORT);
