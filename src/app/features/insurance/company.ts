import { Component, computed, input, linkedSignal, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Out } from '../../core/api';
import { matches, plural, toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { ClaimLog } from '../billing/claim-log';
import { short } from '../board/parts';
import { PAPER } from './papers';

type Item = Out<'insurer.claims'>['claims'][number];
const TDS = [['10', '10%'], ['2', '2%'], ['0', 'None']] as const;
const group = (x: Item) => x.query || x.stage === 'pre_ok' ? 'hospital' : ['pre_sent', 'final_sent'].includes(x.stage) ? 'you' : 'done';
const SAYS: Record<string, string> = { pre_sent: 'First approval', final_sent: 'Final approval', pre_ok: 'First approval given', final_ok: 'Approved, to pay', settled: 'Paid', rejected: 'Refused' };

/** Said on every page of a company, so nobody takes the sample for the real one. */
@Component({ selector: 'sc-only-sample', imports: [UI], template: `<sc-notice tone="plain" icon="shield">Sample only. {{ company() }} is not connected to this app and decides nothing here. No real money moves.</sc-notice>` })
export class OnlySample { readonly company = input.required<string>(); }

/** One claim as the company sees it: what was asked, the bill, the papers, and four possible answers. */
@Component({ selector: 'sc-company-claim', imports: [UI, ClaimLog, OnlySample], template: `<sc-page [heading]="x().patient.name" kick="Claim" [sub]="says[x().stage]" [back]="true" (goBack)="app.go('company')"><sc-only-sample [company]="company()" /><div class="columns even"><div class="stack loose">
  <div><p class="w6">{{ x().reason }}</p><p class="muted">Policy {{ x().policyNo }}. Cover left {{ rupees(x().sumLeft) }}. {{ join(x().doctor, x().room && roomName[x().room], x().patient.dob && 'age ' + age(x().patient.dob)) }}</p>@if (x().clock_at) {<sc-wait [from]="x().clock_at" [limit]="x().clock_min" />}</div>
  <div class="row wrap wide"><div><p class="small muted">Asked for</p><p class="title w6 num">{{ rupees(asked()) }}</p></div><div><p class="small muted">Bill so far</p><p class="title w6 num">{{ rupees(x().total) }}</p></div>@if (x().pre_ok != null) {<div><p class="small muted">First approval</p><p class="title w6 num">{{ rupees(x().pre_ok) }}</p></div>}</div>
  @if (x().query) {<sc-notice tone="plain" icon="clock">Waiting for the hospital to answer: {{ x().query }}</sc-notice>}
  @else if (x().reply) {<div class="card"><p class="w6">The hospital replied</p><p>{{ x().reply }}</p></div>}
  @if (open()) {<div class="card stack"><sc-pick label="Your answer" [(value)]="mode" [options]="[['approve', 'Approve'], ['ask', 'Ask a question'], ['reject', 'Refuse']]" />
    @if (mode() === 'approve') {<sc-field label="Approved amount" prefix="₹" keys="decimal" [(value)]="amount" />@if (paise() < asked()) {<sc-field label="Why is it lower?" [(value)]="text" [max]="300" hint="The hospital and the family see this" />}}
    @else {<sc-field [label]="mode() === 'ask' ? 'Your question' : 'Reason'" [many]="true" [(value)]="text" [max]="300" [hint]="mode() === 'reject' ? 'The family sees this. Write it in plain words' : undefined" />}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    @if (mode() === 'approve') {<button sc [full]="true" [off]="!(paise() > 0) || (paise() < asked() && !text().trim())" [busy]="do.busy()" (click)="approve()">Approve {{ paise() > 0 ? rupees(paise()) : '' }}</button>}
    @else if (mode() === 'ask') {<button sc [full]="true" [off]="!text().trim()" [busy]="do.busy()" (click)="ok(do.run('insurer.ask', { id: x().id, text: text() }, 'Question sent'))">Send question</button>}
    @else {<sc-sure kind="danger" [full]="true" label="Refuse this claim" sure="Press again to refuse" [off]="!text().trim()" [busy]="do.busy()" (done)="ok(do.run('insurer.reject', { id: x().id, reason: text() }, 'Refused. The family is told'))" />}</div>}
  @if (x().stage === 'final_ok') {<button sc [full]="true" icon="wallet" (click)="app.go('payouts')">Go to Payments</button>}</div>
  <div class="stack loose"><sc-section heading="Papers">@for (k of papers(); track k.kind) {<div class="row between"><p class="w5">{{ k.name }}</p>@if (k.id; as id) {<button sc="quiet" [attr.aria-label]="'View ' + k.name" (click)="show(id)">View</button>} @else {<sc-tag>Not added</sc-tag>}</div>}</sc-section>
    <sc-section heading="The bill"><div class="list">@for (l of x().lines; track l.id) {<div class="row top between"><p class="grow">{{ l.category === 'room' ? roomName[l.label] + ', ' + plural(l.qty, 'day') : l.label + (l.qty > 1 ? ' × ' + l.qty : '') }}</p><p class="num">{{ rupees(l.amount) }}</p></div>}</div></sc-section>
    <sc-section heading="History"><sc-claim-log [log]="x().log" /></sc-section></div></div></sc-page>
  @if (view(); as v) {<sc-sheet heading="Document" (closed)="view.set(null)"><img [src]="v" alt="Paper sent by the hospital" /></sc-sheet>}`, styles: `img { width: 100%; max-height: 60vh; object-fit: contain; }` })
export class CompanyClaim extends View {
  readonly x = input.required<Item>(); readonly company = input.required<string>(); protected readonly do = doer(); protected readonly says = SAYS; protected readonly plural = plural;
  protected readonly mode = signal<'approve' | 'ask' | 'reject'>('approve'); protected readonly text = signal(''); protected readonly view = signal<string | null>(null);
  protected readonly open = computed(() => group(this.x()) === 'you'); protected readonly asked = computed(() => (this.x().final_asked ?? this.x().asked) as number);
  protected readonly amount = linkedSignal<string, string>({ source: computed(() => this.x().id + this.x().stage + this.asked()), computation: () => untracked(() => String(this.asked() / 100)) });
  protected readonly paise = computed(() => toPaise(this.amount()));
  protected readonly papers = computed(() => [...new Set<string>(this.x().wanted)].map(kind => ({ kind, name: PAPER[kind], id: this.x().docs.find((d: any) => d.kind === kind)?.id as string | undefined })));
  protected async ok(p: Promise<unknown>) { if (await p) { this.text.set(''); this.mode.set('approve'); } }
  protected approve() { const note = this.paise() < this.asked() ? this.text() : undefined; return this.ok(this.do.run('insurer.approve', { id: this.x().id, amount: this.paise(), ...(note ? { note } : {}) }, 'Approved. The hospital and the family see it now')); }
  protected show(id: string) { this.app.call('insurer.paper', { claimId: this.x().id, id }).then(d => this.view.set(`data:${d.mime};base64,${d.data}`), e => this.do.error.set(e.message)); }
}

/** What the hospital has sent, the one closest to its time limit on top. */
@Component({ selector: 'sc-company', imports: [UI, CompanyClaim, OnlySample, RouterLink], template: `@if (got.data(); as d) {@if (chosen(); as x) {<sc-company-claim [x]="x" [company]="d.company" />} @else {<sc-page heading="Claims" [sub]="d.company + ', sample'"><sc-only-sample [company]="d.company" />
    <div class="stats"><sc-stat [lit]="true" label="For you to answer" icon="shield" [value]="count('you')" /><sc-stat label="Late" icon="clock" [value]="late()" [note]="late() ? 'Past the time limit' : 'All in time'" [tone]="late() ? 'bad' : 'good'" /><sc-stat label="To pay" icon="wallet" [value]="short(toPay())" /></div>
    @if (d.claims.length > 6) {<sc-search [(value)]="q" label="Find a claim" hint="Name or policy number" />}
    <div class="cols">@for (g of groups(); track g.key) {<sc-section [heading]="g.name + ', ' + g.list.length">@for (x of g.list; track x.id) {<a class="card" [routerLink]="['/company', x.id]"><span class="stack tight"><span class="row between"><span class="w6 grow">{{ x.patient.name }}</span>@if (x.clock_at && !x.query) {<sc-wait [from]="x.clock_at" [limit]="x.clock_min" />}</span><span class="small muted">{{ x.reason }}</span><span class="row between wrap"><sc-tag [tone]="x.stage === 'rejected' ? 'bad' : g.key === 'done' ? 'good' : 'plain'">{{ x.query ? 'Question sent' : x.short ? 'Paid less' : says[x.stage] }}</sc-tag><span class="w6 num">{{ rupees(x.final_ok ?? x.final_asked ?? x.pre_ok ?? x.asked) }}</span></span></span></a>} @empty {<p class="muted">Nothing here</p>}</sc-section>}</div></sc-page>}} @else {<sc-page heading="Claims"><sc-loading [error]="got.error()" /></sc-page>}`,
  styles: `.cols { display: grid; gap: 24px; } @media (min-width: 900px) { .cols { grid-template-columns: repeat(3, 1fr); align-items: start; } }` })
export class Company extends View {
  readonly id = input<string>(); protected readonly got = load('insurer.claims'); protected readonly q = signal(''); protected readonly says = SAYS; protected readonly short = short;
  protected readonly chosen = computed(() => this.got.data()?.claims.find(x => x.id === this.id()));
  protected readonly groups = computed(() => ([['you', 'For you to answer'], ['hospital', 'With the hospital'], ['done', 'Finished']] as const).map(([key, name]) => ({ key, name, list: (this.got.data()?.claims ?? []).filter(x => group(x) === key && matches(this.q(), x.patient.name, x.policyNo)).sort((a, b) => (a.clock_at ?? 9e15) - (b.clock_at ?? 9e15)) })));
  protected count(key: string) { return this.groups().find(g => g.key === key)!.list.length; }
  protected readonly late = computed(() => this.groups()[0].list.filter(x => x.clock_at && this.since(x.clock_at) > x.clock_min).length);
  protected readonly toPay = computed(() => (this.got.data()?.claims ?? []).filter(x => x.stage === 'final_ok').reduce((n: number, x) => n + x.final_ok, 0));
}

/** Approved claims, paid one by one or together with one reference. */
@Component({ selector: 'sc-payouts', imports: [UI, OnlySample], template: `@if (got.data(); as d) {<sc-page heading="Payments" [deep]="true" [big]="rupees(total())" [sub]="plural(due().length, 'approved claim') + ' to pay to ' + d.hospital"><sc-only-sample [company]="d.company" />
    @if (due().length) {<sc-section heading="To pay"><div class="list">@for (x of due(); track x.id) {<div class="stack tight"><div class="row between"><div class="grow"><p class="w6">{{ x.patient.name }}</p><p class="small muted">{{ x.reason }}. Policy {{ x.policyNo }}</p>@if (x.reminded) {<sc-tag tone="warn" icon="clock">The hospital sent a reminder</sc-tag>}</div><p class="w6 num">{{ rupees(x.final_ok) }}</p></div><div class="row tight wrap"><button sc="quiet" [attr.aria-label]="(off().includes(x.id) ? 'Pay with the others: ' : 'Leave out: ') + x.patient.name" (click)="flip(x.id)">{{ off().includes(x.id) ? 'Left out. Add again' : 'Leave out' }}</button><button sc="quiet" [attr.aria-label]="'Pay less: ' + x.patient.name" (click)="start(x)">Pay less</button></div></div>}</div></sc-section>
      <div class="panel stack mid"><sc-pick label="Tax taken at source (TDS)" [(value)]="tds" [options]="rates" /><div class="row between"><p class="muted">Reaches the hospital</p><p class="title w6 num">{{ rupees(after(total())) }}</p></div>@if (do.error() && !less()) {<sc-notice>{{ do.error() }}</sc-notice>}
        <sc-sure [full]="true" [label]="'Pay ' + plural(chosen().length, 'claim') + (chosen().length > 1 ? ' together' : '')" [sure]="'Yes, pay ' + rupees(after(total()))" [off]="!chosen().length" [busy]="do.busy()" (done)="pay()" /><p class="small muted">One reference for the whole payment. The hospital’s claims are marked as paid by themselves.</p></div>}
    @else {<sc-empty icon="wallet">Nothing to pay. Approved claims appear here</sc-empty>}
    @if (missing().length) {<sc-section heading="Paid less than approved"><div class="list">@for (x of missing(); track x.id) {<div class="row between wrap"><div class="grow"><p class="w6">{{ x.patient.name }}</p><p class="small muted">{{ x.paid?.note }}</p></div><button sc="line" [busy]="do.busy()" [attr.aria-label]="'Pay the rest: ' + x.patient.name" (click)="do.run('insurer.rest', { id: x.id }, 'Paid. The claim is complete')">Pay the rest, {{ rupees(x.short) }}</button></div>}</div></sc-section>}
    @if (paid().length) {<sc-section heading="Paid in the last 30 days"><div class="list">@for (x of paid(); track x.id) {<div class="row between"><div class="grow"><p class="w5">{{ x.patient.name }}</p><p class="small muted">{{ dayTime(x.paid.at) }}. {{ x.paid.note }}</p></div><p class="num">{{ rupees(x.paid.amount ?? x.final_ok) }}</p></div>}</div></sc-section>}</sc-page>} @else {<sc-page heading="Payments"><sc-loading [error]="got.error()" /></sc-page>}
  @if (less(); as x) {<sc-sheet [heading]="'Pay less, ' + x.patient.name" (closed)="less.set(null)"><p class="muted">Approved: {{ rupees(x.final_ok) }}. The hospital sees what is missing and why.</p><sc-field label="Amount you allow" prefix="₹" keys="decimal" [(value)]="amount" /><sc-field label="Why is it lower?" [(value)]="why" [max]="300" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!(paise() > 0 && paise() < x.final_ok) || !why().trim()" [busy]="do.busy()" (click)="payLess(x)">Pay {{ paise() > 0 ? rupees(after(paise())) : '' }}</button></sc-sheet>}` })
export class Payouts extends View {
  protected readonly got = load('insurer.claims'); protected readonly do = doer(); protected readonly plural = plural; protected readonly rates = TDS;
  protected readonly off = signal<string[]>([]); protected readonly tds = signal('10'); protected readonly less = signal<Item | null>(null); protected readonly amount = signal(''); protected readonly why = signal('');
  private readonly all = computed(() => this.got.data()?.claims ?? []);
  protected readonly due = computed(() => this.all().filter(x => x.stage === 'final_ok')); protected readonly missing = computed(() => this.all().filter(x => x.short)); protected readonly paid = computed(() => this.all().filter(x => x.stage === 'settled' && x.paid && !x.short).sort((a, b) => b.paid.at - a.paid.at));
  protected readonly chosen = computed(() => this.due().filter(x => !this.off().includes(x.id))); protected readonly total = computed(() => this.chosen().reduce((n: number, x) => n + x.final_ok, 0)); protected readonly paise = computed(() => toPaise(this.amount()));
  protected after(p: number) { return p - Math.round(p * Number(this.tds()) / 10000) * 100; }
  protected flip(id: string) { this.off.update(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id]); }
  protected start(x: Item) { this.amount.set(''); this.why.set(''); this.do.error.set(null); this.less.set(x); }
  protected pay() { return this.do.run('insurer.pay', { ids: this.chosen().map(x => x.id), tds: Number(this.tds()) }, 'Paid. The hospital’s claims are marked by themselves'); }
  protected async payLess(x: Item) { if (await this.do.run('insurer.pay', { ids: [x.id], tds: Number(this.tds()), less: { amount: this.paise(), note: this.why() } }, 'Paid. The hospital sees what is missing')) this.less.set(null); }
}
