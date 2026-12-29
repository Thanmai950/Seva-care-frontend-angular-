import { Component, computed, input, output, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

@Component({ selector: 'sc-book-theatre', imports: [UI], host: { class: 'stack' }, template: `@if (catalog.data() && rooms.data()) {<sc-pick label="Operation" [(value)]="code" [options]="kinds()" /><sc-pick label="Theatre" [(value)]="room" [options]="theatres()" /><sc-date label="Day" [(value)]="day" [min]="today()" /><div class="row top"><sc-date class="short" kind="time" label="Start" [(value)]="time" /><sc-field class="short" label="Minutes" keys="numeric" [(value)]="minutes" [max]="4" /></div>
  <p class="small muted">The price is added to the bill when the operation finishes. The family sees when it starts and ends.</p>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!code() || !room()" [busy]="do.busy()" (click)="save()">Book</button>} @else {<sc-loading [error]="rooms.error()" />}` })
export class BookTheatre extends View {
  readonly visitId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly catalog = load('catalog'); protected readonly rooms = load('theatre.day', () => ({ day: this.today() }));
  protected readonly code = signal<string | null>(null); protected readonly room = signal<string | null>(null); protected readonly day = signal(this.today()); protected readonly time = signal('10:00'); protected readonly minutes = signal('60');
  protected readonly kinds = computed(() => (this.catalog.data() ?? []).filter(x => x.category === 'procedure').map(x => [x.id, x.label] as [string, string])); protected readonly theatres = computed(() => (this.rooms.data()?.theatres ?? []).map(x => [x, x] as [string, string]));
  protected async save() { if (await this.do.run('theatre.book', { visitId: this.visitId(), theatre: this.room()!, code: this.code()!, day: this.day(), time: this.time(), minutes: Number(this.minutes()) || 0 }, 'Operation booked')) this.done.emit(); }
}
