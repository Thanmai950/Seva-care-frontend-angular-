import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { load } from '../../core/load';
import { rupees, toPaise } from '../../core/format';
import { UI, View } from '../../ui';

export interface PolicyInput { id?: string; insurerId: string | null; insurer: string; tpa: string; number: string; sumLeft: number; roomCap: number | null; proportionate: boolean; copay: number; validTo: string | null }
export const policyLine = (p: Row) => `${rupees(p.sum_left)} cover left${p.room_cap ? `, room up to ${rupees(p.room_cap)} a day` : ', no room limit'}${p.copay_pct ? `, ${p.copay_pct}% co-pay` : ''}`;

/** One form for a policy, used by patients at home and by the front desk. */
@Component({ selector: 'sc-policy-form', imports: [UI], host: { class: 'stack' }, template: `@if (list.data(); as all) {
  @if (all.length) {<sc-pick label="Insurance company" [(value)]="company" [options]="companies()" />}
  @if (other()) {<sc-field [label]="all.length ? 'Name of the company' : 'Insurance company'" [(value)]="insurer" /><sc-field label="Claims company (TPA), if any" [(value)]="tpa" hint="Printed on the insurance card" />}
  <sc-field label="Policy number" [(value)]="number" /><sc-field label="Cover left" prefix="₹" keys="numeric" [(value)]="sum" hint="The sum insured, less any claims already made this year" />
  <sc-field label="Room rent limit a day" prefix="₹" keys="numeric" [(value)]="cap" hint="Leave empty if the policy has no limit" /><sc-field label="Co-pay %" keys="numeric" [(value)]="copay" [max]="3" hint="The part of each claim you pay yourself. Often 0" /><sc-date label="Valid until (optional)" [(value)]="valid" />
  <sc-toggle label="Other charges are reduced too" hint="If the room is above the limit, the policy also pays less for nursing, doctors and surgery. Most policies do this" [(value)]="prop" />
  @if (error()) {<sc-notice>{{ error() }}</sc-notice>}<button sc [full]="true" [busy]="busy()" [off]="!ready()" (click)="save()">{{ label() }}</button>} @else {<sc-loading [error]="list.error()" />}` })
export class PolicyForm extends View implements OnInit {
  readonly first = input<Row>(); readonly label = input.required<string>(); readonly busy = input<unknown>(false); readonly error = input<string | null>(null); readonly saved = output<PolicyInput>();
  protected readonly list = load('insurers.list');
  protected readonly company = signal<string | null>(null); protected readonly insurer = signal(''); protected readonly tpa = signal(''); protected readonly number = signal(''); protected readonly sum = signal(''); protected readonly cap = signal(''); protected readonly copay = signal('0'); protected readonly valid = signal(''); protected readonly prop = signal(true);
  protected readonly companies = computed(() => [...(this.list.data() ?? []).map(x => [x.id, x.name] as [string, string]), ['other', 'Another company'] as [string, string]]);
  protected readonly other = computed(() => this.company() === 'other' || this.list.data()?.length === 0);
  protected readonly ready = computed(() => (this.other() ? !!this.insurer().trim() : !!this.company()) && !!this.number().trim() && toPaise(this.sum()) > 0);
  ngOnInit() {
    const p = this.first(); if (!p) return;
    this.company.set(p.insurer_id ?? 'other'); this.insurer.set(p.insurer); this.tpa.set(p.tpa ?? ''); this.number.set(p.policy_no); this.sum.set(String(p.sum_left / 100)); this.cap.set(p.room_cap ? String(p.room_cap / 100) : ''); this.copay.set(String(p.copay_pct ?? 0)); this.valid.set(p.valid_to ?? ''); this.prop.set(p.proportionate ?? true);
  }
  protected save() {
    const known = this.other() ? null : this.list.data()!.find(x => x.id === this.company()), id = this.first()?.id;
    this.saved.emit({ ...(id ? { id } : {}), insurerId: known?.id ?? null, insurer: known?.name ?? this.insurer(), tpa: known?.tpa ?? this.tpa(), number: this.number(), sumLeft: toPaise(this.sum()), roomCap: this.cap() ? toPaise(this.cap()) : null, proportionate: this.prop(), copay: Number(this.copay()) || 0, validTo: this.valid() || null });
  }
}
