import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { BLOOD_GROUPS } from '../clinical/chart-forms';

/** One form for a new patient and for correcting an old one. */
@Component({ selector: 'sc-patient-form', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="Full name" [(value)]="name" /><sc-field label="Mobile number" prefix="+91" keys="tel" [(value)]="phone" [hint]="first()?.phone ? 'Whoever has this number can open the patient’s records. Check it twice' : 'The patient signs in to the app with this number'" /><sc-date label="Date of birth" [(value)]="dob" [max]="today()" /><sc-pick label="Sex" [(value)]="sex" [options]="[['female', 'Female'], ['male', 'Male'], ['other', 'Other']]" />
  <sc-field label="Allergies" [(value)]="allergies" [hint]="first() ? 'Add new ones here. Only a doctor or nurse can remove one' : 'Separate with commas, for example penicillin, ibuprofen'" /><sc-pick label="Blood group" [(value)]="blood" [options]="groups" /><sc-field label="ABHA number (optional)" keys="numeric" [(value)]="abha" [max]="17" hint="The 14-digit health ID, if they have one" />@if (error()) {<sc-notice>{{ error() }}</sc-notice>}
  <button sc [full]="true" [off]="!name().trim() || !phone() || !dob() || !sex()" [busy]="busy()" (click)="save()">{{ label() }}</button>` })
export class PatientForm extends View implements OnInit {
  readonly first = input<Row>(); readonly label = input.required<string>(); readonly busy = input<unknown>(false); readonly error = input<string | null>(null); readonly saved = output<any>();
  protected readonly name = signal(''); protected readonly phone = signal(''); protected readonly dob = signal(''); protected readonly allergies = signal(''); protected readonly abha = signal(''); protected readonly sex = signal<any>(null); protected readonly blood = signal<any>(''); protected readonly groups = [['', 'Not known'] as [string, string], ...BLOOD_GROUPS];
  ngOnInit() { const p = this.first(); if (!p) return; if (!p.unknown) { this.name.set(p.name); this.dob.set(p.dob ?? ''); } this.phone.set(p.phone ?? ''); this.allergies.set((p.allergies ?? []).join(', ')); this.abha.set(p.abha ?? ''); this.sex.set(p.sex ?? null); this.blood.set(p.blood ?? ''); }
  protected save() { this.saved.emit({ name: this.name(), phone: this.phone(), dob: this.dob(), sex: this.sex(), blood: this.blood(), abha: this.abha(), allergies: this.allergies().split(',').map(x => x.trim()).filter(Boolean) }); }
}

@Component({ selector: 'sc-edit-patient', imports: [UI, PatientForm], host: { class: 'stack' }, template: `@if (got.data(); as p) {
  @if (p.unknown) {<sc-notice tone="warn">This person was admitted without a name. If they have been here before, find them first, so there is only one file</sc-notice><sc-field label="Have they been here before?" [(value)]="q" hint="Search by name, phone or hospital number" />
    @for (x of same(); track x.id) {<div class="row between"><div class="grow"><p class="w6">{{ x.name }}</p><p class="small muted">{{ join(x.uhid, x.phone) }}</p></div><sc-sure kind="plain" label="Same person" [a11y]="x.name + ' is the same person'" sure="Yes, join the files" [busy]="do.busy() === x.id" (done)="merge(x.id)" /></div>}@if (found.data() && !same().length) {<p class="muted">No match. Fill in their details below</p>}}
  <sc-patient-form [first]="p" label="Save details" [busy]="do.busy() === 'patient.update'" [error]="do.error()" (saved)="save($event)" />} @else {<sc-loading [error]="got.error()" />}` })
export class EditPatient extends View {
  readonly id = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly got = load('patient.get', () => ({ id: this.id() })); protected readonly q = signal('');
  protected readonly found = load('patients.search', () => this.got.data()?.unknown && this.q().trim().length > 2 ? { q: this.q() } : null); protected readonly same = computed(() => (this.found.data() ?? []).filter(p => p.id !== this.id() && !p.unknown));
  protected async merge(toId: string) { if (await this.do.run('patient.merge', { fromId: this.id(), toId }, 'Files joined', toId)) this.done.emit(); }
  protected async save(p: any) { if (await this.do.run('patient.update', { id: this.id(), ...p }, 'Details saved')) this.done.emit(); }
}
