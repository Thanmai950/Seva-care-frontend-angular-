import { Component } from '@angular/core';
import type { Word } from '@server/words';
import { doer, load } from '../../core/load';
import { UI, View, type IconName } from '../../ui';
import { HelpState } from './help-state';

/** One press calls the right person to the right bed. */
@Component({ selector: 'sc-help', imports: [UI, HelpState], template: `<sc-page [heading]="t('helpTitle')" [narrow]="true">@if (got.data(); as d) {
  @if (!d.visit) {<sc-empty icon="help">Once you are checked in, you can call for a nurse, water, cleaning and more from here</sc-empty>} @else {
    <button type="button" class="sos row" [disabled]="do.busy()" (click)="ask('emergency')"><sc-icon name="alert" [size]="28" class="white" /><span class="title w6">{{ t('emergency') }}</span></button>
    <div class="kinds">@for (k of kinds; track k[0]) {<button type="button" class="kind" [disabled]="do.busy()" (click)="ask(k[0])"><sc-tile [icon]="k[1]" [color]="k[2]" [large]="true" /><span class="w5">{{ t(k[0]) }}</span></button>}</div>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (d.tasks.length) {<div class="card">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</div>}}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `.sos { background: var(--bad); color: #fff; border-radius: var(--round); padding: 20px; justify-content: center; box-shadow: var(--lift); } .kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 12px; } .kind { min-height: 124px; background: #fff; border: 2px solid transparent; border-radius: var(--round); box-shadow: var(--lift); padding: 14px 8px; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; line-height: 1.3; } @media (hover: hover) { .kind:hover { border-color: var(--brand); } }` })
export class Help extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer();
  protected readonly kinds: [Word, IconName, string][] = [['nurse', 'bell', '#D0306A'], ['pain', 'pain', '#D42B26'], ['water', 'water', '#0A7FA3'], ['food', 'food', '#A86A00'], ['cleaning', 'clean', '#0B7F8E'], ['linen', 'linen', '#7A4DE8'], ['wheelchair', 'wheelchair', '#3B4F86'], ['billing', 'bill', '#0B8457'], ['insurance', 'shield', '#D85A06']];
  protected ask(kind: Word) { this.do.run('help.ask', { patientId: this.pid()!, kind }, undefined, kind); }
}
