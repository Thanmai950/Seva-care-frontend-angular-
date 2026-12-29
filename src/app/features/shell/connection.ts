import { Component, computed, signal } from '@angular/core';
import { readingsLine } from '../../core/format';
import { UI, View } from '../../ui';

const WORK: Record<string, string> = { 'vitals.add': 'Readings', 'note.add': 'Note', 'dose.give': 'Dose given', 'task.done': 'Task done' };
/** Says plainly when the screen is old, and what is still waiting to be sent. */
@Component({ selector: 'sc-connection', imports: [UI], template: `
  @if (app.offline() || app.waiting().length) {<div class="strip row" [class.warn]="!failed()" [class.bad]="failed()" role="alert"><sc-icon [name]="app.offline() ? 'offline' : 'alert'" [size]="20" />
    <div class="grow"><p class="w5">{{ app.offline() ? t('offlineAt', { x: clockTime(app.offline()!) }) : failed() ? t('notSent', { x: failed() }) : t('sending') }}</p>@if (app.offline() && app.waiting().length) {<p class="small">{{ t('toSend', { x: app.waiting().length }) }}</p>}</div>
    @if (app.waiting().length) {<button sc="quiet" (click)="open.set(true)">{{ t('see') }}</button>} @else {<button sc="quiet" (click)="app.refresh()">{{ t('tryAgain') }}</button>}</div>}
  @if (open()) {<sc-sheet [heading]="t('savedHere')" (closed)="open.set(false)">@for (x of app.waiting(); track x.id) {<div class="stack tight"><div class="row between"><p class="w6">{{ work(x.name) }}</p><p class="small muted">{{ clockTime(x.at) }}</p></div>@if (x.input.text) {<p>{{ x.input.text }}</p>}@if (x.name === 'vitals.add') {<p>{{ readings(x.input) }}</p>}
    @if (x.failed) {<sc-notice>{{ x.failed }}</sc-notice><sc-sure kind="plain" label="Remove from this list" sure="Yes, remove it" (done)="app.dismiss(x.id)" />} @else {<p class="small muted">Waiting for the internet</p>}</div>}</sc-sheet>}` })
export class Connection extends View { protected readonly open = signal(false); protected readonly failed = computed(() => this.app.waiting().filter(x => x.failed).length); protected readonly readings = readingsLine; protected readonly work = (n: string) => WORK[n] ?? n; }
