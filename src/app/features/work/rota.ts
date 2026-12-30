import { Component, computed, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Row } from '@server/schema';
import { dayPlus } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Stepper } from '../../ui/stepper';
import { wide } from '../../ui/wide';

const SHORT: Record<string, string> = { morning: 'Morn', evening: 'Eve', night: 'Night', off: 'Off' };
const monday = (day: string) => dayPlus(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));

/** The week for everyone who works here. An administrator chooses a person to plan their days. */
@Component({ selector: 'sc-rota', imports: [NgTemplateOutlet, UI, Stepper], template: `<ng-template #name let-p><span class="w5 who">{{ p.name }}</span> <span [class]="p.onDuty ? 'small block good-text w5' : 'small block muted'">{{ p.onDuty ? 'On duty now' : roleName[p.role] }}</span></ng-template><sc-page heading="Rota" kick="The week" [sub]="got.data() ? onDuty() + ' of ' + got.data()!.people.length + ' on duty now' : ''"><sc-stepper aside unit="Week" [label]="dateLabel(from()).split(', ')[1] ?? dateLabel(from())" (move)="from.set(plus(from(), 7 * $event))" />
  @if (got.data(); as d) {<div class="scroll" tabindex="0" role="region" aria-label="Rota for the week"><table><thead><tr><th scope="col"><span class="visually-hidden">Person</span></th>@for (x of d.days; track x) {<th scope="col" class="small" [class.w6]="x === today()">{{ dateLabel(x).replace(',', '') }}</th>}</tr></thead>
    <tbody>@for (p of d.people; track p.id) {<tr><th scope="row"><span class="row tight"><sc-face [name]="p.name" [size]="36" />@if (edit()) {<button type="button" class="grow" (click)="plan(p)"><ng-container *ngTemplateOutlet="name; context: { $implicit: p }" /></button>} @else {<span class="grow"><ng-container *ngTemplateOutlet="name; context: { $implicit: p }" /></span>}</span></th>@for (x of d.days; track x) {<td [class]="cell(p, x)[1]"><span>{{ cell(p, x)[0] }}</span></td>}</tr>}</tbody></table></div>
    @if (edit()) {<p class="small muted">Choose a person to plan their week.</p>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (who(); as p) {<sc-sheet [heading]="p.name" (closed)="who.set(null)"><sc-checks label="Days" [options]="dayOptions()" [(value)]="days" /><sc-pick label="Shift" [(value)]="shift" [options]="[['morning', 'Morning'], ['evening', 'Evening'], ['night', 'Night'], ['off', 'Day off']]" />@if (shift() !== 'off') {<sc-field label="Where (optional)" [(value)]="area" hint="For example General ward" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!days().length" [busy]="do.busy()" (click)="save()">Save</button></sc-sheet>}`,
  styles: `.scroll { overflow-x: auto; background: #fff; border-radius: var(--round); border: 1px solid var(--hair); padding: 12px 16px; } table { border-collapse: collapse; width: 100%; min-width: 640px; table-layout: fixed; } th { font-weight: 400; text-align: center; color: var(--ink2); padding: 4px 2px 8px; } th.w6 { font-weight: 600; color: var(--ink); } thead th:first-child, tbody th { width: 210px; text-align: start; color: var(--ink); } tbody tr { border-top: 1px solid var(--hair); } tbody th { padding: 6px 8px 6px 0; } th button { min-height: 44px; text-align: start; } button .who { text-decoration: underline; text-decoration-color: var(--hair); text-underline-offset: 3px; } td { padding: 4px 2px; text-align: center; font-size: var(--small); font-weight: 500; } td span { display: block; border-radius: 10px; padding: 8px 2px; } .shift span { background: var(--floor); } .night span { background: var(--brand); color: #fff; } .leave span { background: var(--warn-soft); color: var(--warn); } .none { color: var(--ink3); } @media (max-width: 899px) { thead th:first-child, tbody th { width: 140px; } }` })
export class Rota extends View {
  protected readonly from = signal(wide() ? monday(this.today()) : this.today()); protected readonly got = load('rota.week', () => ({ from: this.from() })); protected readonly do = doer(); protected readonly plus = dayPlus;
  protected readonly edit = computed(() => this.role() === 'admin'); protected readonly who = signal<Row | null>(null); protected readonly days = signal<string[]>([]); protected readonly shift = signal<any>('morning'); protected readonly area = signal('');
  protected readonly dayOptions = computed(() => (this.got.data()?.days ?? []).map(d => [d, this.dateLabel(d)] as [string, string]));
  protected readonly onDuty = computed(() => (this.got.data()?.people ?? []).filter(p => p.onDuty).length);
  protected cell(p: Row, day: string): [string, string] { if (p.away.some((l: Row) => l.from <= day && l.to >= day)) return ['Leave', 'leave']; const x = p.shifts.find((y: Row) => y.day === day); return x ? [SHORT[x.shift], x.shift === 'off' ? 'none' : x.shift === 'night' ? 'night' : 'shift'] : ['–', 'none']; }
  protected plan(p: Row) { this.do.error.set(null); this.days.set((this.got.data()?.days ?? []).filter(d => d >= this.today())); this.shift.set('morning'); this.area.set(''); this.who.set(p); }
  protected async save() { if (await this.do.run('rota.set', { userId: this.who()!.id, days: this.days(), shift: this.shift(), area: this.shift() === 'off' ? '' : this.area() }, 'Rota saved')) this.who.set(null); }
}
