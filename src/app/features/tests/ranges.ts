import { Component, computed, signal } from '@angular/core';
import { rangeText, type Measure } from '@server/tests';
import { matches } from '../../core/format';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

type Item = Out<'forms.list'>[number];
interface Line { key?: string; name: string; unit: string; low: string; high: string; flow: string; fhigh: string; clow: string; chigh: string; usual: string; more: boolean }
const PREP = [['none', 'Nothing'], ['fasting', 'Empty stomach'], ['full_bladder', 'Full bladder'], ['no_metal', 'No metal']] as [string, string][];
const text = (n: number | null | undefined) => (n == null ? '' : String(n)), num = (s: string) => (s.trim() ? Number(s) : null);
/** What each blood test measures and what is usual on this hospital's own machines. */
@Component({ selector: 'sc-ranges', imports: [UI], template: `<sc-page heading="Test ranges" [big]="got.data() ? '' + toCheck() : ''" sub="tests your lab has not confirmed yet">@if (got.data()) {
  <sc-notice tone="plain" icon="lab">The ranges are starting values for adults. Compare each one with the paper that came with your machine, then save it.</sc-notice><sc-search [(value)]="q" label="Find a test" />
  <div class="grid">@for (x of list(); track x.id) {<button type="button" class="card stack tight" (click)="edit(x)"><span class="row between"><span class="w6 grow">{{ x.label }}</span>@if (x.form.confirmed) {<sc-tag tone="good" icon="check">Confirmed</sc-tag>} @else {<sc-tag tone="warn">Not confirmed</sc-tag>}</span><span class="small muted">{{ x.form.measures.length ? brief(x) : 'Written as text' }}</span></button>} @empty {<sc-empty>Nothing matches</sc-empty>}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (item(); as x) {<sc-sheet [heading]="x.label" [wide]="true" (closed)="item.set(null)"><div class="row wrap top"><sc-field class="basis" label="Sample" [(value)]="sample" hint="Blood, urine or swab" /><sc-pick class="basis" label="What the patient does before" [options]="prep" [(value)]="before" /></div>
    @for (m of lines(); track $index) {<div class="panel stack mid"><div class="cells"><sc-field label="What is measured" [(value)]="m.name" /><sc-field label="Unit" [(value)]="m.unit" /><sc-field label="Usual from" keys="decimal" [(value)]="m.low" /><sc-field label="Usual to" keys="decimal" [(value)]="m.high" /></div>
      @if (m.more) {<div class="cells"><sc-field label="Women, from" keys="decimal" [(value)]="m.flow" /><sc-field label="Women, to" keys="decimal" [(value)]="m.fhigh" /><sc-field label="Dangerous at or below" keys="decimal" [(value)]="m.clow" /><sc-field label="Dangerous at or above" keys="decimal" [(value)]="m.chigh" /></div><sc-field label="Or a usual word" [(value)]="m.usual" hint="For tests without a number, such as Negative" />}
      <div class="row wrap tight"><button sc="quiet" (click)="m.more = !m.more">{{ m.more ? 'Less' : 'Women, danger and words' }}</button><sc-sure kind="quiet" label="Remove" [a11y]="'Remove ' + m.name" sure="Yes, remove it" (done)="drop(m)" /></div></div>}
    <button sc="plain" icon="plus" (click)="add()">Add a value</button>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Confirm these ranges</button></sc-sheet>}`,
  styles: `.grid { --min: min(100%, 300px); } .cells { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); }` })
export class Ranges extends View {
  protected readonly got = load('forms.list'); protected readonly do = doer(); protected readonly q = signal(''); protected readonly item = signal<Item | null>(null); protected readonly sample = signal(''); protected readonly before = signal<any>('none'); protected readonly lines = signal<Line[]>([]); protected readonly prep = PREP;
  private readonly labs = computed(() => (this.got.data() ?? []).filter(x => x.category === 'lab')); protected readonly toCheck = computed(() => this.labs().filter(x => !x.form.confirmed).length);
  protected readonly list = computed(() => this.labs().filter(x => matches(this.q(), x.label, ...x.form.measures.map(m => m.name))));
  protected brief(x: Item) { return x.form.measures.map((m: Measure) => `${m.name} ${rangeText(m)}`).join(', '); }
  protected edit(x: Item) { this.do.error.set(null); this.sample.set(x.form.sample ?? ''); this.before.set(x.form.prep); this.lines.set(x.form.measures.map((m: Measure) => ({ key: m.key, name: m.name, unit: m.unit, low: text(m.low), high: text(m.high), flow: text(m.female?.[0]), fhigh: text(m.female?.[1]), clow: text(m.critLow), chigh: text(m.critHigh), usual: m.usual ?? '', more: false }))); this.item.set(x); }
  protected add() { this.lines.update(l => [...l, { name: '', unit: '', low: '', high: '', flow: '', fhigh: '', clow: '', chigh: '', usual: '', more: false }]); }
  protected drop(m: Line) { this.lines.update(l => l.filter(x => x !== m)); }
  protected async save() {
    const measures = this.lines().map(m => ({ key: m.key, name: m.name, unit: m.unit, low: num(m.low), high: num(m.high), ...(m.flow || m.fhigh ? { female: [num(m.flow), num(m.fhigh)] as [number | null, number | null] } : {}), critLow: num(m.clow), critHigh: num(m.chigh), ...(m.usual.trim() ? { usual: m.usual.trim() } : {}) }));
    if (await this.do.run('form.save', { id: this.item()!.id, sample: this.sample() || null, prep: this.before(), measures }, 'Confirmed')) this.item.set(null);
  }
}
