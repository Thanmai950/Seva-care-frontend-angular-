import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Session } from './session';

const QUIET = 15 * 60_000, WARN = 60_000;
/** Shared desk computers are left open with patients' records on them. After 15 minutes without a touch, staff are signed out, with a minute's warning. */
@Injectable({ providedIn: 'root' })
export class Idle {
  private readonly app = inject(Session); private written = 0;
  /** Seconds left, while the warning shows. */
  readonly left = signal<number | null>(null);

  // A driver looks at the road for longer than this, and a family's own phone has its own lock. Only a change of person starts the clock again, not each refresh.
  private readonly staff = computed(() => (this.app.hats().some(h => h.type === 'staff') && this.app.hat()?.role !== 'driver' ? this.app.me()!.id as string : null));

  constructor() {
    effect(onCleanup => {
      if (!this.staff()) { this.left.set(null); return; }
      const last = Number(read()) || 0;
      // Someone else may open the computer hours later, so closing the window does not start the clock again.
      if (last && Date.now() - last > QUIET) { untracked(() => void this.app.leaveAlone()); return; }
      this.touch(true);
      const seen = () => { if (this.left() === null) this.touch(); }, events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
      for (const e of events) addEventListener(e, seen, { passive: true, capture: true });
      const look = () => { const rest = QUIET - (Date.now() - (Number(read()) || this.written)); if (rest <= 0) { this.left.set(null); void this.app.leaveAlone(); } else this.left.set(rest <= WARN ? Math.ceil(rest / 1000) : null); };
      const timer = setInterval(look, 1000); document.addEventListener('visibilitychange', look);
      onCleanup(() => { clearInterval(timer); document.removeEventListener('visibilitychange', look); for (const e of events) removeEventListener(e, seen, { capture: true }); this.left.set(null); });
    });
  }
  stay() { this.touch(true); this.left.set(null); }
  /** Kept where every open tab can read it, so work in one tab keeps the others open. */
  private touch(now = false) { if (now || Date.now() - this.written > 5000) { this.written = Date.now(); try { localStorage.setItem('touched', String(this.written)); } catch { /* this tab still counts for itself */ } } }
}
const read = () => { try { return localStorage.getItem('touched'); } catch { return null; } };
