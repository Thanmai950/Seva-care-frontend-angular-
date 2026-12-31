import { Component, computed, input } from '@angular/core';
import { rangeText, valueText, type Flag, type Value } from '@server/tests';
import type { Out } from '../../core/api';
import { isoDay } from '../../core/format';
import { UI, View } from '../../ui';

export type Report = Out<'report.get'>;
type Shown = Report['vals'][number];

/** Where a value sits, from 0 to 100. The usual range always has the same width, so every bar reads the same way. */
export function spot(v: Pick<Value, 'num' | 'low' | 'high' | 'critLow' | 'critHigh'>): { from: number; to: number; at: number } | null {
  const { num, low, high } = v;
  if (num == null || (low == null && high == null)) return null;
  const part = (x: number, whole: number) => Math.min(1, Math.max(0, whole > 0 ? x / whole : 1));
  if (low != null && high != null) {
    const wide = high - low;
    return { from: 28, to: 72, at: num < low ? 23 - 20 * part(low - num, v.critLow != null ? low - v.critLow : wide) : num > high ? 77 + 20 * part(num - high, v.critHigh != null ? v.critHigh - high : wide) : 28 + 44 * part(num - low, wide) };
  }
  if (high != null) return { from: 0, to: 65, at: num > high ? 70 + 27 * part(num - high, v.critHigh != null ? v.critHigh - high : high) : Math.max(2, 65 * part(num, high)) };
  return { from: 35, to: 100, at: num < low! ? 30 * part(num, low!) : 35 + 62 * part(num - low!, low!) };
}
/** One value on the line of what is usual. The words beside it say the same, so colour is never the only sign. */
@Component({ selector: 'sc-range', template: `@if (at(); as a) {<div class="bar" aria-hidden="true"><i [style.left.%]="a.from" [style.width.%]="a.to - a.from"></i><b [class.out]="!!v().flag" [style.left.%]="a.at"></b></div>}`,
  styles: `.bar { position: relative; height: 10px; border-radius: 5px; background: var(--hair); margin: 6px 8px; } i { position: absolute; inset-block: 0; border-radius: 5px; background: #a9cbc6; } b { position: absolute; top: 50%; width: 18px; height: 18px; border-radius: 50%; transform: translate(-50%, -50%); background: var(--brand); border: 3px solid #fff; box-shadow: 0 0 0 1px var(--brand); } b.out { background: var(--coral); box-shadow: 0 0 0 1px var(--warn); }` })
export class Range { readonly v = input.required<Value>(); protected readonly at = computed(() => spot(this.v())); }

/** The same value over the last visits, with the usual range as a band behind it. */
@Component({ selector: 'sc-trend', imports: [UI], template: `<div class="plot" aria-hidden="true">@if (band(); as b) {<i class="band" [style.top.%]="b.top" [style.height.%]="b.tall"></i>}<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline [attr.points]="line()" /></svg>@for (p of points(); track $index) {<b [style.left.%]="p.x" [style.top.%]="p.y" [class.last]="$last"></b>}</div>
  <p class="small muted">{{ t('earlier') }}: @for (p of v().past; track p.at) {{{ $first ? '' : ', ' }}{{ fullDate(iso(p.at)) }} <b class="num">{{ value({ value: '' + p.num, num: p.num }) }}</b>}</p>`,
  styles: `:host { display: block; } .plot { position: relative; height: 56px; margin: 8px; } svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } polyline { fill: none; stroke: var(--brand); stroke-width: 2; vector-effect: non-scaling-stroke; } .band { position: absolute; inset-inline: -8px; background: #dcebe8; border-radius: 6px; } b { position: absolute; width: 10px; height: 10px; border-radius: 50%; background: #fff; border: 2px solid var(--brand); transform: translate(-50%, -50%); } b.last { background: var(--brand); } p b { all: unset; font-weight: 700; }` })
export class Trend extends View {
  readonly v = input.required<Shown>();
  private readonly all = computed(() => [...this.v().past.map(p => p.num), this.v().num!]);
  private readonly ends = computed(() => { const v = this.v(), n = this.all().concat([v.low, v.high].filter(x => x != null)), a = Math.min(...n), b = Math.max(...n), gap = (b - a || 1) * .12; return [a - gap, b + gap] as const; });
  private y(n: number) { const [a, b] = this.ends(); return 100 - (n - a) / (b - a) * 100; }
  protected readonly points = computed(() => this.all().map((n, i, l) => ({ x: l.length > 1 ? i / (l.length - 1) * 100 : 50, y: this.y(n) })));
  protected readonly line = computed(() => this.points().map(p => `${p.x},${p.y}`).join(' '));
  protected readonly band = computed(() => { const v = this.v(); if (v.low == null && v.high == null) return null; const top = v.high != null ? this.y(v.high) : 0, end = v.low != null ? this.y(v.low) : 100; return { top, tall: end - top }; });
  protected readonly iso = isoDay; protected readonly value = valueText;
}

const TONE: Record<Flag, 'good' | 'warn' | 'bad'> = { '': 'good', L: 'warn', H: 'warn', A: 'warn', LL: 'bad', HH: 'bad' };
/** Every value of a blood or urine report: the number, whether it is usual, and what it stands for. */
@Component({ selector: 'sc-values', imports: [UI, Range, Trend], template: `<ul class="vals">@for (v of list(); track v.key) {<li [class.out]="!!v.flag"><div class="row between top"><div class="grow"><p class="w6">{{ v.name }}</p><p class="small muted">{{ usual(v) }}</p></div><div class="end"><p class="num title w6">{{ value(v) }}<span class="small unit">{{ v.unit }}</span></p></div></div>
  <sc-range [v]="v" /><div class="row between wrap"><sc-tag [tone]="tone[v.flag]" [icon]="v.flag ? 'alert' : 'check'">{{ t(v.flag ? $any('f_' + v.flag) : 'f_ok') }}</sc-tag></div>
  @if (meaning(v); as m) {<p class="small">{{ m }}</p>}@if (v.past.length && v.num != null) {<sc-trend [v]="v" />}</li>}</ul>`,
  styles: `.vals { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); align-items: start; } li { background: var(--floor); --well: #fff; border-radius: var(--row); padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; min-width: 0; } li.out { background: var(--warn-soft); } .unit { font-weight: 500; padding-inline-start: 4px; }` })
export class Values extends View {
  readonly vals = input.required<Shown[]>(); protected readonly tone = TONE; protected readonly value = valueText;
  /** What needs a look comes first. */
  protected readonly list = computed(() => [...this.vals()].sort((a, b) => this.weight(b) - this.weight(a)));
  private weight(v: Shown) { return v.flag === 'HH' || v.flag === 'LL' ? 2 : v.flag ? 1 : 0; }
  protected usual(v: Shown) { const r = this.app.lang() === 'en' ? rangeText(v) : rangeText(v).replace(' to ', ' – ').replace('below ', '< ').replace('above ', '> '); return r ? this.t('usualRange', { x: r }) : ''; }
  protected meaning(v: Shown) { const k = 'm_' + v.key, w = this.word(k); return w && w !== k ? w : ''; }
}
