import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Session } from '../core/session';
import { faceOf, initials, tintOf } from '@server/faces';
import { icons, type IconName } from './icons';
import { View } from './view';

@Component({ selector: 'sc-icon', template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" aria-hidden="true">@for (d of paths(); track d) {<path [attr.d]="d" />}</svg>` })
export class Icon { readonly name = input.required<IconName>(); readonly size = input(22); protected readonly paths = computed<readonly string[]>(() => icons[this.name()]); }

/** `<button sc>` is the main button. Others: `line` for the one way forward on plum, `plain`, `quiet`, `danger`. */
@Component({ selector: 'button[sc]', imports: [Icon], host: { '[attr.type]': 'type()', '[class]': '"btn " + (sc() || "main")', '[class.full]': 'full()', '[class.dark]': 'dark()', '[disabled]': 'busy() || off()', '[attr.aria-busy]': 'busy() || null' },
  template: `@if (busy()) {<span class="spin small-spin"></span>} @else if (icon()) {<sc-icon [name]="icon()!" [size]="20" />}<span><ng-content /></span>` })
export class Button { readonly type = input('button'); readonly sc = input<'' | 'main' | 'line' | 'plain' | 'quiet' | 'danger'>(''); readonly icon = input<IconName>(); readonly busy = input<unknown>(false); readonly off = input<unknown>(false); readonly full = input(false); readonly dark = input(false); }

/** For steps that are hard to take back. The first press asks, the second one does it. */
@Component({ selector: 'sc-sure', imports: [Button], host: { '[class.full]': 'full()' }, template: `@if (ask()) {<button sc="danger" [full]="full()" (click)="yes()">{{ sure() }}</button>} @else {<button [sc]="kind()" [icon]="icon()" [full]="full()" [busy]="busy()" [off]="off()" [attr.aria-label]="a11y() || null" (click)="first()">{{ label() }}</button>}` })
export class Sure {
  readonly label = input.required<string>(); readonly sure = input.required<string>(); readonly kind = input<'main' | 'plain' | 'quiet' | 'danger' | 'line'>('main'); readonly icon = input<IconName>(); readonly full = input(false); readonly busy = input<unknown>(false); readonly off = input<unknown>(false); readonly a11y = input('');
  readonly done = output<void>();
  protected readonly ask = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  protected first() { this.ask.set(true); this.timer = setTimeout(() => this.ask.set(false), 6000); }
  protected yes() { clearTimeout(this.timer); this.ask.set(false); this.done.emit(); }
}
export type Tone = 'plain' | 'bad' | 'good' | 'warn';
@Component({ selector: 'sc-tag', imports: [Icon], host: { '[class]': '"tag " + tone()' }, template: `@if (icon()) {<sc-icon [name]="icon()!" [size]="14" />}<span><ng-content /></span>` })
export class Tag { readonly tone = input<Tone>('plain'); readonly icon = input<IconName>(); }

@Component({ selector: 'sc-notice', imports: [Icon], host: { '[class]': '"notice " + tone()', '[attr.role]': 'tone() === "bad" ? "alert" : null' }, template: `<sc-icon [name]="icon()" [size]="20" /><div class="grow"><ng-content /></div>` })
export class Notice { readonly tone = input<Tone>('bad'); readonly icon = input<IconName>('alert'); }

@Component({ selector: 'sc-empty', imports: [Icon], host: { class: 'empty' }, template: `<sc-icon [name]="icon()" [size]="28" /><p><ng-content /></p>` })
export class Empty { readonly icon = input<IconName>('check'); }

@Component({ selector: 'sc-loading', imports: [Button, Notice], host: { class: 'loading' }, template: `@if (error()) {<sc-notice>{{ error() }}</sc-notice><button sc="plain" (click)="session.refresh()">Try again</button>} @else {<span class="spin" role="status" aria-label="Loading"></span>}` })
export class Loading { protected readonly session = inject(Session); readonly error = input<string | null>(null); }

@Component({ selector: 'sc-dot', imports: [Icon], host: { '[class]': '"dot d-" + who()', '[class.little]': 'little()', 'aria-hidden': 'true' }, template: `<sc-icon [name]="icon()" [size]="little() ? 13 : 22" />` })
export class Dot { readonly who = input.required<string>(); readonly little = input(false); protected readonly icon = computed(() => DEPT[this.who()] ?? 'staff'); }

/** A portrait for the sample hospital's invented people, initials for everyone else. */
@Component({ selector: 'sc-face', host: { class: 'face', 'aria-hidden': 'true', '[style.width.px]': 'size()', '[style.height.px]': 'size()', '[style.background]': 'tint()', '[style.fontSize.px]': 'size() * .36' }, template: `@if (shapes(); as s) {<svg [attr.viewBox]="bust() ? '0 0 200 220' : '30 8 140 150'" preserveAspectRatio="xMidYMax meet">@for (x of s; track $index) {<path [attr.d]="x[0]" [attr.fill]="x[1]" [attr.stroke]="x[2] ?? null" [attr.stroke-width]="x[3] ?? null" stroke-linecap="round" />}</svg>} @else {{{ letters() }}}` })
export class Face {
  private readonly session = inject(Session); readonly name = input.required<string>(); readonly size = input(46); readonly bust = input(false); readonly clear = input(false);
  protected readonly shapes = computed(() => (this.session.info()?.demo ? faceOf(this.name()) : null)); protected readonly letters = computed(() => initials(this.name())); protected readonly tint = computed(() => (this.clear() ? 'none' : tintOf(this.name())));
}

/** An icon on its own colour. */
@Component({ selector: 'sc-tile', imports: [Icon], host: { class: 'tile', 'aria-hidden': 'true', '[class.large]': 'large()', '[style.--c]': 'color()' }, template: `<sc-icon [name]="icon()" [size]="large() ? 28 : 23" />` })
export class Tile { readonly icon = input.required<IconName>(); readonly color = input('var(--brand)'); readonly large = input(false); }
const DEPT: Record<string, IconName> = { doctor: 'doctor', nurse: 'care', lab: 'lab', pharmacy: 'pill', billing: 'bill', insurance: 'shield', insurer: 'shield', support: 'help', family: 'family', reception: 'staff', admin: 'setup', chairman: 'chart', board: 'vote' };

@Component({ selector: 'sc-mark', template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 28 28" aria-hidden="true"><path d="M7 26V17L19 9V2" stroke="#FFC531" stroke-width="6" fill="none" stroke-linejoin="round" /></svg>` })
export class Mark { readonly size = input(28); }

/** How long something has waited, and whether that is too long. */
@Component({ selector: 'sc-wait', imports: [Tag], template: `<sc-tag [tone]="late() ? 'bad' : 'plain'" [icon]="late() ? 'alert' : 'clock'">{{ late() ? t('late', { x: span(min() - limit()!) }) : span(min()) }}</sc-tag>` })
export class Wait extends View { readonly from = input.required<number>(); readonly limit = input<number | null>(null); protected readonly min = computed(() => this.since(this.from())); protected readonly late = computed(() => !!this.limit() && this.min() > this.limit()!); }

@Component({ selector: 'sc-page', imports: [Icon], host: { class: 'page', '[class.narrow]': 'narrow()' }, template: `
  @if (heading()) {<header class="row between wrap"><svg class="bow" viewBox="0 0 390 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 27V8Q195 38 390 8V27Z" fill="currentColor" /></svg><div class="row tight">@if (back()) {<button class="icon" type="button" aria-label="Back" (click)="goBack.emit()"><sc-icon name="back" /></button>}<h1 class="title w6">{{ heading() }}</h1></div><div class="row wrap"><ng-content select="[aside]" /></div></header>}
  <ng-content />` })
export class Page { readonly heading = input<string>(); readonly narrow = input(false); readonly back = input(false); readonly goBack = output<void>(); }

@Component({ selector: 'sc-section', host: { class: 'section' }, template: `<div class="row between"><h2 class="lead w6">{{ heading() }}</h2><ng-content select="[aside]" /></div><ng-content />` })
export class Section { readonly heading = input.required<string>(); }
