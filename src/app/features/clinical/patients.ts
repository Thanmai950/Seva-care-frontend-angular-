import { Component, computed, linkedSignal, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import type { Row } from '@server/schema';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { wide } from '../../ui/wide';
import { Chart } from './chart';

const STATE: Record<string, string> = { booked: 'Not here', arrived: 'Waiting', with_doctor: 'With you', after_doctor: 'Seen', ended: 'Seen' };
/** Patients on the left and the open chart on the right for tablets; one at a time on a phone. */
@Component({ selector: 'sc-patients', imports: [UI, NgTemplateOutlet, RouterLink, Chart], template: `
  <ng-template #item let-v><a [routerLink]="['/patients', v.id]" [attr.aria-current]="v.id === current() ? 'true' : null"><span class="pic" [class.gone]="v.ended"><sc-face [name]="v.patient.name" [size]="44" /><b class="bed w6 num">{{ v.bed ? v.bed.number : v.token }}</b></span><span class="grow"><span class="w6 cut">{{ v.patient.name }}</span><span class="small muted cut">{{ v.reason ?? 'No reason given' }}</span></span>
    @if (v.dosesDue > 0 && role() === 'nurse') {<sc-tag tone="warn" icon="pill">{{ v.dosesDue }} due</sc-tag>} @else if (alarm(v); as a) {<sc-tag tone="bad" icon="alert">{{ a }}</sc-tag>} @else if (v.kind === 'opd') {<sc-tag [tone]="v.status === 'with_doctor' ? 'good' : 'plain'">{{ state[v.status] }}</sc-tag>} @else if (v.status !== 'admitted') {<sc-tag>Going home</sc-tag>}</a></ng-template>
  @if (got.data(); as d) {
    @if (wide() || !id()) {<sc-page class="list-side" heading="Patients" [big]="'' + counts()[0][1]" [sub]="counts()[0][0] + ', ' + counts()[1][1] + ' ' + counts()[1][0]" [alert]="counts()[2][1] ? counts()[2][1] + ' ' + counts()[2][0] : null">
      @for (g of groups(); track g.name) {<section class="stack mid"><h2 class="w6">{{ g.name }}</h2><div class="list">@for (v of g.list; track v.id) {<ng-container *ngTemplateOutlet="item; context: { $implicit: v }" />}</div></section>}
      @if (!groups().length) {<sc-empty>No patients right now</sc-empty>}</sc-page>}
    @if (current(); as open) {<div class="chart-side" [class.flat]="wide()">@for (v of [open]; track v) {<sc-chart [visitId]="v" [back]="!wide()" />}</div>} @else if (wide()) {<sc-empty class="chart-side" icon="doctor">Choose a patient</sc-empty>}
  } @else {<sc-page heading="Patients"><sc-loading [error]="got.error()" /></sc-page>}`,
  styles: `:host { display: block; } h2 { font-size: 20px; } .pic { position: relative; flex: none; } .gone { opacity: .55; } .bed { position: absolute; bottom: -6px; left: 50%; transform: translateX(-50%); min-width: 26px; padding: 0 6px; text-align: center; font-size: 12px; line-height: 18px; background: var(--brand); color: #fff; border-radius: 9px; white-space: nowrap; } .cut { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .small.cut { color: var(--ink2); }
    @media (min-width: 900px) { :host { position: absolute; inset: 0; display: flex; gap: 20px; padding: 24px; } .list-side { width: 340px; flex: none; } .list-side, .chart-side { background: #fff; border-radius: var(--round); overflow: auto; padding: 0; box-shadow: var(--lift); } .list-side ::ng-deep .head { padding: 24px 20px 0; } .list-side ::ng-deep .leaf { padding: 16px 20px 24px; } .chart-side { flex: 1; min-width: 0; } a[aria-current] .small.cut { color: var(--on-brand); } a[aria-current] .bed { background: var(--brand-dark); } :host-context(main:has(.strip)) { position: static; height: 100%; } }` })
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
  /** The day at a glance, above the list. */
  protected readonly counts = computed((): [string, number, boolean][] => {
    const opd = this.got.data()?.opd ?? [], ipd = this.ipd(), due = ipd.filter(v => v.dosesDue > 0).length, ill = [...opd, ...ipd].filter(v => !v.ended && this.alarm(v)).length;
    return [this.role() === 'nurse' ? ['doses due', due, false] : ['waiting', opd.filter(v => v.status === 'arrived').length, false], ['in the wards', ipd.length, false], [ill === 1 ? 'needs you' : 'need you', ill, ill > 0]];
  });
  protected alarm(v: Row) { return v.vitals?.spo2 < 94 && v.vitals.spo2 ? `Oxygen ${v.vitals.spo2}%` : v.vitals?.temp >= 38.5 ? `Fever ${Number(v.vitals.temp).toFixed(1)}°` : null; }
}
