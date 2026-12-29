import { Component, input, output } from '@angular/core';
import { Icon } from './basics';

/** Moves back and forward through days, weeks or months. */
@Component({ selector: 'sc-stepper', imports: [Icon], host: { class: 'row tight' }, template: `<button class="icon" type="button" [attr.aria-label]="unit() + ' before'" (click)="move.emit(-1)"><sc-icon name="back" /></button><p class="w5 num">{{ label() }}</p><button class="icon ahead" type="button" [disabled]="last()" [style.visibility]="last() ? 'hidden' : null" [attr.aria-label]="unit() + ' after'" (click)="move.emit(1)"><sc-icon name="back" /></button>`, styles: `.ahead sc-icon { transform: scaleX(-1); }` })
export class Stepper { readonly unit = input.required<string>(); readonly label = input.required<string>(); readonly last = input(false); readonly move = output<number>(); }
