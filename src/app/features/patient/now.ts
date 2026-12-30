import { Component, computed, input } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { stepWord, UI, View } from '../../ui';

/** The one thing to know right now, on the green head of the home screen. */
@Component({ selector: 'sc-now', imports: [UI], template: `
  @switch (state()) {
    @case ('queue') {<h1 class="kick">{{ join(t('yourToken'), data().visit!.place) }}</h1><p class="sum" [class.mid]="false">{{ data().visit!.token }}</p>}
    @case ('gate') {<h1 class="kick" aria-live="polite">{{ title() }}</h1><p class="sum code">{{ data().visit!.gate }}</p>}
    @default {<p class="kick">{{ where() || data().patient.name }}</p><h1 class="long" aria-live="polite">{{ title() }}</h1>}}
  <p class="sub">{{ line() }}</p>
  @if (at()) {<div class="row between low"><div class="parts" aria-hidden="true">@for (s of parts(); track s.id) {<i [class]="s.status"></i>}</div><p class="small soft nowrap">{{ t('stepOf', { x: at(), y: data().steps.length }) }}</p></div>}
  @if (state() === 'pay' && data().access.pay && data().money) {<button sc (click)="app.go('bill')">{{ t('payNow', { x: rupees(data().money!.due) }) }}</button>}
  @if (state() === 'wait' && min() >= 10) {<button sc icon="bell" [busy]="do.busy()" (click)="do.run('help.nudge', { stepId: step()!.id }, t('reminded'))">{{ t('remind') }}</button>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}`,
  styles: `:host { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding-top: 14px; min-height: 176px; justify-content: flex-end; } .low { width: 100%; padding-top: 10px; } .parts { display: flex; gap: 4px; flex: 1; max-width: 240px; } .parts i { flex: 1; height: 8px; border-radius: 8px; background: var(--brand-dark); } .parts .done { background: var(--sun); } .parts .active { background: var(--coral); } .btn { margin-top: 10px; }` })
export class Now extends View {
  readonly data = input.required<Out<'home'>>();
  protected readonly do = doer(); 
  /** The family's own turn comes first, then whatever has a clock running. */
  protected readonly step = computed(() => { const a = this.data().steps.filter(x => x.status === 'active'); return a.find(x => x.holder === 'family') ?? a.find(x => x.limit_min) ?? a[0]; });
  protected readonly min = computed(() => { const s = this.step(); return s?.started_at ? this.since(s.started_at) : 0; });
  protected readonly over = computed(() => { const s = this.step(); return s?.limit_min ? this.min() - s.limit_min : -1; });
  protected readonly parts = computed(() => { const s = this.data().steps, by = (k: string) => s.filter(x => x.status === k); return [...by('done'), ...by('active'), ...by('waiting')]; });
  /** Which step of how many, once the visit has begun. */
  protected readonly at = computed(() => { const s = this.data().steps; return s.length ? Math.min(s.length, s.filter(x => x.status === 'done').length + 1) : 0; });
  protected readonly where = computed(() => { const d = this.data(); return this.join(d.visit?.place, d.visit?.doctor?.name); });
  protected readonly state = computed(() => { const d = this.data(), s = this.step(); return !d.visit ? 'none' : d.visit.gate ? 'gate' : d.queue ? 'queue' : s?.holder === 'family' ? 'pay' : s && s.key !== 'care' && s.limit_min ? 'wait' : 'care'; });
  /** The smaller line under it. */
  protected readonly line = computed(() => {
    const d = this.data(), s = this.step();
    switch (this.state()) {
      case 'queue': return this.title(); case 'gate': return this.t('gateCode'); case 'none': return d.patient.uhid;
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
