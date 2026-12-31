import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, linkedSignal, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { wide } from '../../ui/wide';
import { ReportSheet } from './report';
import { TestRow } from './test-row';

/** A doctor's reports: the ones to sign, new results for their patients, and what is still being done. Dangerous ones first. */
@Component({ selector: 'sc-results', imports: [UI, NgTemplateOutlet, ReportSheet, TestRow], template: `
  <ng-template #card let-o><sc-test-row [o]="o" [limit]="o.urgent ? 20 : 120">@if (o.result && o.status === 'done') {<p class="small brief">{{ o.result }}</p>}@if (o.status === 'open' || o.status === 'taken') {<p class="small w5">{{ o.status === 'open' ? 'Not started yet' : o.kind === 'scan' ? 'Scan started' : 'In the lab' }}</p>} @else {<button [sc]="o.status === 'check' && !o.critical || signs(o) ? 'main' : 'plain'" icon="file" [attr.aria-label]="(signs(o) ? 'Read and sign: ' : 'Open report: ') + o.name + ' for ' + o.patient.name" (click)="open.set(o)">{{ signs(o) ? 'Read and sign' : 'Open report' }}</button>}</sc-test-row></ng-template>
  <sc-page heading="Reports" [big]="got.data() ? '' + got.data()![first()].length : ''" [sub]="first() === 'toSign' ? 'waiting for your signature' : 'new results to read'" [alert]="danger() ? danger() + ' dangerous' : null">@if (got.data()) {
    @if (!wide()) {<div class="seg" role="radiogroup" aria-label="Which reports">@for (s of sets(); track s.key) {<button type="button" role="radio" [attr.aria-checked]="s.key === at()" (click)="at.set(s.key)">{{ s.name }}<b class="num">{{ s.list.length }}</b></button>}</div>}
    <div class="lanes" [style.--n]="sets().length">@for (s of sets(); track s.key) {@if (wide() || s.key === at()) {<section class="lane" [attr.aria-label]="s.name">@if (wide()) {<h2 class="w6">{{ s.name }} <span class="muted num">{{ s.list.length }}</span></h2>}@for (o of s.list; track o.id) {<ng-container *ngTemplateOutlet="card; context: { $implicit: o }" />} @empty {<sc-empty>Nothing here</sc-empty>}</section>}}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (open(); as o) {<sc-report-sheet [id]="o.id" [name]="o.name" (closed)="open.set(null)" />}`,
  styles: `.lanes { display: grid; gap: 16px; } .lane { display: flex; flex-direction: column; gap: 12px; min-width: 0; } h2 { font-size: 18px; } .seg button { display: block; } .seg b { display: block; font-size: 16px; } .brief { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; } @media (min-width: 680px) and (max-width: 899px) { .lane { display: grid; grid-template-columns: 1fr 1fr; align-items: start; } .lane .empty { grid-column: 1 / -1; } } @media (min-width: 900px) { .lanes { grid-template-columns: repeat(2, 1fr); } .lane ::ng-deep .card { background: #fff; --well: var(--floor); } } @media (min-width: 1280px) { .lanes { grid-template-columns: repeat(var(--n), 1fr); } }` })
export class Results extends View {
  protected readonly got = load('reports.mine'); protected readonly wide = wide; protected readonly open = signal<Row | null>(null);
  protected readonly first = computed((): 'toSign' | 'fresh' => this.got.data()?.signs.length ? 'toSign' : 'fresh');
  protected readonly at = linkedSignal<string>(() => this.first());
  protected readonly sets = computed(() => { const d = this.got.data(); return d ? [...(d.signs.length ? [{ key: 'toSign', name: 'To sign', list: d.toSign as Row[] }] : []), { key: 'fresh', name: 'New results', list: d.fresh as Row[] }, { key: 'waiting', name: 'Being done', list: d.waiting as Row[] }] : []; });
  protected signs(o: Row) { return o.status === 'check' && !!this.got.data()?.signs.includes(o.kind); }
  protected readonly danger = computed(() => { const d = this.got.data(); return d ? new Set([...d.toSign, ...d.fresh].filter(o => o.critical).map(o => o.id)).size : 0; });
}
