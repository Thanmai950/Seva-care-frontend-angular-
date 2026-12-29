import { Component, input, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { WEEK } from '../../core/format';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';

/** When a doctor sees outpatients. Patients can book only inside these hours. */
@Component({ selector: 'sc-hours-form', imports: [UI], host: { class: 'stack' }, template: `<sc-checks label="Days" [options]="week" [(value)]="days" /><div class="row top"><sc-date class="short" kind="time" label="From" [(value)]="from" /><sc-date class="short" kind="time" label="To" [(value)]="to" /></div><sc-field class="short" label="Minutes for each patient" keys="numeric" [(value)]="slot" [max]="3" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Save hours</button>` })
export class HoursForm extends View implements OnInit {
  readonly doctorId = input<string>(); readonly first = input.required<Row>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly week = WEEK as unknown as [string, string][];
  protected readonly days = signal<string[]>([]); protected readonly from = signal(''); protected readonly to = signal(''); protected readonly slot = signal('');
  ngOnInit() { const h = this.first(); this.days.set((h.days ?? [1, 2, 3, 4, 5, 6]).map(String)); this.from.set(h.from ?? '09:00'); this.to.set(h.to ?? '13:00'); this.slot.set(String(h.slot ?? 10)); }
  protected async save() { const id = this.doctorId(); if (await this.do.run('doctor.hours', { ...(id ? { id } : {}), days: this.days().map(Number), from: this.from(), to: this.to(), slot: Number(this.slot()) || 0 }, 'Hours saved')) this.done.emit(); }
}
