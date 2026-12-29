import { Component, computed, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

export interface Moving { id: string; date: string; doctor?: { id: string } | null }
/** Choose a doctor, then one of that doctor's free days. Also moves a booking to another day. */
@Component({ selector: 'sc-book', imports: [UI], host: { class: 'stack' }, template: `
  <sc-pick label="Doctor" [(value)]="doctor" [options]="doctors()" />
  @if (doctor()) {@if (!days.data()) {<sc-loading [error]="days.error()" />} @else if (open().length) {<sc-pick label="Day" [value]="day()" (valueChange)="wanted.set($event)" [options]="open()" />} @else {<sc-notice tone="warn">This doctor has no free day in the next two weeks. Choose another doctor</sc-notice>}}
  @if (fee()) {<p class="muted">Consultation fee {{ rupees(fee()!) }}</p>}
  @if (!moving()) {<sc-field label="What is the problem? (optional)" [(value)]="reason" [max]="200" />}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <button sc [full]="true" [off]="!doctor() || !day() || same()" [busy]="do.busy()" (click)="save()">{{ moving() ? 'Move the booking' : 'Get a token' }}</button>` })
export class Book extends View {
  readonly patientId = input.required<string>(); readonly moving = input<Moving>(); readonly start = input<string | null>(null); readonly done = output<void>();
  protected readonly do = doer(); protected readonly reason = signal('');
  protected readonly doctor = linkedSignal<string | undefined, string | null>({ source: computed(() => this.moving()?.id), computation: () => untracked(() => this.moving()?.doctor?.id ?? this.start()) }); protected readonly wanted = linkedSignal<string | undefined, string>({ source: computed(() => this.moving()?.id), computation: () => untracked(() => this.moving()?.date ?? this.today()) });
  protected readonly doctors = computed(() => (this.app.info()?.doctors ?? []).map(d => [d.id, this.join(d.name, d.dept)] as const));
  protected readonly days = load('doctor.days', () => { const doctorId = this.doctor(); return doctorId ? { doctorId } : null; });
  protected readonly open = computed(() => (this.days.data() ?? []).filter(d => d.open).slice(0, 7).map(d => [d.day, d.day === this.today() ? 'Today' : this.dateLabel(d.day)] as const));
  protected readonly day = computed(() => this.open().find(d => d[0] === this.wanted())?.[0] ?? this.open()[0]?.[0] ?? null);
  protected readonly fee = computed(() => this.app.info()?.doctors.find(d => d.id === this.doctor())?.fee);
  protected readonly same = computed(() => !!this.moving() && this.day() === this.moving()!.date && this.doctor() === this.moving()!.doctor?.id);
  protected async save() {
    const m = this.moving(), doctorId = this.doctor()!, date = this.day()!;
    if (m ? await this.do.run('visit.rebook', { visitId: m.id, doctorId, date }, 'Booking moved') : await this.do.run('visit.book', { patientId: this.patientId(), doctorId, date, reason: this.reason() })) this.done.emit();
  }
}
