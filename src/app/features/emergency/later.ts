import { Component, computed, inject, input, output, signal, type OnInit } from '@angular/core';
import type { Out } from '../../core/api';
import { dayPlus } from '../../core/format';
import { doer } from '../../core/load';
import { Whereabouts } from '../../core/place';
import { UI, View, type IconName } from '../../ui';

/** An ambulance for a known time: to a check-up or a scan, or home after a stay. Families use it, and the front desk for someone on the phone. */
@Component({ selector: 'sc-book-ambulance', imports: [UI], host: { class: 'stack' }, template: `
  @if (people().length > 1) {<sc-pick [label]="t('whoFor')" [value]="who()" (valueChange)="choose($event)" [options]="people()" />} @if (!who()) {<sc-field [label]="t('theirName')" [(value)]="name" />}
  <sc-pick [label]="t('whichWay')" [(value)]="way" [options]="[['in', t('toHospital')], ['home', t('toHome')]]" />
  <div class="grid" style="--min: 170px"><sc-date [label]="t('dayWord')" [(value)]="day" [min]="today()" [max]="last()" /><sc-date [label]="t('timeWord')" kind="time" [(value)]="time" /></div>
  <sc-field [label]="t('landmark')" [many]="true" [max]="300" [(value)]="address" /><sc-field [label]="t('callOn')" keys="tel" prefix="+91" [max]="14" [(value)]="phone" />
  <sc-pick [label]="t('canMove')" [(value)]="move" [options]="[['walk', t('mv_walk')], ['wheelchair', t('mv_wheelchair')], ['stretcher', t('mv_stretcher')]]" /><sc-toggle [label]="t('needOxygen')" [value]="oxygen()" (valueChange)="air($event)" />
  <div class="field"><span class="label">{{ t('ambulance') }}</span><div class="stack tight" role="radiogroup" [attr.aria-label]="t('ambulance')">@for (k of kinds; track k[0]) {<button type="button" role="radio" class="kind row" [attr.aria-checked]="kind() === k[0]" [disabled]="oxygen() && k[0] === 'transport'" (click)="kind.set(k[0])"><sc-tile [icon]="k[1]" /><span class="grow"><span class="w6 block">{{ word('v_' + k[0]) }}</span><span class="small muted block">{{ t('fareFrom', { x: rupees(fares()[k[0]]), y: fares().freeKm, z: rupees(fares().km) }) }}</span></span><span class="check">@if (kind() === k[0]) {<sc-icon name="check" [size]="14" />}</span></button>}</div></div>
  <sc-field [label]="t('noteOpt')" [(value)]="note" [max]="300" /><p class="small muted">{{ t('payAfter') }}</p>
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc icon="ambulance" [full]="true" [busy]="do.busy()" [off]="!day() || !time() || !address().trim() || phone().length < 10 || (!who() && !name().trim())" (click)="send()">{{ t('bookIt') }}</button>`,
  styles: `.kind { background: var(--floor); border-radius: 16px; padding: 12px 14px; width: 100%; } .kind[aria-checked='true'] { background: var(--mint-soft); box-shadow: inset 0 0 0 2px var(--brand); } .kind:disabled { opacity: .45; } .block { display: block; }` })
export class BookAmbulance extends View implements OnInit {
  readonly fares = input.required<NonNullable<Out<'emergency.near'>['fares']>>(); /** The patient's id, or empty for someone else. */ readonly people = input.required<[string, string][]>(); readonly done = output<void>();
  protected readonly do = doer(); private readonly where = inject(Whereabouts); protected readonly kinds: ['transport' | 'basic' | 'icu', IconName][] = [['transport', 'ambulance'], ['basic', 'care'], ['icu', 'doctor']];
  protected readonly who = signal(''); protected readonly name = signal(''); protected readonly way = signal<'in' | 'home'>('in'); protected readonly day = signal(''); protected readonly time = signal('10:00'); protected readonly address = signal(''); protected readonly phone = signal(''); protected readonly move = signal<'walk' | 'wheelchair' | 'stretcher'>('wheelchair'); protected readonly oxygen = signal(false); protected readonly kind = signal<'transport' | 'basic' | 'icu'>('transport'); protected readonly note = signal('');
  protected readonly last = computed(() => dayPlus(this.today(), 29));
  ngOnInit() { this.day.set(dayPlus(this.today(), 1)); this.who.set(this.people()[0]?.[0] ?? ''); if (this.app.hat()?.type !== 'staff') this.phone.set((this.app.me()?.phone ?? '').replace(/^\+?91(?=\d{10}$)/, '')); }
  protected choose(v: string) { this.who.set(v); }
  protected air(on: boolean) { this.oxygen.set(on); if (on && this.kind() === 'transport') this.kind.set('basic'); }
  protected async send() {
    const name = this.people().find(x => x[0] === this.who())?.[1], at = Date.parse(`${this.day()}T${this.time()}:00+05:30`), here = this.way() === 'in' && this.app.hat()?.type !== 'staff' ? this.where.place() : null;
    if (await this.do.run('ambulance.ask', { urgent: false, way: this.way(), at, kind: this.kind(), patientId: this.who() || undefined, name: this.who() ? name! : this.name(), phone: this.phone(), address: this.address(), ...(here ?? {}), move: this.move(), oxygen: this.oxygen(), note: this.note() }, this.t('ambAsked'))) this.done.emit();
  }
}
