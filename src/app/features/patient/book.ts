import { Component, computed, ElementRef, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

export interface Moving { id: string; date: string; doctor?: { id: string } | null }
export type Booked = Out<'visit.book'>;
/** Choose a department, a doctor and one of that doctor's free days. Also moves a booking to another day. */
@Component({ selector: 'sc-book', imports: [UI], host: { class: 'stack', '[class.two]': 'wide()' }, template: `
  <div class="stack who">
    @if (depts().length > 1) {<div class="chips" role="radiogroup" [attr.aria-label]="t('department')"><button type="button" role="radio" class="chip" [attr.aria-checked]="!dept()" (click)="dept.set('')">{{ t('everyone') }}</button>@for (d of depts(); track d) {<button type="button" role="radio" class="chip" [attr.aria-checked]="dept() === d" (click)="dept.set(d)">{{ d }}</button>}</div>}
    <div class="stack mid" role="radiogroup" [attr.aria-label]="t('doctorsHere')">@for (d of doctors(); track d.id) {<button type="button" role="radio" class="doc" [attr.aria-checked]="doctor() === d.id" [attr.aria-label]="d.name + ', ' + (d.dept ?? '')" (click)="choose(d.id)">
      <sc-face [name]="d.name" [size]="46" [lit]="doctor() === d.id" /><span class="grow"><span class="lead w6 block">{{ d.name }}</span><span class="small muted block">{{ join(d.title, d.dept) }}</span>@if (d.from && d.to) {<span class="small muted block num">{{ hour(d.from) }} – {{ hour(d.to) }}</span>}</span><span class="fee"><b class="num">{{ rupees(d.fee) }}</b>@if (doctor() === d.id) {<span class="tick"><sc-icon name="check" [size]="16" /></span>}</span></button>}</div></div>
  <div #when class="stack when">
    @if (doctor()) {<div class="stack mid"><h2 class="lead">{{ t('pickDay') }}</h2>
      @if (!days.data()) {<sc-loading [error]="days.error()" />} @else if (open().length) {<div class="days" role="radiogroup" [attr.aria-label]="t('pickDay')">@for (d of open(); track d.day) {<button type="button" role="radio" [attr.aria-checked]="d.day === day()" (click)="wanted.set(d.day)"><span class="w6 block">{{ d.day === today() ? t('dayToday') : dateLabel(d.day) }}</span><span class="small block">{{ t('tokensLeft', { x: d.left }) }}</span></button>}</div>} @else {<sc-notice tone="warn">{{ t('noFreeDay') }}</sc-notice>}</div>
      @if (!moving()) {<sc-field [label]="t('problem')" [(value)]="reason" [max]="200" />}}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <div class="go" [class.none]="!doctor()"><div class="grow">@if (chosen(); as c) {<p class="w6 cut">{{ c.name }}</p><p class="small muted">{{ t('fee') }} <span class="num">{{ rupees(c.fee) }}</span></p>} @else {<p class="muted">{{ t('chooseDoctor') }}</p>}</div><button sc [off]="!doctor() || !day() || same()" [busy]="do.busy()" (click)="save()">{{ moving() ? t('moveIt') : t('getToken') }}</button></div></div>`,
  styles: `:host { gap: 20px; } .block { display: block; } .cut { overflow: hidden; text-overflow: ellipsis; }
    .doc { display: flex; align-items: center; gap: 14px; width: 100%; background: #fff; border: 2px solid var(--hair); border-radius: 20px; padding: 14px 16px; } .doc[aria-checked='true'] { border-color: var(--brand); box-shadow: var(--lift); } .fee { align-self: stretch; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; } .fee b { background: var(--floor); border-radius: 12px; padding: 3px 10px; } .tick { width: 26px; height: 26px; border-radius: 50%; background: var(--brand); display: grid; place-items: center; } .tick sc-icon { color: #fff; }
    .days { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; } .days button { background: #fff; border: 1px solid #cdd6d3; border-radius: 16px; padding: 12px; } .days .small { color: var(--ink2); font-size: 12px; } .days [aria-checked='true'] { background: var(--brand); border-color: var(--brand); color: #fff; } .days [aria-checked='true'] .small { color: var(--on-brand); }
    .go { display: flex; align-items: center; gap: 12px; background: #fff; border-radius: 20px; padding: 12px 12px 12px 18px; box-shadow: var(--lift-more); position: sticky; bottom: 0; } .go .btn { flex: none; } :host(.two) .go { bottom: 84px; } :host(.two) .none { display: none; }
    @media (min-width: 900px) { :host(.two) { display: grid; grid-template-columns: 1.3fr 1fr; align-items: start; gap: 24px; } :host(.two) .when { background: #fff; border-radius: var(--round); box-shadow: var(--lift); padding: 24px; position: sticky; top: 20px; } :host(.two) .go { display: flex; position: static; box-shadow: none; background: var(--floor); } }` })
export class Book extends View {
  readonly patientId = input.required<string>(); readonly moving = input<Moving>(); readonly start = input<string | null>(null); readonly wide = input(false); readonly done = output<Booked | null>();
  protected readonly do = doer(); protected readonly reason = signal(''); protected readonly dept = signal('');
  protected readonly doctor = linkedSignal<string | undefined, string | null>({ source: computed(() => this.moving()?.id), computation: () => untracked(() => this.moving()?.doctor?.id ?? this.start()) }); protected readonly wanted = linkedSignal<string | undefined, string>({ source: computed(() => this.moving()?.id), computation: () => untracked(() => this.moving()?.date ?? this.today()) });
  protected readonly depts = computed(() => [...new Set((this.app.info()?.doctors ?? []).map(d => d.dept as string).filter(Boolean))].sort());
  /** The chosen doctor stays in sight, whatever department is picked after. */
  protected readonly doctors = computed(() => (this.app.info()?.doctors ?? []).filter(d => !this.dept() || d.dept === this.dept() || d.id === this.doctor()));
  protected readonly chosen = computed(() => this.app.info()?.doctors.find(d => d.id === this.doctor()));
  protected readonly days = load('doctor.days', () => { const doctorId = this.doctor(); return doctorId ? { doctorId } : null; });
  protected readonly open = computed(() => (this.days.data() ?? []).filter(d => d.open).slice(0, 8));
  protected readonly day = computed(() => this.open().find(d => d.day === this.wanted())?.day ?? this.open()[0]?.day ?? null);
  protected readonly same = computed(() => !!this.moving() && this.day() === this.moving()!.date && this.doctor() === this.moving()!.doctor?.id);
  private readonly when = viewChild<ElementRef<HTMLElement>>('when');
  /** The free days are below the doctors on a phone, so they come into sight. */
  protected choose(id: string) { this.doctor.set(id); if (this.wide()) setTimeout(() => this.when()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 250); }
  protected hour(x: string) { return this.clockTime(Date.parse(`2026-01-01T${x}:00+05:30`)); }
  protected async save() {
    const m = this.moving(), doctorId = this.doctor()!, date = this.day()!;
    if (m) { if (await this.do.run('visit.rebook', { visitId: m.id, doctorId, date }, 'Booking moved')) this.done.emit(null); return; }
    const v = await this.do.run('visit.book', { patientId: this.patientId(), doctorId, date, reason: this.reason() }); if (v) this.done.emit(v);
  }
}
