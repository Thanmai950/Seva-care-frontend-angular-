import { Component, input, output, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { PAPER_OPTIONS, paperList } from './papers';

/** The companies this hospital takes cashless patients from, and the papers each one wants. */
@Component({ selector: 'sc-insurers', imports: [UI], template: `<sc-page heading="Insurers" [narrow]="true" [back]="back()" (goBack)="goBack.emit()"><button sc aside icon="plus" (click)="start({})">Add insurer</button>
  <p class="muted">Companies you take cashless patients from. The front desk picks from this list, and each claim shows which papers are missing.</p>
  @if (got.data(); as list) {@if (list.length) {<div class="list">@for (x of list; track x.id) {<button type="button" (click)="start(x)"><span class="grow"><span class="w6">{{ x.name }}</span><br /><span class="small muted">{{ x.tpa ? 'Through ' + x.tpa + '. ' : '' }}Needs {{ names(x.papers) || 'no papers' }}</span></span><sc-icon name="right" [size]="18" /></button>}</div>} @else {<sc-empty icon="shield">No insurers yet</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (edit(); as x) {<sc-sheet [heading]="x.id ? 'Insurer' : 'Add insurer'" (closed)="edit.set(null)"><sc-field label="Company name" [(value)]="name" /><sc-field label="Claims company (TPA), if any" [(value)]="tpa" /><sc-field label="Portal address (optional)" [(value)]="portal" hint="Where you send cashless requests. Starts with https://" /><sc-field label="Helpline (optional)" keys="tel" [(value)]="phone" /><sc-checks label="Papers" [options]="options" [(value)]="papers" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!name().trim()" [busy]="do.busy()" (click)="save(true)">Save</button>@if (x.id) {<sc-sure kind="danger" [full]="true" label="Remove from list" sure="Yes, remove this company" (done)="save(false)" />}</sc-sheet>}` })
export class Insurers extends View {
  readonly back = input(false); readonly goBack = output<void>(); protected readonly got = load('insurers.list'); protected readonly do = doer(); protected readonly edit = signal<Row | null>(null); protected readonly options = PAPER_OPTIONS; protected readonly names = paperList;
  protected readonly name = signal(''); protected readonly tpa = signal(''); protected readonly portal = signal(''); protected readonly phone = signal(''); protected readonly papers = signal<string[]>([]);
  protected start(x: Row) { this.name.set(x.name ?? ''); this.tpa.set(x.tpa ?? ''); this.portal.set(x.portal ?? ''); this.phone.set(x.phone ?? ''); this.papers.set(x.papers ?? ['insurance_card', 'id_proof']); this.do.error.set(null); this.edit.set(x); }
  protected async save(active: boolean) { const id = this.edit()?.id; if (await this.do.run('insurers.save', { ...(id ? { id } : {}), name: this.name(), tpa: this.tpa(), portal: this.portal(), phone: this.phone(), papers: this.papers() as any, active }, active ? 'Saved' : 'Removed')) this.edit.set(null); }
}
