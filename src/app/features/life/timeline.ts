import { Component, computed, input, output, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { UI, View, type IconName } from '../../ui';

type Item = Out<'life.list'>['items'][number];
const LOOK: Record<string, [IconName, string]> = { birth: ['family', '#0A7FA3'], vaccine: ['shield', '#0B8457'], visit: ['doctor', '#1657E8'], stay: ['bed', '#3B4F86'], operation: ['theatre', '#D85A06'], test: ['lab', '#7A4DE8'], medicine: ['pill', '#D0306A'], paper: ['file', '#A86A00'] };
const SETS: [string, string[]][] = [['everything', []], ['visitsWord', ['visit', 'stay', 'operation']], ['tests', ['test']], ['vaccines', ['vaccine', 'birth']], ['medicines', ['medicine']], ['papersWord', ['paper']]];

/** A life in order, newest first, with the hospital named on every line. */
@Component({ selector: 'sc-timeline', imports: [UI], host: { class: 'stack' }, template: `
  <div class="chips" role="radiogroup" [attr.aria-label]="t('lifeTitle')">@for (s of sets(); track s[0]) {<button type="button" role="radio" class="chip" [attr.aria-checked]="s[0] === set()" (click)="set.set(s[0])">{{ word(s[0]) }}</button>}</div>
  @for (y of years(); track y.year) {<section><h3 class="year">{{ y.year }}</h3><ol>@for (x of y.list; track x.id) {<li><span class="spot" aria-hidden="true" [style.background]="look[x.kind][1]"><sc-icon class="white" [name]="look[x.kind][0]" [size]="20" /></span>
    <div class="what"><p class="w6">{{ x.title }}</p>@if (x.detail) {<p class="detail">{{ x.detail }}</p>}<p class="small muted">{{ join(word('k_' + x.kind), fullDate(x.day), x.doctor) }}</p><p class="small place" [class.here]="x.here"><sc-icon name="home" [size]="14" />{{ x.place }}</p>
      @if (x.flagged) {<sc-tag tone="warn" icon="alert">Outside usual range</sc-tag>}@if (x.sentBy) {<sc-tag tone="good" icon="check">{{ t('sentBy') }}</sc-tag>}
      @if (x.photoId || (edit() && !x.here)) {<div class="row tight">@if (x.photoId) {<button sc="quiet" icon="camera" [attr.aria-label]="'View ' + x.title" (click)="photo.emit(x.photoId)">View</button>}@if (edit() && !x.here) {<sc-sure kind="quiet" label="Remove" [a11y]="'Remove ' + x.title" sure="Yes, remove it" (done)="remove.emit(x.id)" />}</div>}</div></li>}</ol></section>} @empty {<sc-empty icon="file">{{ t('noRecords') }}</sc-empty>}`,
  styles: `.year { font-size: var(--lead); padding: 8px 0 12px; color: var(--brand-dark); } ol { display: flex; flex-direction: column; } li { position: relative; display: flex; gap: 14px; padding-bottom: 16px; } li::before { content: ''; position: absolute; left: 20px; top: 0; bottom: 0; width: 3px; background: #c9d9fb; } li:last-child::before { bottom: auto; height: 24px; }
    .spot { position: relative; width: 43px; height: 43px; border-radius: 50%; display: grid; place-items: center; flex: none; box-shadow: 0 0 0 4px #fff; } .what { flex: 1; min-width: 0; background: var(--floor); border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; gap: 3px; } .detail { line-height: 1.45; } .place { display: flex; align-items: center; gap: 5px; font-weight: 600; color: var(--ink2); } .place.here { color: var(--brand-dark); } .place sc-icon { color: inherit; }` })
export class Timeline extends View {
  readonly items = input.required<Item[]>(); readonly edit = input(false); readonly photo = output<string>(); readonly remove = output<string>();
  protected readonly look = LOOK; protected readonly set = signal('everything');
  protected readonly sets = computed(() => SETS.filter(([, k]) => !k.length || this.items().some(x => k.includes(x.kind))));
  protected readonly years = computed(() => {
    const kinds = SETS.find(s => s[0] === this.set())![1], out: { year: string; list: Item[] }[] = [];
    for (const x of this.items()) if (!kinds.length || kinds.includes(x.kind)) { const year = x.day.slice(0, 4), last = out.at(-1); if (last?.year === year) last.list.push(x); else out.push({ year, list: [x] }); }
    return out;
  });
}
