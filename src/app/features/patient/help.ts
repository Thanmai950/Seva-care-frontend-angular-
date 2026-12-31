import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Word } from '@server/words';
import { doer, load } from '../../core/load';
import { UI, View, type IconName } from '../../ui';
import { HelpState } from './help-state';

/** One press calls the right person to the right bed. */
@Component({ selector: 'sc-help', imports: [UI, HelpState, RouterLink], template: `<sc-page [heading]="t('help')" [sub]="t('helpSub')">@if (got.data(); as d) {
  <div class="columns"><div class="stack loose">
    <div class="ticket stack">@if (d.visit) {<button type="button" class="sos row" [disabled]="do.busy()" (click)="ask('emergency')"><sc-icon name="alert" [size]="24" /><span class="lead w6">{{ t('emergency') }}</span></button>} @else {<p class="lead w6">{{ app.info()?.hospital }}</p>}
      @if (app.info()?.phone; as p) {<a class="btn main full" [href]="'tel:' + p"><sc-icon name="phone" [size]="20" />{{ t('callDesk') }}</a>}</div>
    <a class="card row out" routerLink="/emergency"><sc-tile icon="ambulance" [red]="true" /><span class="grow"><span class="w6 block">{{ t('ambulance') }}</span><span class="small muted block">{{ t('sosSub') }}</span></span><sc-icon name="right" [size]="18" /></a>
    @if (d.tasks.length) {<div class="card list">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</div>}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    @if (d.visit) {<section class="stack mid"><h2 class="lead">{{ t('helpTitle') }}</h2><div class="kinds">@for (k of kinds; track k[0]) {<button type="button" class="kind" [disabled]="do.busy()" (click)="ask(k[0])"><sc-tile [icon]="k[1]" /><span class="w6">{{ t(k[0]) }}</span></button>}</div></section>} @else {<sc-notice tone="plain" icon="help">Once you are checked in, you can call for a nurse, water, cleaning and more from here</sc-notice>}
  </div>
  <sc-section [heading]="t('questions')"><div class="faq">@for (q of asks; track q[0]) {<details><summary><span class="w6 grow">{{ t(q[0]) }}</span><sc-icon name="right" [size]="18" /></summary><p class="muted">{{ t(q[1]) }}</p></details>}</div></sc-section></div>
  } @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `.out { display: flex; } .block { display: block; } .sos { background: #ffdad2; color: var(--bad); border-radius: 28px; padding: 14px 20px; min-height: 56px; justify-content: center; width: 100%; } .sos sc-icon { color: inherit; } .kinds { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); } .kind { background: #fff; border-radius: 20px; padding: 16px; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 14px; min-height: 112px; box-shadow: var(--lift); } @media (hover: hover) { .kind:hover { box-shadow: var(--lift-more); } }
    details + details { border-top: 1px solid var(--hair); } summary { display: flex; align-items: center; gap: 12px; min-height: 52px; cursor: pointer; list-style: none; } summary::-webkit-details-marker { display: none; } summary sc-icon { transition: transform .15s; } [open] summary sc-icon { transform: rotate(90deg); } details p { padding: 0 24px 16px 0; }` })
export class Help extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer();
  protected readonly kinds: [Word, IconName][] = [['nurse', 'bell'], ['pain', 'pain'], ['water', 'water'], ['food', 'food'], ['cleaning', 'clean'], ['linen', 'linen'], ['wheelchair', 'wheelchair'], ['billing', 'bill'], ['insurance', 'shield']];
  protected readonly asks: [Word, Word][] = [['q_token', 'a_token'], ['q_report', 'a_report'], ['q_insurance', 'a_insurance']];
  protected ask(kind: Word) { this.do.run('help.ask', { patientId: this.pid()!, kind }, undefined, kind); }
}
