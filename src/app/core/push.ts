import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { Session } from './session';

/** Notifications from Firebase on this browser. Nothing is loaded or asked until the person switches them on. */
@Injectable({ providedIn: 'root' })
export class Push {
  private readonly session = inject(Session);
  /** Null while unknown or not possible here, otherwise whether this browser is switched on. */
  readonly on = signal<boolean | null>(null);
  readonly error = signal<string | null>(null);
  constructor() { this.session.beforeLeave.push(async () => { if (this.on()) await this.disable(); this.on.set(null); }); }

  async check() {
    if (environment.preview || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const { config } = await this.session.call('push.config', {});
    if (config?.webAppId && config.vapidKey) this.on.set(Notification.permission === 'granted' && localStorage.getItem('push') === this.session.me()?.id);
  }
  async enable() {
    this.error.set(null);
    try {
      if (await Notification.requestPermission() !== 'granted') { this.error.set('Notifications are blocked for this site. Allow them in the browser’s site settings, then try again'); return; }
      const { config } = await this.session.call('push.config', {});
      const [{ getApps, initializeApp }, { getMessaging, getToken }, registration] = await Promise.all([import('firebase/app'), import('firebase/messaging'), navigator.serviceWorker.ready]);
      const app = getApps()[0] ?? initializeApp({ apiKey: config!.apiKey, projectId: config!.projectId, messagingSenderId: config!.messagingSenderId, appId: config!.webAppId! });
      const token = await getToken(getMessaging(app), { vapidKey: config!.vapidKey!, serviceWorkerRegistration: registration });
      await this.session.call('device.save', { token, platform: 'web' });
      localStorage.setItem('push', this.session.me()!.id); this.on.set(true);
    } catch { this.error.set('Notifications could not be switched on. Try again in a minute'); }
  }
  async disable() { await this.session.call('device.off', {}); localStorage.removeItem('push'); this.on.set(false); }
}
