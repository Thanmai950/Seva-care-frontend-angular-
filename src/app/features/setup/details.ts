import { Component, input, output, signal, type OnInit } from '@angular/core';
import { toPaise } from '../../core/format';
import { doer } from '../../core/load';
import type { Out } from '../../core/api';
import { UI, View } from '../../ui';

const PARTS: [string, string, string][] = [['wards', 'Wards and beds', 'Admit patients, move beds and plan the way home'], ['insurance', 'Cashless insurance', 'Policies, claims and insurer clocks'], ['pharmacy', 'Pharmacy', 'Give out medicines and keep stock. When off, doctors still prescribe'], ['lab', 'Lab and scans', 'Do tests here. When off, doctors still advise tests'], ['theatre', 'Operation theatre', 'Book operations and run the safety checks'], ['blood', 'Blood bank', 'Keep blood bags, check that they suit the patient and give them out'], ['ambulance', 'Ambulances', 'Answer emergencies, send your own ambulances and take bookings']];
const PRESET: Record<string, string[]> = { clinic: ['pharmacy', 'lab'], hospital: ['wards', 'insurance', 'pharmacy', 'lab'], large: PARTS.map(p => p[0]) };
const lines = (x: string) => x.split(/\n|,/).map(v => v.trim()).filter(Boolean);

/** Name, size and what the hospital offers. The menus follow from this. */
@Component({ selector: 'sc-details', imports: [UI], template: `<sc-page heading="Hospital details" kick="Setup" [narrow]="true" [back]="true" (goBack)="goBack.emit()"><sc-field label="Hospital name" [(value)]="name" /><sc-field label="Phone for patients (optional)" keys="tel" [(value)]="phone" /><sc-field label="Address (optional)" [(value)]="address" />
  <sc-pick label="What are you setting up?" [value]="kind()" (valueChange)="choose($event)" [options]="[['clinic', 'Clinic, no beds'], ['hospital', 'Hospital'], ['large', 'Hospital with theatres']]" />
  <sc-section heading="What you offer">@for (p of all; track p[0]) {@if (parts().includes('wards') || !['theatre', 'blood'].includes(p[0])) {<sc-toggle [label]="p[1]" [hint]="p[2]" [value]="parts().includes(p[0])" (valueChange)="flip(p[0], $event)" />}}</sc-section>
  <sc-field label="Departments" [many]="true" [(value)]="depts" hint="One on each line, for example General medicine" />@if (parts().includes('theatre') && parts().includes('wards')) {<sc-field label="Operation theatres" [many]="true" [(value)]="theatres" hint="One on each line" />}
  <sc-field label="Usual consultation fee" prefix="₹" keys="decimal" [(value)]="fee" hint="Enter 0 if consultations are free. Each doctor can have their own fee" />@if (!chair()) {<sc-field label="Ask the chairman above (optional)" prefix="₹" keys="numeric" [(value)]="limit" hint="Spending and discounts above this amount need the chairman. Leave empty for no limit" />}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [off]="!name().trim() || !(paise(fee()) >= 0)" [busy]="do.busy()" (click)="save()">Save</button></sc-page>` })
export class Details extends View implements OnInit {
  readonly d = input.required<Out<'setup.get'>>(); readonly goBack = output<void>(); protected readonly do = doer(); protected readonly all = PARTS; protected readonly paise = toPaise;
  protected readonly name = signal(''); protected readonly phone = signal(''); protected readonly address = signal(''); protected readonly depts = signal(''); protected readonly theatres = signal(''); protected readonly fee = signal(''); protected readonly limit = signal(''); protected readonly kind = signal<any>('hospital'); protected readonly parts = signal<string[]>([]);
  protected chair() { return this.d().jobs.includes('chairman'); }
  ngOnInit() { const d = this.d(), rs = (n: number | null | undefined) => n == null ? '' : String(n / 100); this.name.set(d.saved ? d.name : ''); this.phone.set(d.phone ?? ''); this.address.set(d.address ?? ''); this.depts.set(d.departments.join('\n')); this.theatres.set((d.theatres.length ? d.theatres : ['Theatre 1']).join('\n')); this.fee.set(rs(d.consultFee)); this.limit.set(rs(d.approveAbove)); this.kind.set(d.kind); this.parts.set(d.saved ? d.parts : PRESET['hospital']); }
  protected choose(k: any) { this.kind.set(k); this.parts.set(PRESET[k]); }
  protected flip(k: string, on: boolean) { this.parts.update(p => on ? [...p, k] : p.filter(x => x !== k)); }
  protected async save() {
    const parts = this.parts();
    if (await this.do.run('setup.save', { name: this.name(), kind: this.kind(), phone: this.phone(), address: this.address(), parts: parts as any, departments: lines(this.depts()), theatres: parts.includes('theatre') ? lines(this.theatres()) : [], consultFee: toPaise(this.fee()), approveAbove: this.chair() ? this.d().approveAbove : this.limit() ? toPaise(this.limit()) : null }, 'Saved')) { void this.app.reloadInfo(); this.goBack.emit(); }
  }
}
