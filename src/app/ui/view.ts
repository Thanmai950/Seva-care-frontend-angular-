import { computed, Directive, inject, signal } from '@angular/core';
import type { Word } from '@server/words';
import * as f from '../core/format';
import { Session } from '../core/session';

/** One clock for the whole page, so waiting times move without loading anything. */
export const now = signal(Date.now());
setInterval(() => now.set(Date.now()), 20_000);

/** What every screen needs in its template: the session, the words and the formats. */
@Directive()
export abstract class View {
  readonly app = inject(Session);
  protected readonly t = this.app.t;
  protected readonly role = computed(() => this.app.hat()?.role);
  /** The patient on screen, for patients and attenders. */
  protected readonly pid = computed(() => this.app.hat()?.patientId ?? null);
  protected readonly ofPatient = () => { const patientId = this.pid(); return patientId ? { patientId } : null; };
  protected readonly rupees = f.rupees;
  protected readonly clockTime = f.clockTime;
  protected readonly dayName = f.dayName;
  protected readonly dayTime = f.dayTime;
  protected readonly dateLabel = f.dateLabel;
  protected readonly fullDate = f.fullDate;
  protected readonly whenShort = f.whenShort;
  protected readonly roomName = f.roomName;
  protected readonly roleName = f.roleName;
  protected readonly today = () => f.isoDay(now());
  protected readonly age = f.age;
  protected readonly word = (k: string) => this.t(k as Word);
  /** Minutes that have passed, kept up to date. */
  protected readonly since = (ms: number) => Math.max(0, Math.floor((now() - ms) / 60_000));
  protected readonly span = (min: number) => min < 60 ? `${min} ${this.t('min')}` : min < 2880 ? `${Math.floor(min / 60)} ${this.t('hour')}${min % 60 ? ` ${min % 60} ${this.t('min')}` : ''}` : `${Math.round(min / 1440)} ${this.t('days')}`;
  protected readonly join = (...x: unknown[]) => x.filter(Boolean).join(', ');
}
