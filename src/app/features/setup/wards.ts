import { Component, computed, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Row } from '@server/schema';
import { toPaise } from '../../core/format';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';

/** Wards, their daily rates and the beds in them. Beds are numbered for you. */
@Component({ selector: 'sc-wards', imports: [UI, NgTemplateOutlet], template: `
  <ng-template #beds><div class="row top wrap"><sc-field class="short" label="Letters before" [(value)]="prefix" hint="For example G" /><sc-field class="short" label="Start at" keys="numeric" [(value)]="from" /><sc-field class="short" label="How many" keys="numeric" [(value)]="count" /></div><p class="small muted">{{ makes() }}</p></ng-template>
  <sc-page heading="Wards and beds" [narrow]="true" [back]="true" (goBack)="goBack.emit()"><button sc aside icon="plus" (click)="start(null)">Add a ward</button>
  @if (d().wards.length) {<div class="list">@for (w of d().wards; track w.ward) {<button type="button" (click)="start(w)"><span class="grow"><span class="w6">{{ w.ward }}</span><br /><span class="small muted">{{ roomName[w.category] }}, {{ w.beds.length }} beds, {{ w.beds[0].number }} to {{ w.beds[w.beds.length - 1].number }}</span></span><span class="num w6">{{ rupees(w.rate) }}</span><sc-icon name="right" [size]="18" /></button>}</div>} @else {<sc-empty icon="bed">Add your first ward. Its beds are numbered for you</sc-empty>}</sc-page>
  @if (open()) {<sc-sheet [heading]="old()?.ward ?? 'Add a ward'" (closed)="open.set(false)"><sc-field label="Ward name" [(value)]="ward" [hint]="old() ? undefined : 'For example General ward or First floor'" /><sc-pick label="Room type" [(value)]="kind" [options]="rooms" /><sc-field label="Rate for a day" prefix="₹" keys="decimal" [(value)]="rate" [hint]="old() ? 'People already in a bed keep the rate they were told' : undefined" />
    @if (!old()) {<ng-container *ngTemplateOutlet="beds" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <button sc [full]="true" [off]="!ward().trim() || !(paise(rate()) >= 0) || (!old() && !(+count() > 0))" [busy]="do.busy() === (old() ? 'ward.save' : 'beds.add')" (click)="save()">{{ old() ? 'Save ward' : 'Add ward' }}</button>
    @if (live(); as w) {<sc-section heading="Beds"><div class="row wrap tight">@for (b of w.beds; track b.id) {<div class="bed row tight"><span class="num w5">{{ b.number }}</span>@if (b.status === 'occupied') {<sc-tag>In use</sc-tag>} @else {<button class="icon" type="button" [attr.aria-label]="'Remove bed ' + b.number" (click)="do.run('bed.close', { id: b.id }, 'Bed ' + b.number + ' removed')"><sc-icon name="close" /></button>}</div>}</div></sc-section>
      <sc-section heading="Add more beds"><ng-container *ngTemplateOutlet="beds" /><button sc="plain" [busy]="do.busy() === 'beds.add'" (click)="more()">Add beds</button></sc-section>}</sc-sheet>}`, styles: `.bed { border: 1px solid var(--hair); border-radius: 10px; padding-inline-start: 12px; min-height: 46px; } .bed sc-tag { margin-inline-end: 8px; }` })
export class Wards extends View {
  readonly d = input.required<Out<'setup.get'>>(); readonly goBack = output<void>(); protected readonly do = doer(); protected readonly paise = toPaise; protected readonly rooms = Object.entries(this.roomName); protected readonly open = signal(false); protected readonly old = signal<Row | null>(null);
  protected readonly ward = signal(''); protected readonly prefix = signal(''); protected readonly from = signal('1'); protected readonly count = signal('6'); protected readonly rate = signal(''); protected readonly kind = signal<any>('general');
  protected readonly live = computed(() => { const o = this.old(); return o ? this.d().wards.find(w => w.ward === o['ward']) : undefined; });
  protected readonly makes = computed(() => { const p = this.prefix().toUpperCase(), n = Number(this.count()), a = Number(this.from()); return n > 0 ? `Makes ${p}${this.from().padStart(2, '0')}${n > 1 ? ` to ${p}${String(a + n - 1).padStart(2, '0')}` : ''}` : 'Enter how many beds'; });
  protected start(w: Row | null) {
    this.do.error.set(null); this.old.set(w); this.ward.set(w?.ward ?? ''); this.kind.set(w?.category ?? 'general'); this.rate.set(w ? String(w.rate / 100) : ''); this.prefix.set(w?.beds[0]?.number.replace(/\d+$/, '') ?? '');
    this.from.set(w ? String(Math.max(0, ...w.beds.map((b: Row) => Number(/\d+$/.exec(b.number)?.[0] ?? 0))) + 1) : '1'); this.count.set(w ? '1' : '6'); this.open.set(true);
  }
  private add(ward: string, category: any, rate: number) { return this.do.run('beds.add', { ward, category, rate, prefix: this.prefix(), from: Number(this.from()) || 1, count: Number(this.count()) || 0 }, 'Beds added'); }
  protected async save() { const o = this.old(), rate = toPaise(this.rate()); if (o ? await this.do.run('ward.save', { ward: o.ward, name: this.ward(), category: this.kind(), rate }, 'Ward saved') : await this.add(this.ward(), this.kind(), rate)) this.open.set(false); }
  protected async more() { const o = this.old()!; if (await this.add(o.ward, o.category, o.rate)) this.open.set(false); }
}
