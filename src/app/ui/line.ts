import { Component, computed, input, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { Icon, Wait } from './basics';
import { View } from './view';

export const stepWord = (key: string) => (key === 'care' ? 'careStep' : key);
const COLOURS: Record<string, string> = { reception: '#35152F', doctor: '#1F5FD1', nurse: '#D13B77', lab: '#7A45C2', pharmacy: '#138A4B', billing: '#A86A00', insurance: '#DE5A12', insurer: '#DE5A12', family: '#FFC61A', support: '#0C8A93' }, PALE = '#E2DBE0';

/**
 * The line on the floor. Finished steps run straight in their department's colour, the line turns
 * at the step happening now, and the part still to walk is pale.
 */
@Component({ selector: 'sc-line', imports: [Icon, Wait], template: `
  @if (fold()) {<button type="button" class="link row tight fold" [attr.aria-expanded]="all()" (click)="all.set(!all())"><sc-icon name="check" [size]="18" class="good" />{{ t('stepsDone', { x: past().length }) }}</button>}
  <ol class="line">@for (x of stations(); track x.id) {<li [class]="x.status" [class.bend]="x.bend" [class.right]="x.right">
    <span class="track" aria-hidden="true">@if (x.from) {@if (x.bend) {<svg width="58" height="38" viewBox="0 0 58 38"><path d="M16 0V4L40 28V38" [attr.stroke]="x.from" stroke-width="8" fill="none" stroke-linejoin="round" /></svg>} @else {<i class="up" [style.background]="x.from"></i>}}@if (!$last) {<i class="down" [style.background]="x.color"></i>}<b [style.--c]="x.color"></b></span>
    <div><p [class]="x.status === 'active' ? 'lead w6' : 'w5'">{{ word(stepWord(x.key)) }}</p>
      @if (x.status === 'done') {<p class="small muted">{{ whenShort(x.done_at) }}{{ took(x) }}</p>}
      @if (x.status === 'active') {<p class="muted">{{ word('h_' + x.holder) }}</p>@if (x.holder !== 'family' && x.limit_min) {<sc-wait [from]="x.started_at" [limit]="x.limit_min" />}}</div></li>}</ol>` })
export class JourneyLine extends View {
  readonly steps = input.required<Row[]>();
  protected readonly all = signal(false); protected readonly stepWord = stepWord;
  // Steps can finish out of order, because departments work side by side.
  protected readonly past = computed(() => this.steps().filter(x => x['status'] === 'done').sort((a, b) => a['done_at'] - b['done_at']));
  protected readonly fold = computed(() => this.past().length > 3 && this.past().length < this.steps().length);
  protected readonly stations = computed(() => {
    const s = this.steps(), list = [...(this.fold() && !this.all() ? this.past().slice(-1) : this.past()), ...s.filter(x => x['status'] === 'active'), ...s.filter(x => x['status'] === 'waiting')];
    const colour = (x: Row) => (x['status'] === 'waiting' ? PALE : COLOURS[x['holder']] ?? '#35152F');
    return list.map((x, i): Row => ({ ...x, color: colour(x), from: i ? colour(list[i - 1]) : null, right: x['status'] !== 'done', bend: i > 0 && x['status'] !== 'done' && list[i - 1]['status'] === 'done' }));
  });
  protected took(x: Row) { const m = x['done_at'] && x['started_at'] ? Math.round((x['done_at'] - x['started_at']) / 60_000) : 0; return m > 1 && m < 2880 ? `, ${this.span(m)}` : ''; }
}
