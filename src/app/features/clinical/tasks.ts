import { Component, computed, output, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { stepWord, UI, View } from '../../ui';

@Component({ selector: 'sc-new-task', imports: [UI], host: { class: 'stack' }, template: `<sc-pick label="What is needed" [(value)]="kind" [options]="[['wheelchair', 'Wheelchair'], ['sample', 'Carry a sample'], ['cleaning', 'Cleaning'], ['linen', 'Bedsheet'], ['escort', 'Move a patient'], ['food', 'Food'], ['water', 'Water']]" /><sc-field label="Where" [(value)]="place" hint="Ward and bed" /><sc-field label="Note (optional)" [(value)]="note" /><sc-toggle label="Urgent" [(value)]="urgent" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!place().trim()" [busy]="do.busy()" (click)="send()">Send</button>` })
class NewTask extends View {
  readonly done = output<void>(); protected readonly do = doer(); protected readonly kind = signal<any>('wheelchair'); protected readonly place = signal(''); protected readonly note = signal(''); protected readonly urgent = signal(false);
  protected async send() { if (await this.do.run('task.create', { kind: this.kind(), place: this.place(), note: this.note(), urgent: this.urgent() }, 'Sent to ward support')) this.done.emit(); }
}

/** Work list for anyone on their feet. Big targets, two presses from new to done. */
@Component({ selector: 'sc-tasks', imports: [UI, NewTask], template: `<sc-page [heading]="t('openTasks')" [big]="'' + (got.data()?.tasks?.length ?? '')" [sub]="t('doneToday', { x: got.data()?.doneToday ?? 0 })" [alert]="rush()">
  @if (canAsk()) {<button sc="plain" aside icon="plus" (click)="create.set(true)">Ask ward support</button>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (got.data()) {<div class="grid jobs">@for (x of list(); track x.id) {<article class="card stack mid" [class.hot]="x.urgent"><div class="row between wrap"><div class="row tight">@if (x.urgent) {<sc-tag tone="bad" icon="alert">{{ t('urgent') }}</sc-tag>}<sc-wait [from]="x.created_at" [limit]="x.limit_min" /></div>@if (x.patient) {<p class="small muted">{{ x.patient }}</p>}</div>
    <div><p class="lead w6">{{ word(x.kind) }}</p><p class="title w6">{{ x.place }}</p>@if (x.note) {<p class="muted">{{ x.kind === 'nudge' ? word(stepWord(x.note)) : x.note }}</p>}</div>
    @if (x.status === 'open') {<button sc [full]="true" [busy]="do.busy() === x.id" (click)="do.run('task.take', { id: x.id }, undefined, x.id)">{{ t('take') }}</button>} @else if (kept(x.id)) {<sc-tag tone="good" icon="check">{{ t('doneLater') }}</sc-tag>} @else if (x.mine) {<button sc="line" icon="check" [full]="true" [busy]="do.busy() === x.id" (click)="do.run('task.done', { id: x.id }, undefined, x.id)">{{ t('done') }}</button>} @else {<p class="muted">{{ x.takenBy }} is on it</p>}</article>}</div>@if (!list().length) {<sc-empty>{{ t('noTasks') }}</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (create()) {<sc-sheet heading="Ask ward support" (closed)="create.set(false)"><sc-new-task (done)="create.set(false)" /></sc-sheet>}`, styles: `.card { display: flex; } .hot { box-shadow: inset 0 0 0 2px var(--coral); } .jobs { --min: 300px; } .jobs .btn { margin-top: auto; }` })
export class Tasks extends View {
  protected readonly got = load('tasks.list'); protected readonly do = doer(); protected readonly create = signal(false); protected readonly stepWord = stepWord;
  protected readonly rush = computed(() => { const n = this.list().filter(x => x.urgent).length; return n ? `${n} ${this.t('urgent')}` : null; });
  protected readonly canAsk = computed(() => ['nurse', 'reception', 'doctor'].includes(this.role() ?? ''));
  protected readonly list = computed(() => [...this.got.data()?.tasks ?? []].sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.urgent) - Number(a.urgent) || a.created_at - b.created_at));
  /** Finished without internet, and still to be sent. */
  protected kept(id: string) { return this.app.waiting().some(w => w.input.id === id && !w.failed); }
}
