import { Component, computed, input, output } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { stepWord, UI, View } from '../../ui';

/** The one thing to know right now, at the top of the screen. */
@Component({ selector: 'sc-now', imports: [UI], host: { class: 'card' }, template: `
  <div class="row who"><sc-face [name]="data().patient.name" [size]="50" /><div class="grow"><p class="w6">{{ data().patient.name }}</p>@if (where()) {<p class="small muted">{{ where() }}</p>}</div>@if (at(); as n) {<sc-tag tone="warn">{{ t('stepOf', { x: n, y: data().steps.length }) }}</sc-tag>}</div>
  <h1 class="title" aria-live="polite">{{ title() }}</h1>
  @if (at()) {<div class="parts" aria-hidden="true">@for (s of parts(); track s.id) {<i [class]="s.status"></i>}</div>}
  @switch (state()) {
    @case ('none') {<button sc icon="calendar" (click)="book.emit()">{{ t('bookVisit') }}</button>}
    @case ('gate') {<div class="row wrap panel"><b class="huge num gate">{{ data().visit!.gate }}</b><p class="hint">{{ t('gateCode') }}</p></div>}
    @case ('queue') {<div class="row panel"><p class="muted">{{ t('token') }}</p><b class="huge num blue">{{ data().visit!.token }}</b></div>}
    @case ('pay') {@if (data().access.pay && data().money) {<button sc="line" (click)="app.go('bill')">{{ t('payNow', { x: rupees(data().money!.due) }) }}</button>}}
    @case ('wait') {<p class="w5">{{ word(stepWord(step()!.key)) }}</p>
      <div class="meter" role="progressbar" [attr.aria-label]="word(stepWord(step()!.key))" aria-valuemin="0" [attr.aria-valuemax]="step()!.limit_min" [attr.aria-valuenow]="Math.min(min(), step()!.limit_min)"><i [class.over]="over() > 0" [style.width.%]="Math.min(100, 100 * min() / step()!.limit_min)"></i></div>
      <div class="row wrap between end"><p class="num muted">{{ span(min()) }} {{ over() > 0 ? '(' + t('late', { x: span(over()) }) + ')' : t('ofLimit', { x: span(step()!.limit_min) }) }}</p>@if (min() >= 10) {<button sc icon="bell" [busy]="do.busy()" (click)="do.run('help.nudge', { stepId: step()!.id }, t('reminded'))">{{ t('remind') }}</button>}</div>
      @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}}
  }`,
  styles: `:host { display: flex; flex-direction: column; gap: 12px; } h1 { padding-top: 2px; } .gate { letter-spacing: 6px; } .gate, .blue { color: var(--brand); } .hint { max-width: 220px; font-size: var(--body); } .end { align-items: center; } .meter i { background: var(--brand); } .meter .over { background: var(--bad); }
    .parts { display: flex; gap: 4px; } .parts i { flex: 1; height: 8px; border-radius: 8px; background: var(--hair); } .parts .done { background: var(--brand); } .parts .active { background: var(--sun); }` })
export class Now extends View {
  readonly data = input.required<Out<'home'>>(); readonly book = output<void>();
  protected readonly do = doer(); protected readonly Math = Math; protected readonly stepWord = stepWord;
  /** The family's own turn comes first, then whatever has a clock running. */
  protected readonly step = computed(() => { const a = this.data().steps.filter(x => x.status === 'active'); return a.find(x => x.holder === 'family') ?? a.find(x => x.limit_min) ?? a[0]; });
  protected readonly min = computed(() => { const s = this.step(); return s?.started_at ? this.since(s.started_at) : 0; });
  protected readonly over = computed(() => { const s = this.step(); return s?.limit_min ? this.min() - s.limit_min : -1; });
  protected readonly parts = computed(() => { const s = this.data().steps, by = (k: string) => s.filter(x => x.status === k); return [...by('done'), ...by('active'), ...by('waiting')]; });
  /** Which step of how many, once the visit has begun. */
  protected readonly at = computed(() => { const s = this.data().steps; return s.length ? Math.min(s.length, s.filter(x => x.status === 'done').length + 1) : 0; });
  protected readonly where = computed(() => { const d = this.data(); return this.join(d.visit?.place, d.visit?.doctor?.name); });
  protected readonly state = computed(() => { const d = this.data(), s = this.step(); return !d.visit ? 'none' : d.visit.gate ? 'gate' : d.queue ? 'queue' : s?.holder === 'family' ? 'pay' : s && s.key !== 'care' && s.limit_min ? 'wait' : 'care'; });
  protected readonly title = computed(() => {
    const d = this.data(), q = d.queue;
    switch (this.state()) {
      case 'none': return this.t('noVisit'); case 'gate': return this.t('goHome'); case 'pay': return this.t('yourTurn'); case 'wait': return `${this.t('waitingOn')}: ${this.word('h_' + this.step()!.holder)}`;
      case 'queue': return d.visit!.status === 'booked' ? this.t('checkInDesk') : q!.ahead ? this.t('ahead', { x: q!.ahead, y: q!.minutes }) : this.t('next');
      default: return this.t('underCare');
    }
  });
}
