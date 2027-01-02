import { Injectable } from '@angular/core';
import { actions } from '@server/index';
import { dispatch, newId, type Services } from '@server/kernel';
import { sampleOthers } from '@server/others';
import { seed } from '@server/seed';
import { MemoryDatabase } from '@server/store';
import { z } from 'zod';
import type { Later, Transport } from './api';

// Zod would otherwise try to build code from text, which the page's security policy refuses.
z.config({ jitless: true });

/** The preview runs the same hospital rules inside the page, on sample data that resets when it is reloaded. */
@Injectable()
export class PreviewTransport implements Transport {
  private db = new MemoryDatabase();
  private readonly listeners = new Set<() => void>();
  private readonly services: Services = { hospital: 'Rekha Hospital', demo: true, now: Date.now, sendCode: async () => {}, payments: { mode: 'test', createLink: async p => ({ gatewayId: 'test_' + p.id, url: null }) }, others: sampleOthers };
  private ready: Promise<unknown> = this.db.tx(s => seed(s, Date.now()));

  /** What this browser is called in the list of signed-in devices. */
  private readonly device = /Android|iPhone/.test(navigator.userAgent) ? 'This phone' : 'This computer';

  async send(action: string, input: object, token: string | null, later?: Later) {
    await this.ready;
    return structuredClone(await dispatch(this.db, this.services, actions, action, input, token, later, this.device)) ?? {};
  }
  listen(_token: string, onChange: () => void) { this.listeners.add(onChange); return () => { this.listeners.delete(onChange); }; }
  startAgain() { this.db = new MemoryDatabase(); this.services.hospital = 'Rekha Hospital'; return this.ready = this.db.tx(s => seed(s, Date.now())); }
  async startEmpty() {
    this.db = new MemoryDatabase(); this.services.hospital = 'Your hospital';
    const id = newId();
    await (this.ready = this.db.tx(s => s.insert('users', { id, phone: '9000000001', name: 'You, the administrator', role: 'admin', created_at: Date.now() })));
    return (await dispatch(this.db, this.services, actions, 'demo.enter', { userId: id }, null) as { token: string }).token;
  }
}
