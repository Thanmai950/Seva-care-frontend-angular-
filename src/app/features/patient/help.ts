import { Component } from '@angular/core';
import type { Word } from '@server/words';
import { doer, load } from '../../core/load';
import { UI, View, type IconName } from '../../ui';
import { HelpState } from './help-state';

/** One press calls the right person to the right bed. */
@Component({ selector: 'sc-help', imports: [UI, HelpState], template: `<sc-page [heading]="t('help')" [kick]="app.info()?.hospital" [sub]="t('helpSub')">@if (got.data(); as d) {
  @if (!d.visit) {<sc-empty icon="help">Once you are checked in, you can call for a nurse, water, cleaning and more from here</sc-empty>} @else {
    <button type="button" class="sos row" [disabled]="do.busy()" (click)="ask('emergency')"><sc-icon name="alert" [size]="24" /><span class="lead w6">{{ t('emergency') }}</span></button>
    @if (d.tasks.length) {<div class="list">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</div>}
    <sc-section [heading]="t('helpTitle')"><div class="kinds">@for (k of kinds; track k[0]) {<button type="button" class="kind" [disabled]="do.busy()" (click)="ask(k[0])"><sc-tile [icon]="k[1]" [lit]="$first" /><span class="w5 grow">{{ t(k[0]) }}</span><span class="pill" aria-hidden="true">{{ t('askNow') }}</span></button>}</div></sc-section>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}}
    @if (app.info()?.phone; as p) {<a class="btn line full" [href]="'tel:' + p"><sc-icon name="phone" [size]="20" />{{ t('callDesk') }}</a>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `.sos { background: var(--coral); color: #3d1206; border-radius: var(--row); padding: 14px 20px; min-height: 60px; justify-content: center; } .sos sc-icon { color: inherit; } .kinds { display: grid; gap: 8px; } .kind { --well: #fff; min-height: 68px; background: var(--floor); border-radius: var(--row); padding: 12px 16px; display: flex; align-items: center; gap: 14px; } .pill { background: var(--brand); color: #fff; border-radius: 16px; padding: 5px 14px; font-size: 13px; font-weight: 600; } @media (hover: hover) { .kind:hover { background: var(--deep); } } @media (min-width: 900px) { .kinds { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); } } @media (min-width: 640px) and (max-width: 899px) { .kinds { grid-template-columns: 1fr 1fr; } }` })
export class Help extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer();
  protected readonly kinds: [Word, IconName][] = [['nurse', 'bell'], ['pain', 'pain'], ['water', 'water'], ['food', 'food'], ['cleaning', 'clean'], ['linen', 'linen'], ['wheelchair', 'wheelchair'], ['billing', 'bill'], ['insurance', 'shield']];
  protected ask(kind: Word) { this.do.run('help.ask', { patientId: this.pid()!, kind }, undefined, kind); }
}
