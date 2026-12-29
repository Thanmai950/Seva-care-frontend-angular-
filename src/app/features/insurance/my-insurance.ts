import { Component, input, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Papers } from './papers';
import { PolicyForm, policyLine, type PolicyInput } from './policy-form';

/** The patient's policies and papers, kept once and ready before the next visit. */
@Component({ selector: 'sc-my-insurance', imports: [UI, Papers, PolicyForm], template: `<sc-section [heading]="t('myInsurance')"><button sc="quiet" aside icon="plus" (click)="start({})">{{ t('addPolicy') }}</button>
  @if (got.data(); as list) {@if (!list.length) {<p class="muted">{{ t('policyWhy') }}</p>}
    @for (p of list; track p.id) {<div class="card"><div class="row top between"><div class="grow"><p class="w6">{{ p.insurer }}</p><p class="small muted">{{ p.policy_no }}{{ p.tpa ? ', through ' + p.tpa : '' }}</p><p class="small">{{ line(p) }}</p>@if (p.valid_to && p.valid_to < today()) {<sc-tag tone="bad" icon="alert">Expired</sc-tag>}</div><button sc="quiet" [attr.aria-label]="'Change ' + p.insurer + ' policy'" (click)="start(p)">Change</button></div></div>}
    <sc-papers [patientId]="patientId()" />} @else {<sc-loading [error]="got.error()" />}</sc-section>
  @if (edit(); as p) {<sc-sheet [heading]="p.id ? 'Change policy' : t('addPolicy')" (closed)="edit.set(null)"><sc-policy-form [first]="p.id ? p : undefined" label="Save policy" [busy]="do.busy() === 'policy.save'" [error]="do.error()" (saved)="save($event)" />@if (p.id) {<sc-sure kind="danger" [full]="true" label="Remove" sure="Yes, remove this policy" [busy]="do.busy() === 'policy.remove'" (done)="remove(p.id)" />}</sc-sheet>}` })
export class MyInsurance extends View {
  readonly patientId = input.required<string>(); protected readonly got = load('policy.list', () => ({ patientId: this.patientId() })); protected readonly do = doer(); protected readonly edit = signal<Row | null>(null); protected readonly line = policyLine;
  protected start(p: Row) { this.do.error.set(null); this.edit.set(p); }
  protected async save(p: PolicyInput) { if (await this.do.run('policy.save', { patientId: this.patientId(), ...p }, 'Policy saved')) this.edit.set(null); }
  protected async remove(id: string) { if (await this.do.run('policy.remove', { patientId: this.patientId(), id }, 'Policy removed')) this.edit.set(null); }
}
