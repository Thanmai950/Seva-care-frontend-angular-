import { Component, computed, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { matches } from '../../core/format';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

const plain = (a: string) => a.replace(/^life/, 'health record').replace(/_/g, ' ').replace(/^./, x => x.toUpperCase());
/** Who opened or changed what. */
@Component({ selector: 'sc-activity', imports: [UI], template: `<sc-page heading="Activity" [narrow]="true"><p class="muted">Who opened or changed what. Entries cannot be edited or deleted in the app.</p><sc-search [(value)]="q" label="Find in activity" hint="A person, an action or a hospital number" /><sc-toggle label="Show sign-ins too" [(value)]="signins" />@if (got.data()) {<div class="list">@for (r of list(); track r.id) {<div><div class="grow"><p class="w5">{{ plain(r.action) }}</p><p class="small muted">{{ join(r.by ?? 'System', r.uhid && 'patient ' + r.uhid, r.detail) }}</p></div><p class="small muted">{{ dayTime(r.at) }}</p></div>}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>` })
export class Activity extends View {
  protected readonly q = signal(''); protected readonly signins = signal(false); protected readonly got = load('audit.list', () => ({ signins: this.signins() })); protected readonly plain = plain;
  protected readonly list = computed<Row[]>(() => (this.got.data() ?? []).filter(r => matches(this.q(), plain(r.action), r.by, r.uhid, r.detail)));
}
