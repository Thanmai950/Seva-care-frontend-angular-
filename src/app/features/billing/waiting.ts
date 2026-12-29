import { Component, computed, input } from '@angular/core';
import type { Row } from '@server/schema';
import { stepWord, UI, View } from '../../ui';

/** Who a patient is waiting for, in one short line for each. */
@Component({ selector: 'sc-waiting', imports: [UI], template: `@for (x of list(); track x.id) {<span class="row tight wrap"><span class="row tight what"><sc-dot [little]="true" [who]="x.holder" /><span class="small">{{ word(stepWord(x.key)) }}{{ x.holder === 'insurer' ? ', with the insurer' : x.holder === 'insurance' ? ', with us' : '' }}</span></span>@if (x.limit) {<sc-wait [from]="x.since" [limit]="x.limit" />}</span>}`, styles: `:host { display: block; }` })
export class Waiting extends View { readonly for = input.required<Row[]>(); protected readonly list = computed(() => this.for().filter(x => x.key !== 'care')); protected readonly stepWord = stepWord; }
