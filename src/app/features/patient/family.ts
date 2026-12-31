import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

@Component({ selector: 'sc-edit-attender', imports: [UI], host: { class: 'stack' }, template: `
  <sc-field label="Name" [(value)]="name" auto="name" /><sc-field label="Mobile number" prefix="+91" keys="tel" [(value)]="phone" hint="They sign in with this number" /><sc-field label="Relation" [(value)]="relation" hint="For example daughter, brother or friend" />
  <sc-toggle label="Health records" hint="Medicines, reports and doctor’s notes" [(value)]="canMedical" /><sc-toggle label="Bills" hint="See the bill, insurance and pay" [(value)]="canPay" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <button sc [full]="true" [busy]="do.busy() === 'family.save'" (click)="save()">Save</button>
  @if (person().id) {<sc-sure kind="danger" [full]="true" label="Remove access" [sure]="'Yes, remove ' + person().name" [busy]="do.busy() === 'family.remove'" (done)="remove()" />}` })
class EditAttender extends View implements OnInit {
  readonly person = input.required<any>(); readonly done = output<void>(); protected readonly do = doer();
  protected readonly name = signal(''); protected readonly phone = signal(''); protected readonly relation = signal(''); protected readonly canMedical = signal(false); protected readonly canPay = signal(false);
  ngOnInit() { const a = this.person(); this.name.set(a.name ?? ''); this.phone.set(a.phone ?? ''); this.relation.set(a.relation ?? ''); this.canMedical.set(!!a.can_medical); this.canPay.set(!!a.can_pay); }
  protected async save() { const id = this.person().id; if (await this.do.run('family.save', { patientId: this.pid()!, ...(id ? { id } : {}), name: this.name(), phone: this.phone(), relation: this.relation(), canMedical: this.canMedical(), canPay: this.canPay() }, 'Saved')) this.done.emit(); }
  protected async remove() { if (await this.do.run('family.remove', { patientId: this.pid()!, id: this.person().id }, 'Access removed')) this.done.emit(); }
}

/** Who may follow this visit, and what each of them may see. */
@Component({ selector: 'sc-family', imports: [UI, EditAttender], template: `<sc-page [heading]="t('family')" [sub]="t('familySub')">@if (manage()) {<button sc aside icon="plus" (click)="edit.set({})">Add someone</button>}
  @if (got.data(); as list) {
    @if (mine(); as m) {<div class="ticket stack tight"><div class="row between"><p class="w6 lead">Attender pass</p><sc-face [name]="m.name" [size]="44" /></div><p class="soft">{{ m.name }}, {{ m.relation.toLowerCase() }} of {{ app.hat()?.name }}</p><div class="cut-line" aria-hidden="true"></div><p class="pass-code num code">{{ m.pass_code }}</p><p class="small soft">Show this code to the guard or the nurse to enter the ward</p></div>}
    <div class="grid" style="--min: 320px; gap: 16px">@for (a of others(); track a.id) {<div class="card stack mid"><div class="row"><sc-face [name]="a.name" [size]="52" /><div class="grow"><p class="lead w6">{{ a.name }}</p><p class="muted">{{ join(a.relation, a.phone) }}</p></div>@if (manage()) {<button sc="plain" [attr.aria-label]="'Change ' + a.name" (click)="edit.set(a)">Change</button>}</div>
      @if (manage()) {<div class="rule"><sc-toggle [label]="'See health records, ' + first(a.name)" [value]="a.can_medical" (valueChange)="allow(a, { canMedical: $event })" /><sc-toggle [label]="'See and pay bills, ' + first(a.name)" [value]="a.can_pay" (valueChange)="allow(a, { canPay: $event })" /></div>}
      @else {<div class="row tight wrap"><sc-tag [tone]="a.can_medical ? 'good' : 'plain'" [icon]="a.can_medical ? 'check' : 'lock'">{{ a.can_medical ? 'Sees health' : 'No health records' }}</sc-tag><sc-tag [tone]="a.can_pay ? 'good' : 'plain'" [icon]="a.can_pay ? 'check' : 'lock'">{{ a.can_pay ? 'Sees and pays bills' : 'No bills' }}</sc-tag></div>}</div>}</div>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    @if (manage() && !list.length) {<sc-empty icon="family">No one has been added yet</sc-empty>}
    @if (manage()) {<button type="button" class="ticket share row" (click)="app.go('life')"><sc-tile icon="lock" /><span class="grow"><span class="lead w6 block">{{ t('shareRecord') }}</span><span class="small soft block">A code for another doctor or hospital. You choose how long it works.</span></span><sc-icon name="right" /></button>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (edit(); as a) {<sc-sheet [heading]="a.id ? 'Change access' : 'Add someone'" (closed)="edit.set(null)"><sc-edit-attender [person]="a" (done)="edit.set(null)" /></sc-sheet>}`,
  styles: `.pass-code { font-size: 34px; line-height: 1.2; font-weight: 700; } .share { width: 100%; padding: 18px 20px; } .share sc-icon { color: #fff; } .share .tile { background: var(--sun); } .share .tile sc-icon { color: var(--brand); } .block { display: block; }` })
export class Family extends View {
  protected readonly got = load('family.list', this.ofPatient); protected readonly edit = signal<any>(null); protected readonly do = doer();
  protected first(name: string) { return name.split(' ')[0]; }
  protected allow(a: any, more: { canMedical?: boolean; canPay?: boolean }) { this.do.run('family.save', { patientId: this.pid()!, id: a.id, name: a.name, phone: a.phone, relation: a.relation, canMedical: a.can_medical, canPay: a.can_pay, ...more }, 'Saved', a.id); }
  protected readonly manage = computed(() => this.app.hat()?.type === 'patient'); protected readonly mine = computed(() => this.got.data()?.find(a => a.mine)); protected readonly others = computed(() => this.got.data()?.filter(a => !a.mine) ?? []);
}
