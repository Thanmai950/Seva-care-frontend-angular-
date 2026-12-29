import { Component, computed, linkedSignal, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import type { Row } from '@server/schema';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { wide } from '../../ui/wide';
import { Chart } from './chart';

const STATE: Record<string, string> = { booked: 'Not here yet', arrived: 'Waiting', with_doctor: 'With you', after_doctor: 'Seen', ended: 'Seen' };
/** Patients on the left and the open chart on the right for tablets; one at a time on a phone. */
@Component({ selector: 'sc-patients', imports: [UI, NgTemplateOutlet, RouterLink, Chart], template: `
  <ng-template #item let-v><a [routerLink]="['/patients', v.id]" [attr.aria-current]="v.id === current() ? 'true' : null"><b class="bed lead w6 num" [class.faint]="v.ended">{{ v.bed ? v.bed.number : v.token }}</b><span class="grow"><span class="w5 cut">{{ v.patient.name }}</span><span class="small muted cut">{{ v.reason ?? 'No reason given' }}</span></span>
    @if (v.dosesDue > 0 && role() === 'nurse') {<sc-tag tone="warn" icon="pill">{{ v.dosesDue }} due</sc-tag>} @else if (alarm(v); as a) {<sc-tag tone="bad" icon="alert">{{ a }}</sc-tag>} @else if (v.kind === 'opd') {<sc-tag [tone]="v.status === 'with_doctor' ? 'good' : 'plain'">{{ state[v.status] }}</sc-tag>} @else if (v.status !== 'admitted') {<sc-tag>Going home</sc-tag>}</a></ng-template>
  @if (got.data(); as d) {
    @if (wide() || !id()) {<div class="list-side"><h1 class="title pad-side">Patients</h1>
      @for (g of groups(); track g.name) {<h2 class="small muted pad-side">{{ g.name }}</h2>@for (v of g.list; track v.id) {<ng-container *ngTemplateOutlet="item; context: { $implicit: v }" />}}
      @if (!groups().length) {<sc-empty>No patients right now</sc-empty>}</div>}
    @if (current(); as open) {<div class="chart-side">@for (v of [open]; track v) {<sc-chart [visitId]="v" [back]="!wide()" />}</div>} @else if (wide()) {<sc-empty class="chart-side" icon="doctor">Choose a patient</sc-empty>}
  } @else {<sc-page heading="Patients"><sc-loading [error]="got.error()" /></sc-page>}`,
  styles: `:host { display: block; } .list-side { padding-top: 16px; } .pad-side { padding: 4px 16px 8px; } h2.pad-side { padding-top: 16px; } a { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--hair); text-decoration: none; min-height: 60px; } a[aria-current], a:hover { background: var(--floor); } .bed { width: 44px; text-align: center; flex: none; } .cut { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media (min-width: 900px) { :host { position: absolute; inset: 0; display: flex; } .list-side { width: 340px; flex: none; border-inline-end: 1px solid var(--hair); overflow: auto; } .chart-side { flex: 1; min-width: 0; overflow: auto; } :host-context(main:has(.strip)) { position: static; height: 100%; } }` })
export class Patients extends View {
  readonly id = input<string>(); protected readonly got = load('care.list'); protected readonly wide = wide; protected readonly state = STATE;
  protected readonly ipd = computed(() => [...this.got.data()?.ipd ?? []].sort((a, b) => b.dosesDue - a.dosesDue));
  protected readonly groups = computed(() => {
    const ipd = this.ipd(), opd = this.got.data()?.opd ?? [], ward = (v: Row) => v.bed?.ward as string;
    return [{ name: 'Today’s tokens', list: opd as Row[] }, ...(this.role() === 'nurse' ? [...new Set(ipd.map(ward))].map(w => ({ name: w, list: ipd.filter(v => ward(v) === w) as Row[] })) : [{ name: 'In the wards', list: ipd as Row[] }])].filter(g => g.list.length);
  });
  /** On a big screen the person who is in the room now is opened first, and stays open when the list changes. */
  protected readonly current = linkedSignal<{ id?: string; first: string | null }, string | null>({ source: () => ({ id: this.id(), first: this.first() }), computation: (now, was) => now.id ?? (wide() ? was?.value ?? now.first : null) });
  private readonly first = computed(() => { const opd = this.got.data()?.opd ?? []; return ((opd.find(v => v.status === 'with_doctor') ?? opd.find(v => v.status === 'arrived') ?? this.ipd()[0])?.id as string | undefined) ?? null; });
  protected alarm(v: Row) { return v.vitals?.spo2 < 94 && v.vitals.spo2 ? `Oxygen ${v.vitals.spo2}%` : v.vitals?.temp >= 38.5 ? `Fever ${Number(v.vitals.temp).toFixed(1)}°` : null; }
}
