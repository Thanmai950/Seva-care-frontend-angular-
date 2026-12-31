import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { Icon } from './basics';

/** A panel for one job. Slides up on a phone, sits in the centre on bigger screens. Show it with `@if`. */
@Component({ selector: 'sc-sheet', imports: [Icon], template: `<dialog #box [class.wide]="wide()" [attr.aria-label]="heading()" (cancel)="$event.preventDefault(); closed.emit()" (mousedown)="$event.target === box && closed.emit()"><div class="sheet"><header class="row between"><h2 class="lead w6 grow">{{ heading() }}</h2><button class="icon" type="button" aria-label="Close" (click)="closed.emit()"><sc-icon name="close" /></button></header><div class="body stack"><ng-content /></div></div></dialog>` })
export class Sheet {
  readonly heading = input.required<string>(); readonly wide = input(false); readonly closed = output<void>();
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');
  constructor() {
    const before = document.activeElement as HTMLElement | null;
    afterNextRender(() => { const d = this.box().nativeElement; if (!d.open) d.showModal(); });
    inject(DestroyRef).onDestroy(() => { this.box().nativeElement.close(); if (before?.isConnected) before.focus(); });
  }
}
