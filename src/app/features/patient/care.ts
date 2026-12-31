import { Component, computed, signal } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { HealthTabs } from '../life/my-life';
import { TestCard } from '../tests/track';
import { Papers } from '../insurance/papers';

/** The patient's own record: medicines, readings, notes, tests and papers to print. */
@Component({ selector: 'sc-care', imports: [UI, Papers, HealthTabs, TestCard], template: `<sc-page [heading]="t('records')" [sub]="app.hat()?.name"><button sc aside icon="lock" (click)="app.go('life')">{{ t('shareRecord') }}</button><sc-health-tabs />@if (got.data(); as d) {
  <div class="facts"><div class="blood"><p class="small soft">{{ t('bloodGroup') }}</p><p class="big-text w6">{{ d.blood ?? '–' }}</p></div><div class="row allergy" [class.has]="d.allergies.length"><div class="grow"><p class="small muted">{{ t('allergies') }}</p><p class="w6">{{ d.allergies.length ? d.allergies.join(', ') : t('noneKnown') }}</p></div><sc-tile [icon]="d.allergies.length ? 'alert' : 'check'" [red]="d.allergies.length > 0" /></div></div>
  <sc-section [heading]="t('testsTitle')">@if (d.reports.length) {<div class="grid tests">@for (r of tests(); track r.id) {<sc-test [test]="r" [fresh]="r.at > yesterday" />}</div>@if (d.reports.length > 6 && !all()) {<button sc="quiet" (click)="all.set(true)">{{ t('earlier') }}, {{ d.reports.length - 6 }}</button>}} @else {<p class="muted">{{ t('noReports') }}</p>}</sc-section>
  <div class="columns"><div class="stack loose">
    <sc-section [heading]="t('medicines')"><div class="list">@for (m of d.medicines; track m.id) {<div><sc-tile icon="pill" /><div class="grow"><p class="w6">{{ m.name }}</p><p class="muted">{{ times(m.details) }}{{ m.details.food === 'before' ? ', before food' : m.details.food === 'after' ? ', after food' : '' }}, {{ m.details.days }} days{{ m.details.outside ? '. Buy from any pharmacy' : '' }}</p></div>@if (m.next) {<sc-tag icon="clock">{{ clockTime(m.next) }}</sc-tag>}</div>} @empty {<p class="muted">No medicines right now</p>}</div></sc-section>
    @if (readings().length) {<sc-section heading="Latest readings"><div class="reads">@for (r of readings(); track r[0]) {<div><p class="small muted">{{ r[0] }}</p><p class="title w6 num">{{ r[1] }}</p></div>}</div><p class="small muted">{{ dayTime(d.vitals[0].created_at) }}</p></sc-section>}
    <sc-section heading="Old reports"><p class="muted">Add photos of earlier reports so your doctor can see them.</p><sc-papers [patientId]="pid()!" [kinds]="['old_report']" /></sc-section></div>
  <div class="stack loose">
    @if (visits().length) {<sc-section [heading]="t('myPapers')"><div class="list">@for (x of visits(); track x.id) {<div class="wrap between"><p class="w5">{{ dateLabel(x.date) }}</p><div class="row tight"><sc-paper look="quiet" [visitId]="x.id" kind="doctor" [label]="t('doctorPaper')" [a11y]="t('doctorPaper') + ', ' + dateLabel(x.date)" /><sc-paper look="quiet" [visitId]="x.id" kind="reports" [label]="t('testPaper')" [a11y]="t('testPaper') + ', ' + dateLabel(x.date)" /></div></div>}</div></sc-section>}
    @if (d.notes.length) {<sc-section [heading]="t('fromDoctor')">@for (n of d.notes; track n.id) {<div class="card"><p class="pre">{{ n.text }}</p><p class="small muted">{{ n.by }}, {{ dayTime(n.at) }}</p></div>}</sc-section>}
  </div></div>} @else {<sc-loading [error]="got.error()" />}</sc-page>`, styles: `.facts { display: grid; grid-template-columns: 1fr 1.6fr; gap: 14px; } .facts > * { border-radius: 20px; padding: 16px; box-shadow: var(--lift); } .blood { background: var(--brand); color: #fff; } .allergy { background: #fff; } .tests { --min: min(100%, 300px); align-items: start; }` })
export class Care extends View {
  protected readonly got = load('care', this.ofPatient);
  protected readonly all = signal(false); protected readonly yesterday = Date.now() - 86_400_000; protected readonly tests = computed(() => { const l = this.got.data()?.reports ?? []; return this.all() ? l : l.slice(0, 6); });
  protected readonly visits = computed(() => { const d = this.got.data(); return d ? [...(d.current ? [d.current] : []), ...d.visits.filter(x => x.id !== d.current?.id)].slice(0, 8) : []; });
  protected readonly readings = computed(() => { const v = this.got.data()?.vitals[0]; return v ? ([['Blood pressure', v.sys && `${v.sys}/${v.dia}`], ['Pulse', v.pulse], ['Oxygen', v.spo2 && `${v.spo2}%`], ['Temperature', v.temp && `${Number(v.temp).toFixed(1)} °C`]] as const).filter(x => x[1]) : []; });
  protected times(d: any) { return d.times.map((x: string) => this.clockTime(Date.parse(`2026-01-01T${x}:00+05:30`))).join(', '); }
}
