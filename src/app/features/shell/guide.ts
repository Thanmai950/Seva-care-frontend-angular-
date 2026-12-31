import { Component, computed, output } from '@angular/core';
import { guideFor } from '../../core/guide';
import { UI, View } from '../../ui';

@Component({ selector: 'sc-guide', imports: [UI], template: `<sc-sheet [heading]="t('howItWorks')" (closed)="closed.emit()">
  <ol class="guide">@for (x of lines(); track x) {<li><b>{{ $index + 1 }}</b><p>{{ x }}</p></li>}</ol><button sc [full]="true" (click)="closed.emit()">{{ t('gotIt') }}</button></sc-sheet>`,
  styles: `.guide { display: flex; flex-direction: column; gap: 8px; } li { display: flex; align-items: center; gap: 14px; background: var(--floor); border-radius: var(--row); padding: 14px 16px; } b { flex: none; width: 36px; height: 36px; border-radius: 50%; background: var(--mint); color: var(--brand); display: grid; place-items: center; }` })
export class Guide extends View { readonly closed = output<void>(); protected readonly lines = computed(() => { const h = this.app.hat(); return h ? guideFor(h, this.t) : []; }); }

/** Offered once for each kind of person on each device, and always there in the account menu. */
@Component({ selector: 'sc-first-time', imports: [UI], template: `@if (key() && !app.seenGuide().includes(key()!)) {<div class="strip row hello"><sc-icon name="question" [size]="20" /><p class="w5 grow">{{ t('newHere') }}</p><button sc="quiet" (click)="app.hideGuide(key()!); open.emit()">{{ t('showMe') }}</button><button class="icon" type="button" [attr.aria-label]="t('gotIt')" (click)="app.hideGuide(key()!)"><sc-icon name="close" /></button></div>}` })
export class FirstTime extends View { readonly open = output<void>(); protected readonly key = computed(() => { const h = this.app.hat(); return h && (h.role ?? h.type); }); }
