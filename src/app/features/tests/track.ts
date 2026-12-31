import { Component, computed, input, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { UI, View } from '../../ui';
import { ReportSheet } from './report';

type Test = Out<'care'>['reports'][number];
/** One test on the patient's phone: how far it is, how to prepare, and the report once a doctor has signed it. */
@Component({ selector: 'sc-test', imports: [UI, ReportSheet], host: { class: 'card stack mid' }, template: `
  <div class="row between top"><div class="row grow top"><sc-tile [icon]="test().kind === 'scan' ? 'scan' : 'lab'" [lit]="ready()" /><div class="grow"><p class="w6">{{ test().name }}</p><p class="small muted">{{ test().outside ? t('doneOutside') : ready() ? dayTime(test().at) : word(steps()[test().stage]) }}</p></div></div></div>@if (ready() && !test().outside) {<sc-tag [tone]="test().critical ? 'bad' : test().flagged ? 'warn' : 'good'" [icon]="test().flagged || test().critical ? 'alert' : 'check'">{{ test().critical || test().flagged ? t(test().kind === 'scan' ? 'scanTag' : 'outsideTag') : t('s_ready') }}</sc-tag>}
  @if (!ready() && !test().outside) {<ol class="track" [attr.aria-label]="test().name">@for (s of steps(); track s) {<li [class.done]="$index < test().stage" [class.now]="$index === test().stage" [attr.aria-current]="$index === test().stage ? 'step' : null"><i aria-hidden="true"></i><span>{{ word(s) }}</span></li>}</ol>}
  @if (test().planAt) {<sc-notice tone="good" icon="clock">{{ t('goAt', { x: dayTime(test().planAt!), y: test().planPlace ?? '' }) }}</sc-notice>}
  @if (test().again) {<sc-notice tone="warn">{{ t('sampleRetake', { x: test().again! }) }}</sc-notice>}
  @if (test().prep !== 'none') {<p>{{ word('p_' + test().prep) }}</p>}@if (test().askPregnant) {<p class="small muted">{{ t('tellPregnant') }}</p>}
  @if (ready() && !test().outside) {@if (test().plain) {<p>{{ test().plain }}</p>}<button [sc]="fresh() ? 'line' : 'plain'" icon="file" [attr.aria-label]="t('openReport') + ', ' + test().name" (click)="open.set(true)">{{ t('openReport') }}</button>}
  @if (open()) {<sc-report-sheet [id]="test().id" [name]="test().name" (closed)="open.set(false)" />}`,
  styles: `.track { display: flex; gap: 4px; } .track li { flex: 1; min-width: 0; font-size: 12px; line-height: 1.3; color: var(--ink3); } .track i { display: block; height: 8px; border-radius: 8px; background: var(--hair); margin-bottom: 6px; } .track .done i { background: var(--brand); } .track .now i { background: var(--sun); box-shadow: inset 0 0 0 1px var(--brand); } .track .now { color: var(--ink); font-weight: 700; } .track .done { color: var(--ink2); }` })
export class TestCard extends View {
  readonly test = input.required<Test>(); readonly fresh = input(false); protected readonly open = signal(false); protected readonly ready = computed(() => this.test().status === 'done');
  protected readonly steps = computed(() => ['s_ordered', this.test().kind === 'scan' ? 's_scan' : 's_sample', 's_check', 's_ready']);
}
