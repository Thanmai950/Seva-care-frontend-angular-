import { Component, computed, input, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { stepWord, UI, View } from '../../ui';
import { MyCode } from './my-code';

/** The emerald ticket on the home screen: the one thing to know right now. */
@Component({ selector: 'sc-now', imports: [MyCode, UI], host: { class: 'ticket' }, template: `
  <div class="row between top"><div class="grow stack tight">
    @switch (state()) {
      @case ('queue') {<h2 class="top-line">{{ join(t('yourToken'), data().visit!.place) }}</h2><p class="row wrap"><span class="number num">{{ data().visit!.token }}</span>@if (data().visit!.status !== 'booked') {<span class="live">{{ t('live') }}</span>}</p>}
      @case ('gate') {<h2 class="top-line" aria-live="polite">{{ title() }}</h2><p class="number num code">{{ data().visit!.gate }}</p>}
      @default {<p class="top-line">{{ data().visit?.place || t('nextVisit') }}</p><h2 class="says" aria-live="polite">{{ title() }}</h2>}}</div>
    <button class="icon" type="button" [attr.aria-label]="t('showCode')" (click)="code.set(true)"><sc-icon name="scan" /></button></div>
  @if (data().visit?.doctor; as x) {<div class="row doc"><sc-face [name]="x.name" [size]="44" /><div class="grow"><p class="lead w6">{{ x.name }}</p><p class="small soft">{{ x.dept }}</p></div></div>}
  @if (line() || at()) {<div class="cut-line" aria-hidden="true"></div>}
  <div class="row between wrap"><p class="w5 grow">{{ line() }}</p>@if (at()) {<p class="small soft nowrap">{{ t('stepOf', { x: at(), y: data().steps.length }) }}</p>}</div>
  @if (at()) {<div class="parts" aria-hidden="true">@for (s of parts(); track s.id) {<i [class]="s.status"></i>}</div>}
  <div class="acts">@if (state() === 'pay' && data().access.pay && data().money) {<button sc (click)="app.go('bill')">{{ t('payNow', { x: rupees(data().money!.due) }) }}</button>}
    @if (state() === 'wait' && min() >= 10) {<button sc icon="bell" [busy]="do.busy()" (click)="do.run('help.nudge', { stepId: step()!.id }, t('reminded'))">{{ t('remind') }}</button>}
    @if (state() === 'none') {<button sc icon="calendar" (click)="app.go('book')">{{ t('bookVisit') }}</button>}</div>
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (code()) {<sc-my-code (closed)="code.set(false)" />}`,
  styles: `:host { display: block; } .top-line { font-size: 13px; line-height: 18px; font-weight: 600; letter-spacing: .02em; color: var(--on-brand); } .number { font-size: 38px; line-height: 1.1; font-weight: 700; letter-spacing: -.02em; } .number.code { letter-spacing: .1em; } .says { font-size: 22px; line-height: 1.2; } .doc { padding-top: 14px; } .parts { display: flex; gap: 4px; padding-top: 12px; } .parts i { flex: 1; height: 8px; border-radius: 8px; background: var(--brand-dark); } .parts .done { background: var(--sun); } .parts .active { background: var(--coral); } .acts { padding-top: 14px; justify-content: flex-start; } @media (min-width: 900px) { .number { font-size: 48px; } .says { font-size: 27px; } }` })
export class Now extends View {
  readonly data = input.required<Out<'home'>>();
  protected readonly do = doer(); protected readonly code = signal(false);
  /** The family's own turn comes first, then whatever has a clock running. */
  protected readonly step = computed(() => { const a = this.data().steps.filter(x => x.status === 'active'); return a.find(x => x.holder === 'family') ?? a.find(x => x.limit_min) ?? a[0]; });
  protected readonly min = computed(() => { const s = this.step(); return s?.started_at ? this.since(s.started_at) : 0; });
  protected readonly over = computed(() => { const s = this.step(); return s?.limit_min ? this.min() - s.limit_min : -1; });
  protected readonly parts = computed(() => { const s = this.data().steps, by = (k: string) => s.filter(x => x.status === k); return [...by('done'), ...by('active'), ...by('waiting')]; });
  /** Which step of how many, once the visit has begun. */
  protected readonly at = computed(() => { const s = this.data().steps; return s.length ? Math.min(s.length, s.filter(x => x.status === 'done').length + 1) : 0; });
  protected readonly state = computed(() => { const d = this.data(), s = this.step(); return !d.visit ? 'none' : d.visit.gate ? 'gate' : d.queue ? 'queue' : s?.holder === 'family' ? 'pay' : s && s.key !== 'care' && s.limit_min ? 'wait' : 'care'; });
  /** The smaller line under it. */
  protected readonly line = computed(() => {
    const d = this.data(), s = this.step();
    switch (this.state()) {
      case 'queue': return this.title(); case 'gate': return this.t('gateCode'); case 'none': return '';
      case 'wait': return `${this.word(stepWord(s!.key))}. ${this.span(this.min())} ${this.over() > 0 ? '(' + this.t('late', { x: this.span(this.over()) }) + ')' : this.t('ofLimit', { x: this.span(s!.limit_min) })}`;
      default: return s ? this.word(stepWord(s.key)) : d.patient.name;
    }
  });
  protected readonly title = computed(() => {
    const d = this.data(), q = d.queue;
    switch (this.state()) {
      case 'none': return this.t('noVisit'); case 'gate': return this.t('goHome'); case 'pay': return this.t('yourTurn'); case 'wait': return `${this.t('waitingOn')}: ${this.word('h_' + this.step()!.holder)}`;
      case 'queue': return d.visit!.status === 'booked' ? this.t('checkInDesk') : q!.ahead ? this.t('ahead', { x: q!.ahead, y: q!.minutes }) : this.t('next');
      default: return this.t('underCare');
    }
  });
}
