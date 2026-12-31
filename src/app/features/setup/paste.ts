import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import { toPaise } from '../../core/format';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';

const KINDS: [string, string][] = [['doctor', 'Doctor visits'], ['nursing', 'Nursing'], ['procedure', 'Operations and procedures'], ['lab', 'Lab tests'], ['scan', 'Scans'], ['supplies', 'Supplies'], ['blood', 'Blood'], ['ambulance', 'Ambulance']];
/** Common names only. Every price is the hospital's own. */
const COMMON: Record<string, string> = {
  doctor: 'Doctor ward visit\nSpecialist ward visit\nEmergency doctor visit', nursing: 'Nursing care, one day\nIntensive care nursing, one day', procedure: 'Wound dressing\nStitches\nPlaster\nInjection\nIV drip\nNormal delivery\nCaesarean delivery\nAppendix surgery\nHernia surgery\nCataract surgery\nOperation theatre, one hour',
  lab: 'Complete blood count\nBlood sugar, fasting\nBlood sugar, after food\nHbA1c\nLipid profile\nKidney function test\nLiver function test\nThyroid profile\nUrine routine\nDengue test\nMalaria test\nBlood group', scan: 'Chest X-ray\nUltrasound, abdomen\nPregnancy scan\nECG\nEcho\nCT scan, head\nMRI, spine', blood: 'Cryoprecipitate, one bag\nGrouping and crossmatch', supplies: 'Gloves, masks and gowns\nToiletry kit\nAttender meal',
  ambulance: 'Oxygen on the way\nWaiting, one hour\nAttendant nurse, one trip', medicine: 'Paracetamol 650 mg\nAmoxicillin 500 mg\nAzithromycin 500 mg\nCetirizine 10 mg\nPantoprazole 40 mg\nOndansetron 4 mg\nIbuprofen 400 mg\nMetformin 500 mg\nAmlodipine 5 mg\nTelmisartan 40 mg\nAtorvastatin 10 mg\nORS sachet',
};
const PRICE = /^(.*?)\s*[\t,;]\s*₹?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/;
const rowsOf = (text: string) => text.split('\n').map(x => x.trim()).filter(Boolean);

/** Two columns from a spreadsheet, checked line by line before anything is saved. */
@Component({ selector: 'sc-paste-list', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">Copy two columns from your spreadsheet, the name and the price, and paste them here. Or type one on each line, with a comma before the price.</p>
  @if (!medicines()) {<sc-pick label="What are these?" [(value)]="kind" [options]="kinds" />}<sc-field label="Names and prices" [many]="true" [(value)]="text" [hint]="medicines() ? 'For example: Paracetamol 650 mg, 3. The price is for one tablet or unit' : 'For example: Complete blood count, 350'" />
  @if (!text().trim()) {<button sc="plain" (click)="text.set(common())">Start from common names</button>}<p role="status" [class]="bad() ? 'w5 warn-text' : 'w5 good-text'">@if (rows().length) {{{ good().length }} ready{{ bad() ? ', ' + bad() + ' still need a price and will be left out' : '' }}}</p>
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!good().length" [busy]="do.busy()" (click)="add()">{{ good().length ? 'Add ' + good().length : 'Add' }}</button>` })
export class PasteList extends View implements OnInit {
  readonly medicines = input(false); readonly done = output<void>(); protected readonly do = doer(); protected readonly kinds = KINDS; protected readonly kind = signal<any>('lab'); protected readonly text = signal('');
  ngOnInit() { if (this.medicines()) this.kind.set('medicine'); }
  protected readonly rows = computed(() => rowsOf(this.text())); protected readonly good = computed(() => this.rows().map(r => PRICE.exec(r)).filter(m => !!m?.[1].trim()).map(m => ({ label: m![1].trim(), price: toPaise(m![2]) }))); protected readonly bad = computed(() => this.rows().length - this.good().length);
  protected common() { return COMMON[this.kind()].split('\n').map(x => x + ', ').join('\n'); }
  protected async add() { if (await this.do.run('tariff.add', { items: this.good().map(x => ({ ...x, category: this.kind() })) })) this.done.emit(); }
}

const JOBS: [RegExp, string][] = [[/ambulance|driver/i, 'driver'], [/doctor|surgeon|physician|consultant/i, 'doctor'], [/nurse|sister/i, 'nurse'], [/recep|front/i, 'reception'], [/bill|cash|account/i, 'billing'], [/insur|tpa|claim/i, 'insurance'], [/pharm/i, 'pharmacy'], [/x-?ray|radiograph|scan|imaging/i, 'imaging'], [/lab/i, 'lab'], [/admin|manager/i, 'admin'], [/support|ward boy|housekeep|clean|attendant|security/i, 'support']];
@Component({ selector: 'sc-paste-staff', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">Paste four columns: name, mobile number, job and department. The department can be left out.</p><sc-field label="Staff list" [many]="true" [value]="text()" (valueChange)="text.set($event); skipped.set([])" hint="For example: Dr Anil Rao, 9800000001, Doctor, Surgery" />
  <p role="status" [class]="bad() ? 'w5 warn-text' : 'w5 good-text'">@if (rows().length) {{{ good().length }} ready{{ bad() ? ', ' + bad() + ' need a number or a job we know' : '' }}}</p>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (skipped().length) {<sc-notice tone="warn">Already on the staff, so not changed: {{ skipped().join(', ') }}</sc-notice>}
  <button sc [full]="true" [off]="!good().length" [busy]="do.busy()" (click)="add()">{{ good().length ? 'Add ' + good().length : 'Add' }}</button>` })
export class PasteStaff extends View {
  readonly done = output<void>(); protected readonly do = doer(); protected readonly text = signal(''); protected readonly skipped = signal<string[]>([]); protected readonly rows = computed(() => rowsOf(this.text()));
  protected readonly good = computed<any[]>(() => this.rows().map(r => { const p = r.split(/\t|,|;/).map(x => x.trim()), phone = (p[1] ?? '').replace(/\D/g, ''), role = JOBS.find(([re]) => re.test(p[2] ?? ''))?.[1]; return p[0] && phone.length >= 10 && role ? { name: p[0], phone, role, dept: p[3] ?? '' } : null; }).filter(x => !!x)); protected readonly bad = computed(() => this.rows().length - this.good().length);
  protected async add() { const r = await this.do.run('staff.add', { people: this.good() }, 'Staff added'); if (r) r.skipped.length ? this.skipped.set(r.skipped) : this.done.emit(); }
}
