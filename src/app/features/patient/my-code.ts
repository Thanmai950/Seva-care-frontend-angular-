import { Component, output } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

/** The patient's hospital number, large enough for a desk to scan or read. */
@Component({ selector: 'sc-my-code', imports: [UI], template: `<sc-sheet [heading]="t('showCode')" (closed)="closed.emit()">@if (got.data(); as d) {<div class="stack code"><sc-qr [text]="d.patient.uhid" [size]="220" /><div><p class="title w6">{{ d.patient.name }}</p><p class="lead num">{{ d.patient.uhid }}</p></div><p class="muted">{{ t('myCodeHint') }}</p></div>} @else {<sc-loading [error]="got.error()" />}</sc-sheet>`, styles: `.code { align-items: center; text-align: center; letter-spacing: normal; padding: 8px 0 12px; } p.muted { max-width: 320px; }` })
export class MyCode extends View { readonly closed = output<void>(); protected readonly got = load('home', this.ofPatient); }
