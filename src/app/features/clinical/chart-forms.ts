import { Component, computed, Directive, input, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

/** What every form in the chart has: the visit it is for, and a way to say it is finished. */
@Directive()
abstract class VisitForm extends View { readonly visitId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); }
const num = (x: string) => (x.trim() === '' ? undefined : Number(x));
export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(g => [g, g] as [string, string]);

@Component({ selector: 'sc-readings', imports: [UI], host: { class: 'stack' }, template: `<div class="grid" style="--min: 150px"><sc-field label="BP, upper" keys="decimal" [(value)]="sys" /><sc-field label="BP, lower" keys="decimal" [(value)]="dia" /><sc-field label="Pulse per minute" keys="decimal" [(value)]="pulse" /><sc-field label="Oxygen %" keys="decimal" [(value)]="spo2" /><sc-field label="Temperature °C" keys="decimal" [(value)]="temp" /><sc-field label="Pain, 0 to 10" keys="decimal" [(value)]="pain" /></div>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Save readings</button>` })
export class Readings extends VisitForm {
  protected readonly sys = signal(''); protected readonly dia = signal(''); protected readonly pulse = signal(''); protected readonly spo2 = signal(''); protected readonly temp = signal(''); protected readonly pain = signal('');
  protected async save() {
    const r: any = await this.do.run('vitals.add', { visitId: this.visitId(), sys: num(this.sys()), dia: num(this.dia()), pulse: num(this.pulse()), spo2: num(this.spo2()), temp: num(this.temp()), pain: num(this.pain()) });
    if (!r) return;
    this.app.say(r.queued ? 'Saved on this device. The doctor is not alerted yet, so call them if something is wrong' : r.alarm ? 'Saved. The doctor has been alerted' : 'Readings saved'); this.done.emit();
  }
}

@Component({ selector: 'sc-note-form', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="Note" [many]="true" [(value)]="text" [max]="2000" /><sc-toggle label="Show to the family" hint="Write it in plain words. They will see it on their home screen" [(value)]="shared" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!text().trim()" [busy]="do.busy()" (click)="save()">{{ shared() ? 'Save and share' : 'Save for staff' }}</button>` })
export class NoteForm extends VisitForm { protected readonly text = signal(''); protected readonly shared = signal(false); protected async save() { if (await this.do.run('note.add', { visitId: this.visitId(), text: this.text(), shared: this.shared() }, 'Note saved')) this.done.emit(); } }

const PREP: Record<string, string> = { fasting: 'Nothing to eat for 8 to 12 hours before', full_bladder: 'A full bladder is needed', no_metal: 'Jewellery and metal come off before' };
/** Finds a medicine or a test, then asks only for what that kind needs. An allergy stops the order until the doctor decides. */
@Component({ selector: 'sc-order-form', imports: [UI], host: { class: 'stack' }, template: `@if (!got.data()) {<sc-loading [error]="got.error()" />} @else if (item(); as i) {
  <div class="row between"><p class="lead w6">{{ i.label }}</p><button sc="quiet" (click)="item.set(null); allergy.set(null)">Change</button></div>
  @if (kind() === 'medicine') {<sc-checks label="When" [options]="times" [(value)]="when" /><div class="row top"><sc-field class="short" label="Units each time" keys="decimal" [(value)]="dose" /><sc-field class="short" label="Days" keys="numeric" [(value)]="days" [max]="3" /></div><sc-pick label="Food" [(value)]="food" [options]="[['before', 'Before'], ['after', 'After'], ['any', 'Any time']]" />}
  @if (kind() === 'test') {@if (prep[i['prep']]; as p) {<sc-notice tone="plain" icon="clock">{{ p }}. The patient sees this on the phone</sc-notice>}<sc-field label="What are you looking for? (optional)" [(value)]="why" [max]="200" hint="The lab and the radiologist read this" /><sc-toggle label="Urgent" hint="Goes to the top of their list" [(value)]="urgent" />}
  @if (allergy(); as a) {<sc-notice>This patient is allergic to {{ a.join(', ') }}. Choose another medicine, or write why it is still needed</sc-notice><sc-field label="Reason to go ahead" [(value)]="reason" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <button [sc]="allergy() ? 'danger' : 'main'" [full]="true" [off]="(kind() === 'medicine' && !when().length) || (allergy() && reason().trim().length < 3)" [busy]="do.busy()" (click)="send(i)">{{ allergy() ? 'Order despite allergy' : 'Place order' }}</button>
  } @else {<sc-search [(value)]="q" /><div class="list">@for (x of list(); track x.id) {<button type="button" (click)="item.set(x)"><span class="w5 grow">{{ x.label }}</span>@if (kind() === 'medicine' && app.has('pharmacy')) {<span class="small num" [class.bad-text]="!x.stock" [class.muted]="x.stock">{{ x.stock ? x.stock + ' in stock' : 'Out of stock' }}</span>}</button>} @empty {<p class="muted">Nothing matches</p>}</div>}` })
export class OrderForm extends VisitForm {
  readonly kind = input.required<'medicine' | 'test'>(); protected readonly urgent = signal(false); protected readonly why = signal(''); protected readonly prep = PREP; protected readonly got = load('catalog'); protected readonly q = signal(''); protected readonly item = signal<Row | null>(null); protected readonly times = [['08:00', 'Morning'], ['14:00', 'Afternoon'], ['20:00', 'Night'], ['22:00', 'Bedtime']] as [string, string][];
  protected readonly when = signal(['08:00', '20:00']); protected readonly days = signal('5'); protected readonly dose = signal('1'); protected readonly food = signal<'before' | 'after' | 'any'>('after'); protected readonly allergy = signal<string[] | null>(null); protected readonly reason = signal('');
  protected readonly list = computed(() => (this.got.data() ?? []).filter(x => (this.kind() === 'medicine' ? x.category === 'medicine' : ['lab', 'scan'].includes(x.category)) && x.label.toLowerCase().includes(this.q().toLowerCase())) as Row[]);
  protected async send(i: Row) {
    const r = await this.do.run('order.add', { visitId: this.visitId(), code: i.id, ...(this.kind() === 'test' ? { urgent: this.urgent(), reason: this.why().trim() || undefined } : {}), ...(this.kind() === 'medicine' ? { times: [...this.when()].sort(), days: Number(this.days()), dose: this.dose(), food: this.food() } : {}), ...(this.allergy() ? { allergyReason: this.reason() } : {}) });
    if (!r) return;
    if ('allergy' in r && r.allergy) this.allergy.set(r.allergy as string[]); else this.done.emit();
  }
}

@Component({ selector: 'sc-fit', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">This starts the way home: the nurse and the pharmacy begin together, then billing, then the insurer. Tests that have not started are cancelled.</p><sc-field label="What was found (optional)" [many]="true" [(value)]="diagnosis" /><sc-field label="Medicines at home (optional)" [many]="true" [(value)]="home" hint="One on each line, with how often and for how long" /><sc-field label="Advice for the family" [many]="true" [(value)]="advice" hint="In plain words: care at home, food, and when to come back" /><sc-date label="Next visit (optional)" [(value)]="next" [min]="today()" /><p class="small muted">This becomes the discharge summary the family can print.</p>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!advice().trim()" [busy]="do.busy()" (click)="save()">Start discharge</button>` })
export class FitToGo extends VisitForm {
  protected readonly diagnosis = signal(''); protected readonly home = signal(''); protected readonly advice = signal(''); protected readonly next = signal('');
  protected async save() { if (await this.do.run('visit.fit', { visitId: this.visitId(), advice: this.advice(), diagnosis: this.diagnosis(), home: this.home(), followUp: this.next() || null }, 'Discharge started')) this.done.emit(); }
}

@Component({ selector: 'sc-finish', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">All of this is optional. It is printed on the prescription, and the patient sees the advice on their phone.</p><sc-field label="What was found" [(value)]="diagnosis" /><sc-field label="Advice" [many]="true" [(value)]="advice" hint="In plain words" /><sc-date label="Next visit" [(value)]="next" [min]="today()" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Finish</button>` })
export class FinishVisit extends VisitForm {
  protected readonly diagnosis = signal(''); protected readonly advice = signal(''); protected readonly next = signal('');
  protected async save() { if (await this.do.run('opd.finish', { visitId: this.visitId(), advice: this.advice(), diagnosis: this.diagnosis(), followUp: this.next() || null }, 'Visit finished')) this.done.emit(); }
}

/** Corrects what the whole hospital relies on, so it says out loud what a change will switch off. */
@Component({ selector: 'sc-correct', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="Allergies" [(value)]="text" hint="Separate with commas. Use the medicine’s own name, for example penicillin" />@if (gone().length) {<sc-notice tone="warn">This removes {{ gone().join(', ') }}. Doctors will no longer be warned about it</sc-notice>}
  @if (doc()) {<sc-pick label="Blood group" [(value)]="group" [options]="groups" />@if (blood() && group() !== blood()) {<sc-notice tone="warn">Change the blood group only after a second test agrees</sc-notice>}}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Save</button>` })
export class Correct extends VisitForm implements OnInit {
  readonly allergies = input.required<string[]>(); readonly blood = input<string | null>(null); protected readonly text = signal(''); protected readonly group = signal<any>(null); protected readonly groups = BLOOD_GROUPS;
  protected readonly doc = computed(() => this.role() === 'doctor'); protected readonly list = computed(() => this.text().split(',').map(x => x.trim()).filter(Boolean)); protected readonly gone = computed(() => this.allergies().filter(a => !this.list().some(x => x.toLowerCase() === a.toLowerCase())));
  ngOnInit() { this.text.set(this.allergies().join(', ')); this.group.set(this.blood()); }
  protected async save() {
    const g = this.group();
    if (this.doc() && g && g !== this.blood() && !await this.do.run('blood.correct', { visitId: this.visitId(), group: g })) return;
    if (await this.do.run('allergies.set', { visitId: this.visitId(), allergies: this.list() }, 'Saved. Every doctor and nurse sees this')) this.done.emit();
  }
}

@Component({ selector: 'sc-leave', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">Ask the family for the 4-digit code on their phone. It appears only when every step is finished.</p><sc-field label="Gate code" keys="numeric" [(value)]="gate" [max]="4" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="gate().length !== 4" [busy]="do.busy()" (click)="save()">Confirm</button>` })
export class Leave extends VisitForm { protected readonly gate = signal(''); protected async save() { if (await this.do.run('visit.leave', { visitId: this.visitId(), gate: this.gate() }, 'Bed sent for cleaning')) this.done.emit(); } }
