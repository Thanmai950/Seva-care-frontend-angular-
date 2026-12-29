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
@Component({ selector: 'sc-family', imports: [UI, EditAttender], template: `<sc-page [heading]="t('family')" [narrow]="true">@if (manage()) {<button sc aside icon="plus" (click)="edit.set({})">Add someone</button>}
  @if (got.data(); as list) {
    @if (mine(); as m) {<div class="pass stack tight"><div class="row between"><p class="w6 lead">Attender pass</p><sc-face [name]="m.name" [size]="52" /></div><p>{{ m.name }}, {{ m.relation.toLowerCase() }} of {{ app.hat()?.name }}</p><p class="big-text w6 num code">{{ m.pass_code }}</p><p class="small">Show this code to the guard or the nurse to enter the ward</p></div>}
    @if (manage()) {<p class="muted">People you add can follow the visit from their own phone. You decide who sees health records and who sees bills, and you can change it at any time.</p>}
    @for (a of others(); track a.id) {<div class="card"><div class="row top"><sc-face [name]="a.name" [size]="52" /><div class="row between wrap grow"><div class="stack tight"><div><p class="w6">{{ a.name }}</p><p class="muted">{{ join(a.relation, a.phone) }}</p></div><div class="row tight wrap"><sc-tag [tone]="a.can_medical ? 'good' : 'plain'" [icon]="a.can_medical ? 'check' : 'lock'">{{ a.can_medical ? 'Sees health' : 'No health records' }}</sc-tag><sc-tag [tone]="a.can_pay ? 'good' : 'plain'" [icon]="a.can_pay ? 'check' : 'lock'">{{ a.can_pay ? 'Sees and pays bills' : 'No bills' }}</sc-tag></div></div>@if (manage()) {<button sc="plain" [attr.aria-label]="'Change ' + a.name" (click)="edit.set(a)">Change</button>}</div></div></div>}
    @if (manage() && !list.length) {<sc-empty icon="family">No one has been added yet</sc-empty>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (edit(); as a) {<sc-sheet [heading]="a.id ? 'Change access' : 'Add someone'" (closed)="edit.set(null)"><sc-edit-attender [person]="a" (done)="edit.set(null)" /></sc-sheet>}` })
export class Family extends View {
  protected readonly got = load('family.list', this.ofPatient); protected readonly edit = signal<any>(null);
  protected readonly manage = computed(() => this.app.hat()?.type === 'patient'); protected readonly mine = computed(() => this.got.data()?.find(a => a.mine)); protected readonly others = computed(() => this.got.data()?.filter(a => !a.mine) ?? []);
}
