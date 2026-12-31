import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { judge, rangeFor, rangeText, isCritical, type Flag, type Measure } from '@server/tests';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { shrink } from '../insurance/papers';
import { Pictures } from './pictures';

const FLAG: Record<Flag, string> = { '': 'Usual', L: 'Low', H: 'High', LL: 'Very low', HH: 'Very high', A: 'Not usual' };
const REFUSE = ['Not enough blood', 'Clotted', 'Wrong tube', 'No label', 'Too old'].map(x => [x, x] as [string, string]);
const words = (m: Measure): [string, string][] | null => !m.usual ? null : /^negative$/i.test(m.usual) ? (m.key.startsWith('u') ? ['Negative', 'Trace', '1+', '2+', '3+'] : ['Negative', 'Positive']).map(x => [x, x]) : /^not seen$/i.test(m.usual) ? [['Not seen', 'Not seen'], ['Seen', 'Seen']] : null;

/** The lab types what the machine shows. High and low are marked while typing; the server decides again when it is sent. */
@Component({ selector: 'sc-enter-values', imports: [UI], host: { class: 'stack' }, template: `@if (got.data(); as r) {
  <p class="muted">{{ join(r.patient.name, r.sampleNo, r.reason) }}</p>@if (r.back) {<sc-notice tone="warn">Sent back: {{ r.back }}</sc-notice>}
  @if (r.form.measures.length) {<div class="vals">@for (m of r.form.measures; track m.key) {@if (choices(m); as c) {<sc-pick [label]="m.name" [options]="c" [value]="value(m.key)" (valueChange)="put(m.key, $event)" />} @else {<div class="one" [class.out]="!!flag(m)"><sc-field [label]="m.name + (m.unit ? ', ' + m.unit : '')" [keys]="m.usual ? 'text' : 'decimal'" [value]="value(m.key)" (valueChange)="put(m.key, $event)" [hint]="usual(m)" />@if (flag(m); as f) {<sc-tag [tone]="f === 'LL' || f === 'HH' ? 'bad' : 'warn'" icon="alert">{{ words[f] }}</sc-tag>}</div>}}</div>
    @if (!r.form.confirmed) {<p class="small muted">These ranges are starting values for adults. The lab has not confirmed them yet: open Test ranges.</p>}}
  @else {<sc-field label="Result" [many]="true" [(value)]="text" hint="Numbers with units and the usual range" /><sc-toggle label="Outside the usual range" hint="Alerts the doctor right away" [(value)]="flagged" />}
  <sc-field label="Note for the doctor (optional)" [many]="true" [(value)]="comment" /><sc-field label="What it means, in plain words (optional)" [many]="true" [(value)]="plain" hint="The patient reads this first" />
  @if (correct()) {<sc-field label="Why is it corrected?" [(value)]="reason" hint="The patient and the doctor see this" />}
  @if (danger(); as d) {<sc-notice>Check again: {{ d.join(', ') }}. This is a dangerous value. The doctor is told at once when you send it</sc-notice>}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <button [sc]="danger() ? 'danger' : 'main'" [full]="true" [off]="!any() || (correct() && !reason().trim())" [busy]="do.busy()" (click)="send()">{{ danger() ? 'It is correct, send it now' : correct() ? 'Send the corrected report' : 'Send report' }}</button>} @else {<sc-loading [error]="got.error()" />}`,
  styles: `.vals { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); align-items: start; } .one { position: relative; } .one .tag { position: absolute; right: 10px; top: 39px; }` })
export class EnterValues extends View {
  readonly id = input.required<string>(); readonly correct = input(false); readonly done = output<void>();
  protected readonly got = load('report.get', () => ({ id: this.id() })); protected readonly do = doer(); protected readonly words = FLAG; protected readonly choices = words;
  private readonly values = signal<Record<string, string>>({}); protected readonly text = signal(''); protected readonly comment = signal(''); protected readonly plain = signal(''); protected readonly reason = signal(''); protected readonly flagged = signal(false); protected readonly danger = signal<string[] | null>(null);
  private filled = '';
  constructor() { super(); effect(() => { const r = this.got.data(); if (!r || this.filled === r.id) return; this.filled = r.id; untracked(() => { this.values.set(Object.fromEntries(r.vals.map(v => [v.key, v.value]))); this.comment.set(r.report?.comment ?? ''); this.plain.set(r.plain ?? ''); if (!r.vals.length) this.text.set(r.result ?? ''); }); }); }
  protected value(k: string) { return this.values()[k] ?? ''; }
  protected put(k: string, v: string) { this.danger.set(null); this.values.update(x => ({ ...x, [k]: v })); }
  private readonly sex = computed(() => this.got.data()?.patient.sex ?? null);
  protected usual(m: Measure) { const [low, high] = rangeFor(m, this.sex()), r = rangeText({ low, high, usual: m.usual }); return r ? 'Usual: ' + r : ' '; }
  protected flag(m: Measure): Flag { const v = this.value(m.key).trim(); return v ? judge(m, v, this.sex()).flag : ''; }
  protected readonly any = computed(() => this.text().trim() || Object.values(this.values()).some(v => v.trim()) || (this.correct() && this.comment().trim()));
  protected async send() {
    const values = Object.entries(this.values()).filter(([, v]) => v.trim()).map(([key, value]) => ({ key, value })), note = { comment: this.comment() || undefined, plain: this.plain() || undefined };
    if (this.correct()) {
      const bad = this.got.data()!.form.measures.filter(m => this.value(m.key).trim()).map(m => judge(m, this.value(m.key), this.sex())).filter(isCritical);
      if (bad.length && !this.danger()) return void this.danger.set(bad.map(v => `${v.name} ${v.value} ${v.unit}`));
      if (await this.do.run('report.correct', { id: this.id(), reason: this.reason(), ...(values.length ? { values } : {}), ...note, ...(values.length ? {} : { comment: this.comment() || this.text() }) }, 'Corrected. The doctor and the patient have been told')) this.done.emit();
      return;
    }
    const r = await this.do.run('test.enter', { id: this.id(), values, ...note, ...(values.length ? {} : { text: this.text(), flagged: this.flagged() }), sure: !!this.danger() });
    if (!r) return;
    if (r.danger) return void this.danger.set(r.danger);
    this.app.say(r.status === 'check' ? 'Sent to the doctor who signs' : 'Sent to the doctor and the patient'); this.done.emit();
  }
}

/** The sample cannot be used. The ward is asked for a new one, and the patient knows why. */
@Component({ selector: 'sc-refuse', imports: [UI], host: { class: 'stack' }, template: `<sc-pick label="What is wrong with it?" [(value)]="why" [options]="list" /><sc-field label="Or write it" [(value)]="own" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc="danger" [full]="true" [off]="!reason()" [busy]="do.busy()" (click)="send()">Ask for a new sample</button>` })
export class Refuse extends View {
  readonly id = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly list = REFUSE; protected readonly why = signal<string | null>(null); protected readonly own = signal(''); protected readonly reason = computed(() => this.own().trim() || this.why());
  protected async send() { if (await this.do.run('test.reject', { id: this.id(), reason: this.reason()! }, 'A new sample has been asked for')) this.done.emit(); }
}

/** When and where, so the patient can wait in bed or at home and not in a corridor. */
@Component({ selector: 'sc-plan-scan', imports: [UI], host: { class: 'stack' }, template: `<div class="row top wrap"><sc-date class="basis" label="Day" [(value)]="day" [min]="today()" /><sc-date class="basis" label="Time" kind="time" [(value)]="time" /></div><sc-field label="Room" [(value)]="place" />@if (order().bed) {<sc-toggle label="Bring the patient" [hint]="'Ward support brings them from ' + order().bed.number + ' in time'" [(value)]="bring" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!place().trim() || !day() || !time()" [busy]="do.busy()" (click)="send()">Save the time</button>` })
export class PlanScan extends View {
  readonly order = input.required<Row>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly day = signal(''); protected readonly time = signal(''); protected readonly place = signal(''); protected readonly bring = signal(true);
  constructor() { super(); effect(() => { const o = this.order(), at = new Date((o.plan_at ?? Math.ceil((Date.now() + 30 * 60_000) / 900_000) * 900_000) + 19_800_000).toISOString(); untracked(() => { if (this.day()) return; this.day.set(at.slice(0, 10)); this.time.set(at.slice(11, 16)); this.place.set(o.plan_place ?? ({ usg: 'Ultrasound room', ct: 'CT room', mri: 'MRI room', ecg: 'ECG room' } as Row)[o.form.machine] ?? 'X-ray room'); }); }); }
  protected async send() { if (await this.do.run('scan.plan', { id: this.order().id, at: Date.parse(`${this.day()}T${this.time()}:00+05:30`), place: this.place(), bring: !!this.order().bed && this.bring() }, 'Saved. The patient can see it')) this.done.emit(); }
}

/** Questions that must be answered at the machine, before anything starts. */
@Component({ selector: 'sc-safety', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">Ask {{ order().patient.name }}, {{ join(order().years != null && order().years + ' years', order().patient.uhid) }}. Check the name and the number on the wristband or the card.</p>@if (order().patient.allergies?.length) {<sc-notice>Allergic to {{ order().patient.allergies.join(', ') }}</sc-notice>}
  @for (q of order().questions; track q.key) {<div class="panel stack mid"><sc-pick [label]="q.text" [options]="yesNo" [value]="answers()[q.key]" (valueChange)="put(q.key, $event)" />@if (answers()[q.key] === 'yes') {<sc-toggle [label]="q.then" [value]="agreed().includes(q.key)" (valueChange)="agree(q.key, $event)" />}</div>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!ready()" [busy]="do.busy()" (click)="send()">Start</button>` })
export class Safety extends View {
  readonly order = input.required<Row>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly yesNo: [string, string][] = [['no', 'No'], ['yes', 'Yes']]; protected readonly answers = signal<Record<string, 'no' | 'yes'>>({}); protected readonly agreed = signal<string[]>([]);
  protected put(k: string, v: any) { this.answers.update(a => ({ ...a, [k]: v })); } protected agree(k: string, on: boolean) { this.agreed.update(a => on ? [...a, k] : a.filter(x => x !== k)); }
  protected readonly ready = computed(() => this.order().questions.every((q: Row) => this.answers()[q.key] === 'no' || (this.answers()[q.key] === 'yes' && this.agreed().includes(q.key))));
  protected async send() { if (await this.do.run('scan.start', { id: this.order().id, answers: this.answers(), agreed: this.agreed() }, 'Started')) this.done.emit(); }
}

export interface ScanReport { findings: string; conclusion: string; plain?: string; flagged: boolean; critical?: boolean }
/** What a scan shows, in the words of the doctor and in the words of the patient. */
@Component({ selector: 'sc-scan-report', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="What the scan shows" [many]="true" [(value)]="findings" /><sc-field label="Conclusion" [many]="true" [(value)]="conclusion" hint="The doctor reads this first" /><sc-field label="What it means, in plain words (optional)" [many]="true" [(value)]="plain" hint="The patient reads this first" />
  <sc-toggle label="Not normal" hint="The doctor is told" [(value)]="flagged" /><sc-toggle label="Dangerous, needs action now" hint="The doctor is told at once" [(value)]="critical" />@if (ask()) {<sc-field label="Why is it corrected?" [(value)]="reason" hint="The patient and the doctor see this" />}
  @if (error()) {<sc-notice>{{ error() }}</sc-notice>}<button sc [full]="true" [off]="!findings().trim() || !conclusion().trim() || (ask() && !reason().trim())" [busy]="busy()" (click)="send.emit({ report: { findings: findings(), conclusion: conclusion(), plain: plain() || undefined, flagged: flagged() || critical(), critical: critical() }, reason: reason() })">{{ label() }}</button>` })
export class ScanForm {
  readonly label = input.required<string>(); readonly ask = input(false); readonly busy = input<unknown>(false); readonly error = input<string | null>(null); readonly from = input<{ report: Row | null; plain: string | null; flagged: boolean; critical: boolean } | null>(null); readonly send = output<{ report: ScanReport; reason: string }>();
  protected readonly findings = signal(''); protected readonly conclusion = signal(''); protected readonly plain = signal(''); protected readonly flagged = signal(false); protected readonly critical = signal(false); protected readonly reason = signal('');
  private filled = false;
  constructor() { effect(() => { const f = this.from(); if (!f || this.filled) return; this.filled = true; untracked(() => { this.findings.set(f.report?.findings ?? ''); this.conclusion.set(f.report?.conclusion ?? ''); this.plain.set(f.plain ?? ''); this.flagged.set(f.flagged); this.critical.set(f.critical); }); }); }
}

/** After the scan: add the pictures and send them on. */
@Component({ selector: 'sc-scan-work', imports: [UI, Pictures, ScanForm], host: { class: 'stack' }, template: `@if (got.data(); as r) {<p class="muted">{{ join(r.patient.name, r.patient.uhid, r.reason) }}</p>@if (r.back) {<sc-notice tone="warn">Sent back: {{ r.back }}</sc-notice>}
  <sc-field label="Name for the next picture (optional)" [(value)]="note" hint="For example: front view, side view" [max]="80" />
  <div class="row wrap tight"><button sc="plain" icon="camera" [busy]="adding()" (click)="pick.click()">Add pictures</button><input #pick type="file" accept="image/*" multiple hidden aria-label="Pictures of the scan" (change)="add(pick)" /><span class="small muted">{{ r.pictures.length }} of 12. JPG, PNG or WebP</span></div>
  @if (r.pictures.length) {<sc-pictures [list]="r.pictures" [name]="r.name" [edit]="true" (remove)="do.run('picture.remove', { id: $event }, 'Removed')" />}
  @if (checked()) {<sc-field label="Note for the radiologist (optional)" [many]="true" [(value)]="say" /><sc-toggle label="Looks dangerous" hint="The doctor is told at once, before the report is written" [(value)]="critical" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!r.pictures.length" [busy]="do.busy() === 'scan.send'" (click)="send()">Send to radiologist</button>}
  @else {<sc-scan-report label="Send report" [busy]="do.busy() === 'scan.send'" [error]="do.error()" (send)="send($event.report)" />}} @else {<sc-loading [error]="got.error()" />}` })
export class ScanWork extends View {
  readonly id = input.required<string>(); readonly checked = input.required<boolean>(); readonly done = output<void>(); protected readonly got = load('report.get', () => ({ id: this.id() })); protected readonly do = doer(); protected readonly note = signal(''); protected readonly say = signal(''); protected readonly critical = signal(false); protected readonly adding = signal(false);
  protected async add(box: HTMLInputElement) {
    const files = [...box.files ?? []]; box.value = ''; this.adding.set(true);
    for (const f of files) {
      const small = await shrink(f, 2400, 0.86).catch(() => null);
      if (!small) { this.do.error.set(`${f.name} could not be read as a picture. Choose a JPG, PNG or WebP`); break; }
      if (!await this.do.run('picture.add', { orderId: this.id(), ...small, note: this.note() || undefined }, 'Picture added')) break;
    }
    this.note.set(''); this.adding.set(false);
  }
  protected async send(report?: ScanReport) { if (await this.do.run('scan.send', { id: this.id(), note: this.say() || undefined, critical: this.critical(), report }, report ? 'Sent to the doctor and the patient' : 'Sent to the radiologist')) this.done.emit(); }
}
