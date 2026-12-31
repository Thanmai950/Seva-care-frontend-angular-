import { Component, computed, signal } from '@angular/core';
import { dayPlus } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Stepper } from '../../ui/stepper';

/** The day in each theatre. An operation can start only when every safety check is ticked. */
@Component({ selector: 'sc-theatre', imports: [UI, Stepper], template: `<sc-page heading="Theatre" [kick]="next() ? 'Next operation' : 'Operations'" [sub]="next() ?? 'Nothing left to start on this day'"><sc-stepper aside unit="Day" [label]="day() === today() ? 'Today' : dateLabel(day())" (move)="day.set(plus(day(), $event))" />
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (got.data(); as d) {@if (!d.theatres.length) {<sc-empty icon="theatre">An administrator can add theatres in Setup</sc-empty>} @else {<div class="grid" style="--min: min(100%, 320px); gap: 24px">@for (r of rooms(); track r.name) {<sc-section [heading]="r.name">@for (o of r.list; track o.id) {<article class="card stack mid" [class.on]="o.status === 'running'"><div class="row between"><p class="w6 num">{{ clockTime(o.start_at) }}, {{ o.minutes }} min</p>@if (o.status === 'running') {<sc-wait [from]="o.began_at" [limit]="o.minutes" />} @else {<sc-tag [tone]="o.status === 'done' ? 'good' : 'plain'">{{ o.status === 'done' ? 'Finished' : 'Planned' }}</sc-tag>}</div>
    <div><p class="lead w6">{{ o.name }}</p><p>{{ join(o.patient?.name, o.bed) }}</p><p class="small muted">{{ o.doctor }}</p>@if (o.patient?.allergies.length) {<p class="small w5 bad-text">Allergic to {{ o.patient.allergies.join(', ') }}</p>}</div>
    @if (hands() && o.status === 'planned') {<div class="chips">@for (k of safe; track k[0]) {<button type="button" role="checkbox" class="chip" [class.done]="o.checks.includes(k[0])" [attr.aria-checked]="o.checks.includes(k[0])" [attr.aria-label]="k[1] + ', ' + o.name" [disabled]="do.busy()" (click)="do.run('theatre.check', { id: o.id, check: $any(k[0]), on: !o.checks.includes(k[0]) }, undefined, o.id + k[0])">{{ o.checks.includes(k[0]) ? '✓ ' : '' }}{{ k[1] }}</button>}</div>
      <div class="row tight wrap"><button sc="line" [off]="o.checks.length < safe.length" [busy]="do.busy() === o.id" (click)="do.run('theatre.start', { id: o.id }, 'Started. The family can see it', o.id)">Start operation</button>@if (o.doctor_id === app.me()?.id) {<sc-sure kind="quiet" label="Cancel" sure="Yes, cancel the operation" [a11y]="'Cancel ' + o.name" (done)="do.run('theatre.cancel', { id: o.id }, 'Operation cancelled')" />}</div>}
    @if (hands() && o.status === 'running') {<button sc="line" icon="check" [busy]="do.busy() === o.id" (click)="do.run('theatre.finish', { id: o.id }, 'Finished and added to the bill', o.id)">Operation finished</button>}</article>} @empty {<p class="muted">Free all day</p>}</sc-section>}</div>}} @else {<sc-loading [error]="got.error()" />}
  @if (role() === 'doctor') {<p class="small muted">To book an operation, open the patient and choose Operation.</p>}</sc-page>`, styles: `.card { display: flex; } .chip[aria-checked='true'] { background: var(--good-soft); border-color: var(--good); color: var(--good); }` })
export class Theatre extends View {
  protected readonly day = signal(this.today()); protected readonly got = load('theatre.day', () => ({ day: this.day() })); protected readonly do = doer(); protected readonly plus = dayPlus;
  protected readonly safe = [['identity', 'Right patient'], ['consent', 'Consent signed'], ['site', 'Right place marked'], ['allergies', 'Allergies read out'], ['fasting', 'Empty stomach']];
  protected readonly hands = computed(() => ['doctor', 'nurse'].includes(this.role() ?? ''));
  protected readonly next = computed(() => { const o = this.got.data()?.list.find(x => x.status === 'running') ?? this.got.data()?.list.find(x => x.status === 'planned'); return o ? this.join(this.clockTime(o.start_at), o.name, o.patient?.name, o.theatre) : null; });
  protected readonly rooms = computed(() => { const d = this.got.data(); return d ? [...new Set<string>([...d.theatres, ...d.list.map(o => o.theatre as string)])].map(name => ({ name, list: d.list.filter(o => o.theatre === name) })) : []; });
}
