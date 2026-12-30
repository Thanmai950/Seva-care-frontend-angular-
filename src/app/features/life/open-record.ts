import { Component, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';
import { Timeline } from './timeline';

/** For a doctor at any other hospital: the patient's code opens their record, and the patient sees who looked. */
@Component({ selector: 'sc-open-record', imports: [UI, Timeline], template: `<main class="open"><sc-page heading="Patient record" [narrow]="true" [deep]="true" kick="Access & security" sub="Open a shared record with the 10-letter code from the patient. No sign-in needed." [back]="true" (goBack)="app.go('')">
  @if (got(); as d) {
    <div class="card stack mid"><div class="row"><sc-face [name]="d.patient.name" [size]="58" /><div class="grow"><h2 class="lead w6">{{ d.patient.name }}</h2><p class="muted small">{{ join(d.patient.sex, d.patient.dob && age(d.patient.dob) + ' years', d.patient.blood && 'blood group ' + d.patient.blood) }}</p></div></div>
      @if (d.patient.allergies.length) {<sc-notice>Allergic to {{ d.patient.allergies.join(', ') }}</sc-notice>}<p class="small muted">Shared by the patient through {{ d.hospital }}. {{ t('canSee', { x: dayTime(d.until) }) }}</p></div>
    <div class="card"><sc-timeline [items]="d.items" /></div><button sc="plain" (click)="close()">Close this record</button>
  } @else {<form class="card stack" (submit)="$event.preventDefault(); open()"><div class="row top"><sc-tile icon="lock" /><p class="grow">The patient makes a code in their app and gives it to you. They choose how long it works, and they can see that you opened it.</p></div>
    <sc-field label="Code from the patient" [(value)]="code" [upper]="true" [max]="13" /><sc-field label="Your name and hospital" [(value)]="by" [max]="80" hint="The patient will see this" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc type="submit" [full]="true" [off]="!code().trim() || !by().trim()" [busy]="do.busy()">Open the record</button></form>}</sc-page></main>`, styles: `main { min-height: 100dvh; } sc-page { margin: 0 auto; } .card { display: flex; }` })
export class OpenRecord extends View {
  constructor() { super(); const s = history.state; if (s?.code && s?.by) { this.code.set(s.code); this.by.set(s.by); history.replaceState({}, ''); void this.open(); } }
  protected readonly do = doer(); protected readonly code = signal(''); protected readonly by = signal(''); protected readonly got = signal<Out<'life.open'> | null>(null);
  protected async open() { const r = await this.do.run('life.open', { code: this.code(), by: this.by() }); if (r) this.got.set(r); }
  protected close() { this.got.set(null); this.code.set(''); }
}
