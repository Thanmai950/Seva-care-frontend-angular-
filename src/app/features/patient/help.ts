import { Component } from '@angular/core';
import type { Word } from '@server/words';
import { doer, load } from '../../core/load';
import { UI, View, type IconName } from '../../ui';
import { HelpState } from './help-state';

/** One press calls the right person to the right bed. */
@Component({ selector: 'sc-help', imports: [UI, HelpState], template: `<sc-page [heading]="t('helpTitle')" [narrow]="true">@if (got.data(); as d) {
  @if (!d.visit) {<sc-empty icon="help">Once you are checked in, you can call for a nurse, water, cleaning and more from here</sc-empty>} @else {
    <button type="button" class="sos row" [disabled]="do.busy()" (click)="ask('emergency')"><sc-icon name="alert" [size]="28" class="white" /><span class="title w6">{{ t('emergency') }}</span></button>
    <div class="kinds">@for (k of kinds; track k[0]) {<button type="button" class="panel stack tight" [disabled]="do.busy()" (click)="ask(k[0])"><sc-icon [name]="k[1]" [size]="26" class="plum" /><span class="w5">{{ t(k[0]) }}</span></button>}</div>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (d.tasks.length) {<div class="card">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</div>}}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `.sos { background: var(--bad); color: #fff; border-radius: 14px; padding: 20px; } .kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; } .kinds button { min-height: 92px; } @media (hover: hover) { .kinds button:hover { background: var(--hair); } }` })
export class Help extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer();
  protected readonly kinds: [Word, IconName][] = [['nurse', 'bell'], ['pain', 'pain'], ['water', 'water'], ['food', 'food'], ['cleaning', 'clean'], ['linen', 'linen'], ['wheelchair', 'wheelchair'], ['billing', 'bill'], ['insurance', 'shield']];
  protected ask(kind: Word) { this.do.run('help.ask', { patientId: this.pid()!, kind }, undefined, kind); }
}
