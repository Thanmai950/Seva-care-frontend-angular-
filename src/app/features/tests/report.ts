import { Component, computed, input, output, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { EnterValues, ScanForm, type ScanReport } from './forms';
import { Pictures } from './pictures';
import { Values } from './values';

@Component({ selector: 'sc-report-print', imports: [UI], template: `@if (got.data(); as p) {<sc-printer [heading]="p.title" [html]="p.html" />} @else {<sc-loading [error]="got.error()" />}` })
class PrintReport { readonly id = input.required<string>(); protected readonly got = load('report.page', () => ({ id: this.id() })); }

/** One report, the same page for the patient, the family and the staff. Doctors also find their buttons here. */
@Component({ selector: 'sc-report', imports: [UI, EnterValues, Pictures, PrintReport, ScanForm, Values], host: { class: 'stack loose', '[class.desk]': 'got.data()?.canSign && got.data()?.kind === "scan"' }, template: `@if (got.data(); as r) {
  @if (job() === 'print') {<sc-report-print [id]="r.id" /><button sc="quiet" icon="back" (click)="job.set(null)">Back to the report</button>}
  @else if (job() === 'correct' && r.kind === 'lab') {<sc-enter-values [id]="r.id" [correct]="true" (done)="job.set(null)" />}
  @else if (job() === 'correct') {<sc-scan-report label="Send the corrected report" [ask]="true" [from]="r" [busy]="do.busy()" [error]="do.error()" (send)="correct($event)" />}
  @else {
  <div class="stack mid"><div class="row wrap tight">@if (r.urgent) {<sc-tag tone="bad" icon="alert">{{ t('urgent') }}</sc-tag>}@if (r.critical) {<sc-tag tone="bad" icon="alert">{{ staff() ? 'Dangerous' : t(r.kind === 'scan' ? 'scanTag' : 'outsideTag') }}</sc-tag>} @else if (r.flagged) {<sc-tag tone="warn" icon="alert">{{ t(r.kind === 'scan' ? 'scanTag' : 'outsideTag') }}</sc-tag>} @else if (r.ready) {<sc-tag tone="good" icon="check">{{ t('s_ready') }}</sc-tag>}@if (!r.ready) {<sc-tag icon="clock">{{ r.status === 'check' ? t('s_check') : r.status === 'taken' ? t(r.kind === 'scan' ? 's_scan' : 's_sample') : t('s_ordered') }}</sc-tag>}</div>
    <p class="muted">{{ join(r.patient.name, age(r.patient.dob) != null && age(r.patient.dob) + ' years', r.patient.sex, r.patient.uhid) }}</p>@if (staff() && r.reason) {<p><span class="muted">Asked by {{ r.orderedBy?.name }}:</span> {{ r.reason }}</p>}
    @if (r.back) {<sc-notice tone="warn">Sent back: {{ r.back }}</sc-notice>}@if (r.at.corrected) {<sc-notice tone="warn">{{ t('corrected', { x: dayTime(r.at.corrected) }) }}@if (r.versions.at(-1); as v) {. {{ v.reason }}}</sc-notice>}
    @if (!staff() && r.critical) {<sc-notice>{{ t('dangerNote') }}</sc-notice>}</div>
  @if (r.plain) {<div class="pass stack tight"><p class="small w6">{{ t('whatItMeans') }}</p><p class="lead w5">{{ r.plain }}</p></div>}
  @if (r.kind === 'scan' && r.report?.conclusion) {<sc-section [heading]="t('conclusion')"><p class="lead w5 pre">{{ r.report!.conclusion }}</p></sc-section>}
  @if (r.pictures.length) {<sc-section class="pics" [heading]="t('pictures')"><sc-pictures [list]="r.pictures" [name]="r.name" /></sc-section>}
  @if (r.kind === 'scan' && r.report?.findings) {<sc-section [heading]="t('findings')"><p class="pre">{{ r.report!.findings }}</p></sc-section>}
  @if (staff() && r.report?.note) {<sc-notice tone="plain" icon="lab">From {{ r.enteredBy?.name }}: {{ r.report!.note }}</sc-notice>}
  @if (r.vals.length) {<div class="stack mid"><p class="w6">{{ out() ? t('someOutside', { x: out(), y: r.vals.length }) : t('allUsual') }}</p>@if (out() && !r.critical && !staff()) {<p class="muted">{{ t('outsideNote') }}</p>}@if (r.child) {<sc-notice tone="plain" icon="family">{{ t('adultRange') }}</sc-notice>}<sc-values [vals]="r.vals" /></div>}
  @else if (r.kind === 'lab' && r.result) {<p class="pre">{{ r.result }}</p>}
  @if (r.vals.length && r.report?.comment) {<p class="pre">{{ r.report!.comment }}</p>}
  @if (staff() && r.safety; as s) {<p class="small muted">Safety questions before the scan: {{ asked(s) }}</p>}

  @if (r.canSign) {<sc-section heading="Your signature">@if (job() === 'back') {<sc-field label="What has to be done again?" [(value)]="reason" /><div class="row wrap tight"><button sc="danger" [off]="!reason().trim()" [busy]="do.busy()" (click)="back()">Send back</button><button sc="quiet" (click)="job.set(null)">Do not send back</button></div>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}}
    @else if (r.kind === 'scan') {<sc-scan-report label="Sign the report" [from]="r" [busy]="do.busy()" [error]="do.error()" (send)="sign($event.report)" />}
    @else {<sc-field label="Comment (optional)" [many]="true" [(value)]="comment" /><sc-field label="What it means, in plain words (optional)" [many]="true" [(value)]="plain" hint="The patient reads this first" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="sign()">Sign the report</button>}
    @if (job() !== 'back') {<button sc="quiet" (click)="job.set('back')">Send back to {{ r.kind === 'scan' ? 'the scan room' : 'the lab' }}</button>}</sc-section>}
  @if (r.canSee) {<button sc="line" icon="check" class="full" [busy]="do.busy() === 'report.seen'" (click)="see()">I have read it</button>}@if (staff() && r.seenBy) {<p class="small good-text w5">Read by {{ r.seenBy.name }}, {{ dayTime(r.seenAt!) }}</p>}
  @if (r.versions.length) {<sc-section [heading]="t('before')">@for (v of r.versions; track v.changedAt) {<div class="panel stack tight"><p class="small muted">{{ dayTime(v.at) }}</p><p class="pre">{{ v.result }}</p></div>}</sc-section>}
  @if (r.ready && r.result) {<div class="row between wrap"><p class="small muted basis">{{ r.signedBy ? t('signedBy', { x: join(r.signedBy.name, r.signedBy.title) }) : t('notSigned') }}<br />{{ dayTime(r.at.done!) }}</p><div class="row wrap tight"><button sc="plain" icon="print" (click)="job.set('print')">{{ t('printReport') }}</button>@if (r.canCorrect) {<button sc="quiet" icon="edit" (click)="job.set('correct')">Correct it</button>}</div></div>}
  }} @else {<sc-loading [error]="got.error()" />}`,
  styles: `/* A radiologist writes beside the pictures. */ @media (min-width: 900px) { :host(.desk) { display: grid; grid-template-columns: 1.2fr 1fr; align-items: start; } :host(.desk) > * { grid-column: 2; } :host(.desk) > .pics { grid-column: 1; grid-row: 1 / span 12; } }` })
export class ReportView extends View {
  readonly id = input.required<string>(); readonly done = output<void>();
  protected readonly got = load('report.get', () => ({ id: this.id() })); protected readonly do = doer(); protected readonly job = signal<'print' | 'correct' | 'back' | null>(null); protected readonly comment = signal(''); protected readonly plain = signal(''); protected readonly reason = signal('');
  protected readonly staff = computed(() => this.app.hat()?.type === 'staff'); protected readonly out = computed(() => this.got.data()?.vals.filter(v => v.flag).length ?? 0);
  protected asked(s: any) { const a = Object.entries(s.answers ?? {}); return a.length ? a.map(([k, v]) => `${{ pregnant: 'pregnancy', form_f: 'pregnancy and Form F', contrast: 'dye', metal: 'metal in the body' }[k] ?? k}: ${v}`).join(', ') : 'none needed'; }
  protected async sign(scan?: ScanReport) { if (await this.do.run('report.sign', { id: this.id(), scan, comment: this.comment() || undefined, plain: this.plain() || undefined }, 'Signed. The doctor and the patient can see it')) this.done.emit(); }
  protected async back() { if (await this.do.run('report.back', { id: this.id(), reason: this.reason() }, 'Sent back')) this.done.emit(); }
  protected async see() { if (await this.do.run('report.seen', { id: this.id() }, 'Marked as read')) this.done.emit(); }
  protected async correct(x: { report: ScanReport; reason: string }) { if (await this.do.run('report.correct', { id: this.id(), reason: x.reason, scan: x.report }, 'Corrected. The doctor and the patient have been told')) this.job.set(null); }
}
@Component({ selector: 'sc-report-sheet', imports: [UI, ReportView], template: `<sc-sheet [heading]="name()" [wide]="true" (closed)="closed.emit()"><sc-report [id]="id()" (done)="closed.emit()" /></sc-sheet>` })
export class ReportSheet { readonly id = input.required<string>(); readonly name = input.required<string>(); readonly closed = output<void>(); }
