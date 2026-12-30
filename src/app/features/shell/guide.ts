import { Component, computed, output } from '@angular/core';
import { guideFor } from '../../core/guide';
import { UI, View } from '../../ui';

@Component({ selector: 'sc-guide', imports: [UI], template: `<sc-sheet [heading]="t('howItWorks')" (closed)="closed.emit()">
  <ol class="guide">@for (x of lines(); track x) {<li><b>{{ $index + 1 }}</b><p>{{ x }}</p></li>}</ol><button sc [full]="true" (click)="closed.emit()">{{ t('gotIt') }}</button></sc-sheet>`,
  styles: `li { position: relative; padding: 2px 0 24px 44px; } li::before { content: ''; position: absolute; left: 10px; top: 14px; bottom: -14px; width: 8px; background: var(--sun); } li:last-child::before { display: none; } b { position: absolute; left: 0; top: 0; width: 28px; height: 28px; border-radius: 50%; background: var(--sun); display: grid; place-items: center; font-size: var(--small); } li:last-child b { background: var(--brand); color: #fff; }` })
export class Guide extends View { readonly closed = output<void>(); protected readonly lines = computed(() => { const h = this.app.hat(); return h ? guideFor(h, this.t) : []; }); }

/** Offered once for each kind of person on each device, and always there in the account menu. */
@Component({ selector: 'sc-first-time', imports: [UI], template: `@if (key() && !app.seenGuide().includes(key()!)) {<div class="strip row hello"><sc-icon name="question" [size]="20" /><p class="w5 grow">{{ t('newHere') }}</p><button sc="quiet" (click)="app.hideGuide(key()!); open.emit()">{{ t('showMe') }}</button><button class="icon" type="button" [attr.aria-label]="t('gotIt')" (click)="app.hideGuide(key()!)"><sc-icon name="close" /></button></div>}` })
export class FirstTime extends View { readonly open = output<void>(); protected readonly key = computed(() => { const h = this.app.hat(); return h && (h.role ?? h.type); }); }
