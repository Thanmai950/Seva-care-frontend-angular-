import { Component, input } from '@angular/core';
import { UI, View } from '../../ui';

/** One request for help and how far it has come. */
@Component({ selector: 'sc-help-state', imports: [UI], host: { class: 'row' }, template: `<sc-dot [who]="task().role" /><div class="grow"><p class="w5">{{ word(task().kind) }}</p><p class="small muted" aria-live="polite">{{ t(task().status === 'open' ? 'asked' : task().status === 'taken' ? 'coming' : 'finished') }}</p></div><p class="small muted num">{{ clockTime(task().done_at ?? task().taken_at ?? task().created_at) }}</p>`, styles: `:host { min-height: 48px; }` })
export class HelpState extends View { readonly task = input.required<any>(); }
