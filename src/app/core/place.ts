import { inject, Injectable, signal } from '@angular/core';
import { SAMPLE_CALLER, type Place } from '@server/places';
import { Session } from './session';

/** Where this device is. Read only when the person asks for it, or has allowed it before. The sample hospital uses a place in Bengaluru, so that distances make sense anywhere. */
@Injectable({ providedIn: 'root' })
export class Whereabouts {
  private readonly session = inject(Session);
  readonly place = signal<Place | null>(null); readonly busy = signal(false); readonly failed = signal(false);
  get sample() { return !!this.session.info()?.demo; }

  async find(): Promise<Place | null> {
    if (this.sample) { this.place.set(SAMPLE_CALLER); return SAMPLE_CALLER; }
    if (!navigator.geolocation) { this.failed.set(true); return null; }
    this.busy.set(true); this.failed.set(false);
    const p = await new Promise<Place | null>(done => navigator.geolocation.getCurrentPosition(x => done({ lat: x.coords.latitude, lng: x.coords.longitude }), () => done(null), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 20_000 }));
    this.busy.set(false); this.failed.set(!p); if (p) this.place.set(p);
    return p;
  }
  /** Without asking: only if the person has said yes before. */
  async quietly() {
    if (this.sample) return this.find();
    const ok = await navigator.permissions?.query({ name: 'geolocation' }).then(x => x.state === 'granted', () => false);
    return ok ? this.find() : null;
  }
}
/** A page that shows the way, in whichever map the phone uses. Only the place is sent, never a name. */
export const wayTo = (x: { lat?: number | null; lng?: number | null; address?: string | null }) => { const to = x.lat != null && x.lng != null ? `${x.lat},${x.lng}` : x.address; return to ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}` : null; };
