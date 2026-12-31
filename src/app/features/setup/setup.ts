import { Component, computed, input } from '@angular/core';
import { plural } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Insurers } from '../insurance/insurers';
import { Prices } from '../manage/prices';
import { Staff } from '../manage/staff';
import { Fleet } from './fleet';
import { Details } from './details';
import { Wards } from './wards';

interface Stop { key: string; name: string; note: string; done: boolean }

/** Setting up is a line to follow, like every other journey here. Each stop fills in once it has what it needs. */
@Component({ selector: 'sc-setup', imports: [UI, Details, Fleet, Insurers, Prices, Staff, Wards], template: `@if (got.data(); as d) {@switch (id()) {
  @case ('details') {<sc-details [d]="d" (goBack)="app.go('setup')" />} @case ('beds') {<sc-wards [d]="d" (goBack)="app.go('setup')" />} @case ('prices') {<sc-prices (goBack)="app.go('setup')" />} @case ('medicines') {<sc-prices [medicines]="true" (goBack)="app.go('setup')" />} @case ('staff') {<sc-staff [back]="true" (goBack)="app.go('setup')" />} @case ('insurers') {<sc-insurers [back]="true" (goBack)="app.go('setup')" />}
  @case ('ambulances') {<sc-fleet (goBack)="app.go('setup')" />}
  @default {<sc-page [heading]="d.ready ? 'Setup' : 'Set up your hospital'" kick="Administrator" [sub]="stops().length + ' parts, ' + filled() + ' filled in'">@if (!d.ready) {<p class="muted">Follow the line. You can stop at any point and come back, and change everything later.</p>}
    <ol>@for (x of stops(); track x.key; let i = $index) {<li [class.done]="x.done" [class.next]="x.key === next()"><button type="button" (click)="app.go('setup/' + x.key)"><span class="stop" aria-hidden="true">@if (x.done) {<sc-icon name="check" [size]="18" />}</span><span class="grow"><b class="lead w6">{{ x.name }}</b><span class="block muted">{{ x.note }}</span></span><sc-icon name="right" [size]="18" /></button></li>}
      <li class="door"><div><sc-tile icon="home" /><div class="stack tight grow"><b class="lead w6">{{ d.ready ? 'Your hospital is open' : 'Open the doors' }}</b>@if (d.ready) {<p class="muted">Patients can book on the website and the app.</p>} @else {<button [sc]="next() && next() !== 'insurers' ? 'plain' : 'line'" [busy]="do.busy()" (click)="finish()">Open for patients</button>}</div></div></li></ol>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (d.ready && next()) {<p class="muted">Some stops are still empty. That is fine if you do not need them.</p>}</sc-page>}
  }} @else {<sc-page heading="Setup"><sc-loading [error]="got.error()" /></sc-page>}`,
  styles: `@media (min-width: 900px) { ol { background: #fff; border-radius: var(--round); padding: 24px 24px 0; } } li { position: relative; } li::before { content: ''; position: absolute; inset-inline-start: 15px; top: 42px; bottom: -26px; width: 6px; margin-inline-start: 2px; background: var(--hair); } li.done::before { background: var(--mint); } li.door::before { display: none; }
    button:not(.btn), .door > div { position: relative; display: flex; align-items: center; gap: 16px; width: 100%; min-height: 84px; text-align: start; } .stop { flex: none; width: 32px; height: 32px; margin-inline-start: 4px; border-radius: 50%; background: #fff; border: 4px solid var(--hair); display: grid; place-items: center; } .next .stop { border-color: var(--brand); } .done .stop { background: var(--brand); border: 0; color: #fff; } .door > div { min-height: 96px; } .done .stop sc-icon { color: #fff; } .door sc-tile { margin-inline-start: -3px; } .lead { display: block; }` })
export class Setup extends View {
  readonly id = input<string>(); protected readonly got = load('setup.get'); protected readonly do = doer();
  protected readonly stops = computed<Stop[]>(() => {
    const d = this.got.data(); if (!d) return []; const n = d.counts, on = (p: string) => d.parts.includes(p), stop = (key: string, name: string, note: string, done: boolean): Stop => ({ key, name, note, done });
    return [
      stop('details', 'Hospital details', d.saved ? `${d.name}. ${d.departments.length ? plural(d.departments.length, 'department') : 'No departments yet'}` : 'Name, size, departments and what you offer', d.saved),
      ...(on('wards') ? [stop('beds', 'Wards and beds', n.beds ? `${plural(n.beds, 'bed')} in ${plural(d.wards.length, 'ward')}` : 'Add your wards, room types and daily rates', n.beds > 0)] : []),
      stop('prices', 'Services and prices', n.services ? plural(n.services, 'service') : 'Paste your price list from a spreadsheet', n.services > 0),
      stop('medicines', 'Medicines', n.medicines ? plural(n.medicines, 'medicine') : 'The list doctors choose from', n.medicines > 0),
      stop('staff', 'Staff', n.doctors ? `${plural(n.doctors, 'doctor')}, ${n.staff} people in all` : 'Add at least one doctor. Everyone signs in with their own number', n.doctors > 0),
      ...(on('ambulance') ? [stop('ambulances', 'Ambulances', n.ambulances ? `${plural(n.ambulances, 'ambulance')}. Prices and place` : 'Your ambulances, what a trip costs and where you are', n.ambulances > 0)] : []),
      ...(on('insurance') ? [stop('insurers', 'Insurers', d.insurers ? plural(d.insurers, 'company', 'companies') : 'Companies you take cashless patients from', d.insurers > 0)] : []),
    ];
  });
  protected readonly filled = computed(() => this.stops().filter(x => x.done).length);
  protected readonly next = computed(() => this.stops().find(x => !x.done)?.key);
  protected async finish() { if (await this.do.run('setup.finish', {}, 'Your hospital is open')) void this.app.reloadInfo(); }
}
