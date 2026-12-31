import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { wide } from '../../ui/wide';
import { EnterValues, PlanScan, Refuse, Safety, ScanWork } from './forms';
import { ReportSheet } from './report';
import { TestRow, type Stage } from './test-row';

type Job = 'values' | 'refuse' | 'plan' | 'start' | 'work' | 'report';
const HEAD: Record<Job, string> = { values: 'Enter values', refuse: 'Cannot use it', plan: 'Time for the scan', start: 'Before the scan', work: 'Pictures', report: '' };
/** The lab's work and the scan room's work, from the order to the signed report. A small hospital's lab does both. */
@Component({ selector: 'sc-test-room', imports: [UI, NgTemplateOutlet, EnterValues, PlanScan, Refuse, ReportSheet, Safety, ScanWork, TestRow], template: `
  <ng-template #card let-o><sc-test-row [o]="o" [limit]="limit(o)"><div class="row wrap tight">
    @if (o.status === 'open' && o.kind === 'lab') {<button sc icon="lab" [attr.aria-label]="'Sample taken: ' + o.name + ' for ' + o.patient.name" [busy]="do.busy() === o.id" (click)="take(o)">Sample taken</button>}
    @else if (o.status === 'open') {<button sc icon="scan" [attr.aria-label]="'Start: ' + o.name + ' for ' + o.patient.name" [busy]="do.busy() === o.id" (click)="start(o)">Start</button><button sc="plain" icon="clock" [attr.aria-label]="(o.plan_at ? 'Change time' : 'Give a time') + ': ' + o.name + ' for ' + o.patient.name" (click)="go('plan', o)">{{ o.plan_at ? 'Change time' : 'Give a time' }}</button>}
    @else if (o.status === 'taken' && o.kind === 'lab') {<button sc [attr.aria-label]="'Enter values: ' + o.name + ' for ' + o.patient.name" (click)="go('values', o)">Enter values</button><button sc="quiet" [attr.aria-label]="'Cannot use it: ' + o.name + ' for ' + o.patient.name" (click)="go('refuse', o)">Cannot use it</button>}
    @else if (o.status === 'taken') {<button sc icon="camera" [attr.aria-label]="'Add pictures: ' + o.name + ' for ' + o.patient.name" (click)="go('work', o)">{{ o.pictures ? 'Pictures, ' + o.pictures : 'Add pictures' }}</button>}
    @else {<button sc="plain" icon="file" [attr.aria-label]="'Open report: ' + o.name + ' for ' + o.patient.name" (click)="go('report', o)">Open report</button>@if (o.status === 'check' && o.kind === 'lab') {<button sc="quiet" [attr.aria-label]="'Change values: ' + o.name + ' for ' + o.patient.name" (click)="go('values', o)">Change values</button>}}</div></sc-test-row></ng-template>
  <sc-page [heading]="lab() ? 'Tests' : 'Scans'" [big]="got.data() ? '' + mine() : ''" [sub]="lab() ? 'waiting for a sample or a result' : 'waiting for a scan or its pictures'" [alert]="late() ? late() + ' late' : null">
  @if (got.data()) {@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    @if (!wide()) {<div class="seg" role="radiogroup" aria-label="Stage">@for (s of stages(); track s.key) {<button type="button" role="radio" [attr.aria-checked]="s.key === at()" (click)="at.set(s.key)">{{ s.name }}<b class="num">{{ s.list.length }}</b></button>}</div>}
    <div class="lanes" [style.--n]="stages().length">@for (s of stages(); track s.key) {@if (wide() || s.key === at()) {<section class="lane" [attr.aria-label]="s.name">@if (wide()) {<h2 class="w6">{{ s.name }} <span class="muted num">{{ s.list.length }}</span></h2>}@for (o of s.list; track o.id) {<ng-container *ngTemplateOutlet="card; context: { $implicit: o }" />} @empty {<sc-empty>Nothing here</sc-empty>}</section>}}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (open(); as w) {@if (w.job === 'report') {<sc-report-sheet [id]="w.o.id" [name]="w.o.name" (closed)="open.set(null)" />} @else {<sc-sheet [heading]="head[w.job] + ': ' + w.o.name" [wide]="w.job === 'values' || w.job === 'work'" (closed)="open.set(null)">@switch (w.job) {
    @case ('values') {<sc-enter-values [id]="w.o.id" (done)="open.set(null)" />} @case ('refuse') {<sc-refuse [id]="w.o.id" (done)="open.set(null)" />} @case ('plan') {<sc-plan-scan [order]="w.o" (done)="open.set(null)" />}
    @case ('start') {<sc-safety [order]="w.o" (done)="go('work', w.o)" />} @case ('work') {<sc-scan-work [id]="w.o.id" [checked]="!!got.data()!.checked['scan']" (done)="open.set(null)" />}}</sc-sheet>}}
  @if (label(); as x) {<sc-sheet heading="Write this on the tube" (closed)="label.set(null)"><p class="big-text w6 num tube">{{ x.no }}</p><p>{{ x.name }}, {{ x.who }}</p><button sc [full]="true" (click)="label.set(null)">Done</button></sc-sheet>}`,
  styles: `.lanes { display: grid; gap: 16px; } .lane { display: flex; flex-direction: column; gap: 12px; min-width: 0; } h2 { font-size: 18px; } .seg button { display: block; } .seg b { display: block; font-size: 16px; } .tube { letter-spacing: .14em; background: var(--good-soft); border-radius: 16px; padding: 20px; text-align: center; } @media (min-width: 680px) and (max-width: 899px) { .lane { display: grid; grid-template-columns: 1fr 1fr; align-items: start; } .lane .empty { grid-column: 1 / -1; } } @media (min-width: 900px) { .lanes { grid-template-columns: repeat(2, 1fr); } .lane ::ng-deep .card { background: #fff; --well: var(--floor); } } @media (min-width: 1280px) { .lanes { grid-template-columns: repeat(var(--n), 1fr); } }` })
export class TestRoom extends View {
  protected readonly got = load('tests.list'); protected readonly do = doer(); protected readonly wide = wide; protected readonly head = HEAD; protected readonly at = signal('open'); protected readonly open = signal<{ job: Job; o: Row } | null>(null); protected readonly label = signal<{ no: string; name: string; who: string } | null>(null);
  protected readonly lab = computed(() => this.role() === 'lab');
  protected readonly stages = computed((): Stage[] => { const all = (this.got.data()?.orders ?? []) as Row[], by = (s: string) => all.filter(o => o.status === s), sign = Object.values(this.got.data()?.checked ?? {}).some(Boolean) || by('check').length;
    return [{ key: 'open', name: this.lab() ? 'To collect' : 'To scan', list: by('open') }, { key: 'taken', name: this.lab() ? 'In the lab' : 'Add pictures', list: by('taken') }, ...(sign ? [{ key: 'check', name: 'To be signed', list: by('check') }] : []), { key: 'done', name: 'Finished', list: by('done') }]; });
  protected readonly mine = computed(() => this.stages().slice(0, 2).reduce((n, s) => n + s.list.length, 0));
  protected limit(o: Row) { return o.urgent ? 20 : 60; }
  protected readonly late = computed(() => this.stages().slice(0, 2).flatMap(s => s.list).filter(o => (o.status === 'open' && o.plan_at) ? o.plan_at < Date.now() : this.since(o.status === 'taken' ? o.taken_at : o.created_at) > this.limit(o)).length);
  protected go(job: Job, o: Row) { this.do.error.set(null); this.open.set({ job, o }); }
  protected async take(o: Row) { const r = await this.do.run('order.take', { id: o.id }, undefined, o.id); if (r?.sample_no) this.label.set({ no: r.sample_no, name: o.name, who: o.patient.name }); }
  protected async start(o: Row) { if (o.questions.length) return this.go('start', o); if (await this.do.run('scan.start', { id: o.id, answers: {}, agreed: [] }, 'Started', o.id)) this.go('work', o); }
}
