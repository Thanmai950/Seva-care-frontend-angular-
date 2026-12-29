import { Component, computed, input, output } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { stepWord, UI, View } from '../../ui';

/** The one thing to know right now, at the top of the screen. */
@Component({ selector: 'sc-now', imports: [UI], host: { class: 'dark' }, template: `
  @if (where()) {<p class="soft">{{ where() }}</p>}<h1 class="big-text w6 white" aria-live="polite">{{ title() }}</h1>
  @switch (state()) {
    @case ('none') {<button sc="line" (click)="book.emit()">{{ t('bookVisit') }}</button>}
    @case ('gate') {<div class="row wrap"><b class="huge w6 yellow num gate">{{ data().visit!.gate }}</b><p class="white hint">{{ t('gateCode') }}</p></div>}
    @case ('queue') {<div class="row"><p class="soft">{{ t('token') }}</p><b class="huge w6 yellow num">{{ data().visit!.token }}</b></div>}
    @case ('pay') {@if (data().access.pay && data().money) {<button sc="line" (click)="app.go('bill')">{{ t('payNow', { x: rupees(data().money!.due) }) }}</button>}}
    @case ('wait') {<p class="white">{{ word(stepWord(step()!.key)) }}</p>
      <div class="meter" role="progressbar" [attr.aria-label]="word(stepWord(step()!.key))" aria-valuemin="0" [attr.aria-valuemax]="step()!.limit_min" [attr.aria-valuenow]="Math.min(min(), step()!.limit_min)"><i [class.over]="over() > 0" [style.width.%]="Math.min(100, 100 * min() / step()!.limit_min)"></i></div>
      <div class="row wrap"><p class="white num">{{ span(min()) }} {{ over() > 0 ? '(' + t('late', { x: span(over()) }) + ')' : t('ofLimit', { x: span(step()!.limit_min) }) }}</p>@if (min() >= 10) {<button sc="plain" [dark]="true" icon="bell" [busy]="do.busy()" (click)="do.run('help.nudge', { stepId: step()!.id }, t('reminded'))">{{ t('remind') }}</button>}</div>
      @if (do.error()) {<p class="oops" role="alert">{{ do.error() }}</p>}}
  }`,
  styles: `:host { background: var(--plum); margin: -16px -16px 0; padding: 16px 16px 24px; display: flex; flex-direction: column; align-items: flex-start; gap: 12px; } .gate { letter-spacing: 6px; } .hint { max-width: 220px; font-size: var(--body); color: #fff; } .meter { width: 100%; max-width: 460px; background: #6b4563; } .meter i { background: var(--line); } .meter .over { background: #ff9a8f; } .oops { color: #ffc9c3; }
    @media (min-width: 900px) { :host { margin: -32px -32px 0; padding: 32px 32px 24px; } }` })
export class Now extends View {
  readonly data = input.required<Out<'home'>>(); readonly book = output<void>();
  protected readonly do = doer(); protected readonly Math = Math; protected readonly stepWord = stepWord;
  /** The family's own turn comes first, then whatever has a clock running. */
  protected readonly step = computed(() => { const a = this.data().steps.filter(x => x.status === 'active'); return a.find(x => x.holder === 'family') ?? a.find(x => x.limit_min) ?? a[0]; });
  protected readonly min = computed(() => { const s = this.step(); return s?.started_at ? this.since(s.started_at) : 0; });
  protected readonly over = computed(() => { const s = this.step(); return s?.limit_min ? this.min() - s.limit_min : -1; });
  protected readonly where = computed(() => { const d = this.data(); return this.join(this.app.hat()?.type === 'attender' && d.patient.name, d.visit?.place, d.visit?.doctor?.name); });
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
