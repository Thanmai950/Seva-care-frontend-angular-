import { Component, computed, input, linkedSignal, signal, untracked } from '@angular/core';
import type { Row } from '@server/schema';
import { toPaise } from '../../core/format';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';
import { ClaimLog } from '../billing/claim-log';
import { PAPER_OPTIONS, paperList, Papers } from './papers';

/** What is still missing, one press to ask the family, and the details ready to paste into the insurer's own site. */
@Component({ selector: 'sc-claim-papers', imports: [UI, Papers], template: `<sc-section heading="Papers">
  @if (x().missing.length) {<sc-notice tone="warn">Still missing: {{ names(x().missing) }}</sc-notice>} @else {<sc-notice tone="good" icon="check">Every paper this insurer asks for is here</sc-notice>}
  @if (x().ask) {<p class="muted">Asked the family: {{ x().ask }}</p>}<sc-papers [patientId]="x().visit.patient.id" [kinds]="kinds()" />
  <div class="row tight wrap">@if (live()) {<button [sc]="x().missing.length && !x().ask ? 'main' : 'plain'" icon="family" (click)="start()">Ask the family</button>}<button sc="plain" icon="file" (click)="copy()">Copy details</button>@if (x().portal) {<a class="btn plain" [href]="x().portal" target="_blank" rel="noopener"><sc-icon name="globe" [size]="20" />Open insurer’s site</a>}</div>
  @if (x().insurerPhone) {<p class="muted">Insurer’s helpline: {{ x().insurerPhone }}</p>}</sc-section>
  @if (open()) {<sc-sheet heading="Ask the family" (closed)="open.set(false)"><p class="muted">They see this on their phone, with a button to add each paper.</p><sc-checks label="Papers" [options]="options" [(value)]="picked" /><sc-field label="Message (optional)" [many]="true" [(value)]="text" [max]="300" hint="Write it in plain words" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!picked().length && !text().trim()" [busy]="do.busy()" (click)="ask()">Send to the family</button></sc-sheet>}` })
export class ClaimPapers extends View {
  readonly x = input.required<Row>(); readonly hospital = input.required<string>(); protected readonly do = doer(); protected readonly open = signal(false); protected readonly picked = signal<string[]>([]); protected readonly text = signal(''); protected readonly options = PAPER_OPTIONS; protected readonly names = paperList;
  protected readonly live = computed(() => !['settled', 'rejected'].includes(this.x().stage));
  protected readonly kinds = computed(() => [...new Set<string>([...this.x().wanted, 'old_report', ...this.x().docs.map((d: Row) => d.kind)])]);
  protected start() { this.picked.set(this.x().missing); this.text.set(this.x().query ?? ''); this.do.error.set(null); this.open.set(true); }
  protected async ask() { if (await this.do.run('claim.ask', { id: this.x().id, text: this.text(), kinds: this.picked() as any }, 'Sent to the family')) this.open.set(false); }
  protected async copy() {
    const x = this.x(), p = x.visit.patient, bed = x.visit.bed;
    const lines = [`Hospital: ${this.hospital()}`, `Patient: ${p.name}`, `Hospital number: ${p.uhid}`, p.dob && `Date of birth: ${p.dob}`, p.sex && `Sex: ${p.sex}`, `Policy number: ${x.policyNo}`, x.tpa && `TPA: ${x.tpa}`, `Reason for admission: ${x.visit.reason}`, `Doctor: ${x.visit.doctor}`, bed && `Room: ${this.join(bed.ward, bed.number, bed.rate && this.rupees(bed.rate))}`, `Admitted on: ${x.visit.date}`, `Bill so far: ${this.rupees(x.total)}`, `Expected from policy: ${this.rupees(x.expected)}`];
    try { await navigator.clipboard.writeText(lines.filter(Boolean).join('\n')); this.app.say('Copied. Paste it into the insurer’s form'); } catch { this.app.say('Copying is blocked here'); }
  }
}

/** One claim: the next step on the left, its papers and history on the right. */
@Component({ selector: 'sc-claim', imports: [UI, ClaimLog, ClaimPapers], template: `<sc-page [heading]="x().visit.patient.name" kick="Claim" [sub]="x().insurer" [back]="true" (goBack)="app.go('claims')"><div class="columns even"><div class="stack loose">
  <div><p class="w6">{{ x().insurer }}{{ x().tpa ? ', through ' + x().tpa : '' }}</p><p class="muted">Policy {{ x().policyNo }}. Cover left {{ rupees(x().sumLeft) }}. {{ join(x().visit.reason, x().visit.bed?.number) }}</p>@if (x().clock_at) {<sc-wait [from]="x().clock_at" [limit]="x().clock_min" />}</div>
  <div class="row wrap wide"><div><p class="small muted">Bill so far</p><p class="title w6 num">{{ rupees(x().total) }}</p></div><div><p class="small muted">Policy should pay</p><p class="title w6 num">{{ rupees(x().expected) }}</p></div></div>
  @if (x().query) {<div class="card stack"><p class="w6">The insurer asks</p><p>{{ x().query }}</p><sc-field label="Reply" [many]="true" [(value)]="text" /><button sc [full]="true" [off]="!text().trim()" [busy]="do.busy()" (click)="ok(do.run('claim.reply', { id: x().id, text: text() }, 'Reply recorded'))">Mark as replied</button></div>}
  @if (send()) {<div class="card stack"><p class="w6">{{ send() === 1 ? 'Send first request' : 'Send final bill' }}</p><p class="muted">Send the papers on the insurer’s portal, then record it here. The {{ send() === 1 ? 'one' : 'three' }}-hour clock starts and the family sees it.</p><sc-field label="Amount asked for" prefix="₹" keys="decimal" [(value)]="amount" /><button sc [full]="true" [off]="!(paise() > 0)" [busy]="do.busy()" (click)="do.run('claim.send', { id: x().id, amount: paise() }, 'Clock started')">Sent to insurer</button></div>}
  @if (away() && !x().query) {<div class="card stack"><sc-pick label="What did the insurer say?" [(value)]="mode" [options]="[['approve', 'Approved'], ['query', 'Asked a question'], ['reject', 'Refused']]" />
    @if (mode() === 'approve') {<sc-field label="Approved amount" prefix="₹" keys="decimal" [(value)]="amount" [hint]="'Asked for ' + rupees(x().final_asked ?? x().asked)" />}
    <sc-field [label]="mode() === 'approve' ? 'Approval number' : mode() === 'query' ? 'Their question' : 'Reason given'" [(value)]="text" />
    <button [sc]="mode() === 'reject' ? 'danger' : 'main'" [full]="true" [off]="!text().trim() || (mode() === 'approve' && !(paise() > 0))" [busy]="do.busy()" (click)="answer()">{{ mode() === 'approve' ? 'Record approval' : mode() === 'query' ? 'Record question' : 'Record refusal' }}</button></div>}
  @if (x().stage === 'final_ok') {<div class="card stack"><sc-field label="Bank reference" [(value)]="text" /><button sc [full]="true" [off]="!text().trim()" [busy]="do.busy()" (click)="ok(do.run('claim.settle', { id: x().id, reference: text() }, 'Marked as settled'))">{{ rupees(x().final_ok) }} received from insurer</button></div>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}</div>
  <div class="stack loose"><sc-claim-papers [x]="x()" [hospital]="hospital()" /><sc-section heading="History"><sc-claim-log [log]="x().log" /></sc-section></div></div></sc-page>` })
export class Claim extends View {
  readonly claim = input.required<Row>(); readonly hospital = input.required<string>(); protected readonly x = this.claim; protected readonly do = doer();
  protected readonly text = signal(''); protected readonly mode = signal<'approve' | 'query' | 'reject'>('approve');
  /** 1 for the first request, 2 for the final bill, 0 when nothing is to be sent. */
  protected readonly send = computed(() => this.x().stage === 'to_send' ? 1 : this.x().stage === 'final_to_send' ? 2 : 0);
  protected readonly away = computed(() => ['pre_sent', 'final_sent'].includes(this.x().stage));
  /** Suggests an amount whenever the claim moves on. Typing over it is kept until then. */
  protected readonly amount = linkedSignal<string, string>({ source: computed(() => this.x().id + this.x().stage), computation: () => untracked(() => { const x = this.x(); return String((this.send() === 1 ? Math.max(x.expected, 50_000_00) : this.send() ? x.expected : x.final_asked ?? x.asked ?? 0) / 100); }) });
  protected readonly paise = computed(() => toPaise(this.amount()));
  protected async ok(p: Promise<unknown>) { if (await p) this.text.set(''); }
  protected answer() { const id = this.x().id, text = this.text(); return this.ok(this.mode() === 'approve' ? this.do.run('claim.approve', { id, amount: this.paise(), reference: text }, 'Approval recorded') : this.mode() === 'query' ? this.do.run('claim.query', { id, text }, 'Question recorded') : this.do.run('claim.reject', { id, reason: text }, 'Refusal recorded')); }
}
