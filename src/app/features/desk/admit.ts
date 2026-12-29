import { Component, computed, input, output, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { PolicyForm, policyLine, type PolicyInput } from '../insurance/policy-form';
import { BedPick } from './bed-pick';

/** A bed, a doctor and a reason. With a policy, the cashless claim starts in the same step. */
@Component({ selector: 'sc-admit', imports: [UI, BedPick, PolicyForm], host: { class: 'stack' }, template: `<sc-bed-pick [(value)]="bed" /><sc-pick label="Doctor in charge" [(value)]="doctor" [options]="doctors()" /><sc-field label="Reason for admission" [(value)]="reason" />
  @if (app.has('insurance')) {<sc-toggle label="Has health insurance" hint="Starts a cashless claim right away" [(value)]="insured" />}
  @if (insured() && filed().length) {<sc-pick label="Policy" [value]="chosen()" (valueChange)="policy.set($event)" [options]="policies()" />}
  @if (insured() && chosen() === 'new') {@if (ready()) {<sc-policy-form label="Admit" [busy]="do.busy()" [error]="do.error()" (saved)="admit($event)" />} @else {<p class="muted">Choose the bed and the doctor and write the reason first. Then add the policy here.</p>}}
  @else {@if (known(); as p) {<p class="muted">{{ line(p) }}</p>}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!ready()" [busy]="do.busy()" (click)="admit(null)">Admit</button>}` })
export class Admit extends View {
  readonly patientId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); private readonly got = load('policy.list', () => ({ patientId: this.patientId() })); protected readonly line = policyLine;
  protected readonly bed = signal<string | null>(null); protected readonly doctor = signal<string | null>(null); protected readonly reason = signal(''); protected readonly insured = signal(false); protected readonly policy = signal<string | null>(null);
  protected readonly doctors = computed(() => (this.app.info()?.doctors ?? []).map(d => [d.id, this.join(d.name, d.dept)] as [string, string]));
  protected readonly filed = computed<Row[]>(() => this.got.data() ?? []); protected readonly chosen = computed(() => this.policy() ?? this.filed()[0]?.id ?? 'new'); protected readonly known = computed(() => this.insured() ? this.filed().find(x => x.id === this.chosen()) : undefined);
  protected readonly policies = computed(() => [...this.filed().map(x => [x.id, `${x.insurer}, ${x.policy_no}`] as [string, string]), ['new', 'Another policy'] as [string, string]]);
  protected readonly ready = computed(() => !!this.bed() && !!this.doctor() && !!this.reason().trim());
  protected async admit(policy: PolicyInput | null) { if (await this.do.run('visit.admit', { patientId: this.patientId(), bedId: this.bed()!, doctorId: this.doctor()!, reason: this.reason(), policy, ...(!policy && this.insured() ? { policyId: this.chosen() } : {}) }, 'Admitted. Ward support will take the patient up')) this.done.emit(); }
}

/** Everything a doctor needs to start, and nothing that can wait. */
@Component({ selector: 'sc-emergency', imports: [UI, BedPick], host: { class: 'stack' }, template: `<p class="muted">Give them a bed and a doctor now. Add the name and phone number when you know them.</p><sc-field label="What happened" [(value)]="reason" hint="For example: road accident, unconscious" /><sc-pick label="Sex" [(value)]="sex" [options]="[['female', 'Female'], ['male', 'Male'], ['other', 'Not sure']]" /><sc-field class="short" label="Age, about" keys="numeric" [(value)]="years" [max]="3" /><sc-bed-pick [(value)]="bed" [first]="['emergency', 'icu']" /><sc-pick label="Doctor" [(value)]="doctor" [options]="doctors()" /><sc-field label="Name, if known (optional)" [(value)]="name" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!sex() || !bed() || !doctor() || !reason().trim()" [busy]="do.busy()" (click)="save()">Admit now</button>` })
export class Emergency extends View {
  readonly done = output<void>(); protected readonly do = doer(); protected readonly reason = signal(''); protected readonly sex = signal<any>(null); protected readonly years = signal(''); protected readonly name = signal(''); protected readonly bed = signal<string | null>(null); protected readonly doctor = signal<string | null>(null);
  protected readonly doctors = computed(() => (this.app.info()?.doctors ?? []).map(d => [d.id, this.join(d.name, d.dept)] as [string, string]));
  protected async save() { if (await this.do.run('patient.emergency', { sex: this.sex(), age: this.years() ? Number(this.years()) : null, bedId: this.bed()!, doctorId: this.doctor()!, reason: this.reason(), name: this.name() }, 'Admitted. The doctor has been alerted')) this.done.emit(); }
}
