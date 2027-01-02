import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { load } from '../core/load';
import { Button, Loading } from './basics';
import { Sheet } from './sheet';

/** Shows a paper as it will print. The browser's print window can also save it as a PDF. */
@Component({ selector: 'sc-printer', imports: [Button], template: `<iframe #frame sandbox="allow-same-origin allow-modals" [attr.title]="heading()" [srcdoc]="safe()"></iframe><button sc icon="print" [full]="true" (click)="print()">Print or save as PDF</button>`, host: { class: 'stack' } })
export class Printer {
  readonly heading = input.required<string>(); readonly html = input.required<string>();
  private readonly clean = inject(DomSanitizer); private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  // The server escapes every value it puts on a page, and the server's security policy lets no script run in it. The sandbox stops scripts, forms and links as well.
  protected readonly safe = computed(() => this.clean.bypassSecurityTrustHtml(this.html()));
  protected print() { const w = this.frame().nativeElement.contentWindow; w?.focus(); w?.print(); }
}
@Component({ selector: 'sc-paper-view', imports: [Loading, Printer], template: `@if (got.data(); as p) {<sc-printer [heading]="p.title" [html]="p.html" />} @else {<sc-loading [error]="got.error()" />}` })
class PaperView { readonly visitId = input.required<string>(); readonly kind = input.required<'bill' | 'doctor' | 'reports'>(); protected readonly got = load('paper.page', () => ({ visitId: this.visitId(), kind: this.kind() })); }

@Component({ selector: 'sc-paper', imports: [Button, Sheet, PaperView], template: `<button [sc]="look()" icon="print" [attr.aria-label]="a11y() || null" (click)="open.set(true)">{{ label() }}</button>@if (open()) {<sc-sheet [heading]="label()" (closed)="open.set(false)"><sc-paper-view [visitId]="visitId()" [kind]="kind()" /></sc-sheet>}` })
export class Paper { readonly visitId = input.required<string>(); readonly kind = input.required<'bill' | 'doctor' | 'reports'>(); readonly label = input.required<string>(); readonly look = input<'plain' | 'quiet'>('plain'); readonly a11y = input(''); protected readonly open = signal(false); }
