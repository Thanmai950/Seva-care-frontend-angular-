import { Component, computed, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { hoursLine, monthName } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { HoursForm } from './hours-form';

export const SHIFT: Record<string, string> = { morning: 'Morning', evening: 'Evening', night: 'Night', off: 'Day off' };
const LEAVE: Record<string, string> = { asked: 'Waiting', approved: 'Approved', declined: 'Declined', cancelled: 'Cancelled' };

/** Duty, shifts, leave and payslips for the person who is signed in. */
@Component({ selector: 'sc-my-work', imports: [UI, HoursForm], template: `<sc-page [heading]="t('myWork')" [kick]="app.me()?.name" [sub]="duty()">@if (got.data(); as d) {
  <div class="panel stack mid" [class.on-duty]="d.onSince"><div><h2 class="title">{{ d.onSince ? t('onDutySince', { x: clockTime(d.onSince) }) : t('notOnDuty') }}</h2>@if (shift(); as s) {<p>{{ join(shifts[s.shift], s.area) }}</p>}</div><button [sc]="d.onSince ? 'plain' : 'line'" icon="clock" [busy]="do.busy() === 'duty.toggle'" (click)="do.run('duty.toggle', {})">{{ t(d.onSince ? 'endDuty' : 'startDuty') }}</button>@if (d.worked > 0) {<p class="small muted">{{ t('workedMonth', { x: span(d.worked) }) }}</p>}</div>
  @if (do.error() && !open()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <sc-section [heading]="t('nextShifts')"><div class="list">@for (x of d.shifts; track x.id) {<div class="between"><p [class.w6]="x.day === d.today">{{ dateLabel(x.day) }}</p><p [class.muted]="x.shift === 'off'">{{ join(shifts[x.shift], x.area) }}</p></div>} @empty {<p class="muted">{{ t('noShifts') }}</p>}</div></sc-section>
  @if (d.hours; as h) {<sc-section heading="Outpatient hours"><button sc="quiet" aside aria-label="Change outpatient hours" (click)="open.set('hours')">Change</button><p>{{ hours(h) }}</p><p class="small muted">Patients can only book inside these hours, and not while you are on leave.</p></sc-section>}
  <sc-section [heading]="t('timeOff')"><button sc="quiet" aside icon="plus" (click)="start()">{{ t('askLeave') }}</button><div class="list">@for (l of d.leaves; track l.id) {<div class="wrap"><p class="grow">{{ dateLabel(l.from_day) }} to {{ dateLabel(l.to_day) }}</p><sc-tag [tone]="l.status === 'approved' ? 'good' : l.status === 'asked' ? 'warn' : 'plain'">{{ leave[l.status] }}</sc-tag>@if (['asked', 'approved'].includes(l.status) && l.to_day >= d.today) {<sc-sure kind="quiet" label="Cancel" sure="Yes, cancel it" [a11y]="'Cancel leave from ' + dateLabel(l.from_day)" (done)="do.run('leave.cancel', { id: l.id }, 'Leave cancelled')" />}</div>} @empty {<p class="muted">{{ t('noLeave') }}</p>}</div></sc-section>
  @if (pay.data()?.length) {<sc-section heading="Payslips"><div class="list">@for (x of pay.data(); track x.id) {<button type="button" (click)="slip.set(x)"><span class="w5 grow">{{ month(x.month) }}</span><span class="num">{{ rupees(x.net) }}</span><sc-icon name="right" [size]="18" /></button>}</div></sc-section>}
  @if (open() === 'hours' && d.hours) {<sc-sheet heading="Outpatient hours" (closed)="open.set(null)"><sc-hours-form [first]="d.hours" (done)="open.set(null)" /></sc-sheet>}
  @if (open() === 'leave') {<sc-sheet [heading]="t('askLeave')" (closed)="open.set(null)"><sc-date label="First day" [value]="from()" (valueChange)="first($event)" [min]="d.today" /><sc-date label="Last day" [(value)]="to" [min]="from() || d.today" /><sc-field label="Reason (optional)" [(value)]="reason" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!from()" [busy]="do.busy()" (click)="ask()">Send</button></sc-sheet>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (slip(); as x) {<sc-sheet [heading]="'Payslip, ' + month(x.month)" (closed)="slip.set(null)">@if (page.data(); as p) {<sc-printer heading="Payslip" [html]="p.html" />} @else {<sc-loading [error]="page.error()" />}</sc-sheet>}`, styles: `.on-duty { background: var(--good-soft) !important; }` })
export class MyWork extends View {
  protected readonly got = load('my.work'); protected readonly pay = load('pay.mine'); protected readonly do = doer(); protected readonly open = signal<null | 'leave' | 'hours'>(null); protected readonly slip = signal<Row | null>(null); protected readonly page = load('payslip.page', () => { const x = this.slip(); return x ? { id: x.id } : null; }); protected readonly from = signal(''); protected readonly to = signal(''); protected readonly reason = signal('');
  protected readonly shifts = SHIFT; protected readonly leave = LEAVE; protected readonly hours = hoursLine; protected readonly month = monthName;
  protected readonly shift = computed(() => { const d = this.got.data(); return d?.shifts.find(x => x.day === d.today); });
  protected readonly duty = computed(() => { const d = this.got.data(), s = this.shift(); return !d ? '' : this.join(d.onSince ? this.t('onDutySince', { x: this.clockTime(d.onSince) }) : this.t('notOnDuty'), s && SHIFT[s.shift], s?.area); });
  protected start() { this.do.error.set(null); this.from.set(''); this.to.set(''); this.reason.set(''); this.open.set('leave'); }
  protected first(v: string) { this.from.set(v); if (this.to() < v) this.to.set(v); }
  protected async ask() { if (await this.do.run('leave.ask', { from: this.from(), to: this.to() || this.from(), reason: this.reason() }, 'Leave asked for')) this.open.set(null); }
}
