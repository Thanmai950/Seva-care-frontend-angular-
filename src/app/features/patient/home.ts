import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { doer, load } from '../../core/load';
import { tabsFor } from '../../core/tabs';
import { UI, View } from '../../ui';
import { AskCard } from '../insurance/ask-card';
import { Book, type Moving } from './book';
import { HelpState } from './help-state';
import { TestCard } from '../tests/track';
import { Now } from './now';

/** The first screen for patients and attenders: what happens now, the ways on, and anything that needs them. */
@Component({ selector: 'sc-home', imports: [UI, AskCard, Book, HelpState, Now, RouterLink, TestCard], template: `
  @if (got.data(); as d) {<div class="page"><header class="hello"><h1>{{ t('namaste', { x: app.me()?.name ?? '' }) }}</h1><p class="small w5 who">@if (app.hat()?.type === 'attender') {{{ t('careOf', { x: d.patient.name }) }}, }<span class="num">{{ d.patient.uhid }}</span>, {{ dateLabel(today()) }}</p></header>
    <div class="leaf"><div class="help"><a class="sos" routerLink="/emergency"><sc-icon name="ambulance" [size]="26" /><span class="w6">{{ t('sos') }}</span><span class="small">{{ t('sosSub') }}</span></a><a class="sos calm" routerLink="/emergency" [queryParams]="{ book: 1 }"><sc-icon name="calendar" [size]="26" /><span class="w6">{{ t('bookLater') }}</span><span class="small">{{ t('bookLaterSub') }}</span></a></div><div class="bento" [class.owes]="owes()">
      <sc-now [data]="d" />
      <button type="button" class="go book" (click)="app.go('book')"><sc-tile icon="doctor" [lit]="true" /><span><span class="w6 block name">{{ t('bookVisit') }}</span><span class="small block">{{ t('bookSub') }}</span></span></button>
      @if (d.access.medical) {<button type="button" class="go reports" (click)="app.go('care')"><sc-tile icon="lab" /><span class="grow"><span class="w6 block">{{ t('myReports') }}</span><span class="small muted block">{{ t('testsTitle') }}</span></span>@if (fresh()) {<sc-tag tone="good">{{ t('newReports', { x: fresh() }) }}</sc-tag>}</button>
      <button type="button" class="go pills" (click)="app.go('care')"><sc-tile icon="pill" /><span class="grow"><span class="w6 block">{{ t('medicines') }}</span><span class="small muted block">{{ !care.data() ? '…' : meds().length ? t('medsToday', { x: meds().length }) : t('noneNow') }}</span></span></button>}
      @if (owes()) {<div class="owe"><sc-tile icon="bill" [red]="true" /><div class="grow"><p class="w6">{{ t('billDue') }} <span class="num">{{ rupees(d.money!.due) }}</span></p><p class="small">{{ t('total') }} <span class="num">{{ rupees(d.money!.total) }}</span>@if (d.money!.status !== 'none') {. {{ t('insurancePays') }} <span class="num">{{ rupees(d.money!.insurer) }}</span>}</p></div><button sc="pay" (click)="app.go('bill')">{{ t('seeBill') }}</button></div>}
    </div>
    <nav class="ways" [attr.aria-label]="t('more')">@for (x of ways(); track x.key) {<a [routerLink]="'/' + x.key"><sc-tile [icon]="x.icon" [red]="x.key === 'help' && !!d.visit" /><span class="w6">{{ x.label }}</span></a>}</nav>
    <div class="columns"><div class="stack loose">
      @if (d.claim?.ask && d.access.pay) {<sc-ask-card class="plate" [patientId]="pid()!" [ask]="d.claim!.ask!" [kinds]="d.claim!.askKinds" />}
      @if (d.claim?.query) {<sc-notice tone="warn" icon="shield">The insurer has a question: {{ d.claim!.query }}. Our insurance desk is replying</sc-notice>}
      @if (d.tests.length) {<sc-section [heading]="t('testsTitle')">@for (x of d.tests; track x.id) {<sc-test [test]="x" [fresh]="true" />}</sc-section>}
      @if (meds().length) {<sc-section [heading]="t('todayMeds')"><div class="list">@for (m of meds(); track m.id) {<div><sc-tile icon="pill" /><div class="grow"><p class="w5">{{ m.name }}</p><p class="small muted">{{ times(m.details) }}</p></div>@if (m.next) {<sc-tag [icon]="'clock'">{{ clockTime(m.next) }}</sc-tag>}</div>}</div></sc-section>}
      @if (d.upcoming.length) {<sc-section [heading]="t('upcoming')"><div class="list">@for (u of d.upcoming; track u.id) {<div class="wrap"><div class="basis"><p class="w6">{{ u.doctor?.name }}</p><p class="small muted">{{ dateLabel(u.date) }}. {{ t('token') }} {{ u.token }}</p></div><div class="row tight"><button sc="quiet" (click)="move.set($any(u))">{{ t('changeDay') }}</button><sc-sure kind="quiet" [label]="t('cancel')" [sure]="t('cancel') + '?'" [busy]="do.busy()" (done)="do.run('visit.cancel', { visitId: u.id }, 'Booking cancelled')" /></div></div>}</div>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}</sc-section>}
      </div><div class="stack loose">
        @if (d.operation; as o) {<sc-section [heading]="t('operation')"><div class="op" [class.over]="o.status === 'done'">@if (o.name) {<p class="w6">{{ o.name }}</p>}<p aria-live="polite">{{ o.status === 'planned' ? t('opPlanned', { x: dayTime(o.startAt) }) : o.status === 'running' ? t('opRunning', { x: clockTime(o.startAt), y: o.minutes }) : t('opDone', { x: dayTime(o.endedAt!) }) }}</p></div></sc-section>}
        @if (d.note; as n) {<sc-section [heading]="t('fromDoctor')"><div class="panel stack tight"><p class="lead">{{ n.text }}</p><p class="small muted">{{ n.by }}, {{ dayTime(n.at) }}</p></div></sc-section>}
        @if (d.tasks.length) {<sc-section [heading]="t('help')">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</sc-section>}
        @if (d.steps.length) {<sc-section [heading]="t('journey')"><sc-line [steps]="d.steps" /></sc-section>}
      </div></div></div></div>
    @if (move(); as m) {<sc-sheet [heading]="t('changeDay')" (closed)="move.set(null)"><sc-book [patientId]="pid()!" [moving]="m" (done)="move.set(null)" /></sc-sheet>}
  } @else {<sc-loading [error]="got.error()" />}`, styles: `.help { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .sos { display: grid; grid-template-columns: auto 1fr; column-gap: 14px; align-content: center; min-height: 72px; padding: 14px 18px; border-radius: 20px; background: #ffdad2; color: var(--bad); text-decoration: none; } .sos .w6 { font-size: 16px; line-height: 1.25; } .sos sc-icon { grid-row: span 2; align-self: center; } .calm { background: var(--mint); color: var(--brand); } @media (max-width: 700px) { .sos { grid-template-columns: 1fr; padding: 14px; row-gap: 4px; align-content: start; } .sos sc-icon { grid-row: auto; justify-self: start; } } .sos sc-icon { color: inherit; } .op { border-left: 6px solid var(--coral); padding-left: 14px; } .op.over { border-color: var(--hair); } .block { display: block; }
    .hello { padding: 6px 0 2px; } .hello h1 { font-size: 24px; line-height: 1.2; letter-spacing: -.02em; } .who { width: fit-content; background: #e8edeb; border-radius: 14px; padding: 4px 12px; margin-top: 8px; color: var(--ink2); }
    .bento { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; } sc-now, .owe { grid-column: 1 / -1; } .go { background: #fff; border-radius: 20px; padding: 16px; box-shadow: var(--lift); display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-width: 0; } .book { grid-row: span 2; background: var(--mint-soft); flex-direction: column; align-items: flex-start; justify-content: space-between; min-height: 150px; color: var(--brand-dark); } .book:last-child, .book:nth-last-child(2):has(+ .owe) { grid-column: 1 / -1; min-height: 0; flex-direction: row; justify-content: flex-start; align-items: center; } .name { font-size: 17px; line-height: 1.25; }
    .owe { background: #fff0ec; border-radius: 20px; padding: 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; } .owe > .grow { flex: 1 1 150px; } .owe p { color: #5c1300; }
    .ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 12px; } .ways a { background: #fff; border-radius: 20px; padding: 14px 8px; box-shadow: var(--lift); display: flex; flex-direction: column; align-items: center; gap: 8px; text-decoration: none; text-align: center; }
    @media (max-width: 359px) { .reports, .pills { flex-direction: column; align-items: flex-start; gap: 8px; } }
    @media (hover: hover) { .go:hover, .ways a:hover { box-shadow: var(--lift-more); } }
    @media (min-width: 640px) { .bento { grid-template-columns: 1.5fr 1fr 1fr; } sc-now { grid-column: 1; grid-row: 1 / span 3; } .book { grid-column: 2 / -1; grid-row: auto; min-height: 120px; } .book:last-child, .book:nth-last-child(2):has(+ .owe) { grid-column: 2 / -1; } .owe { grid-column: 2 / -1; } .ways { display: none; } }
    @media (min-width: 640px) and (max-width: 899px) { .ways { display: grid; } }
    @media (min-width: 900px) { .bento { gap: 20px; } .hello h1 { font-size: 30px; } }` })
export class Home extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer(); protected readonly move = signal<Moving | null>(null);
  private readonly care = load('care', () => { const patientId = this.pid(), h = this.app.hat(); return patientId && (h?.type === 'patient' || h?.canMedical) ? { patientId } : null; });
  protected readonly owes = computed(() => { const d = this.got.data(); return !!d?.access.pay && (d.money?.due ?? 0) > 0; }); protected readonly fresh = computed(() => (this.care.data()?.reports ?? []).filter(r => r.status === 'done' && r.at > Date.now() - 86_400_000).length);
  protected readonly ways = computed(() => tabsFor(this.app.hat(), this.app.info(), this.t).filter(x => ['bill', 'help', 'family'].includes(x.key)));
  protected times(d: any) { return d.times.map((x: string) => this.clockTime(Date.parse(`2026-01-01T${x}:00+05:30`))).join(', '); }
  protected readonly meds = computed(() => (this.care.data()?.medicines ?? []).slice(0, 5));
}
