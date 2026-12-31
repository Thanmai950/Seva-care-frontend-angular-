import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Session } from '../core/session';
import { initials } from '@server/initials';
import { icons, type IconName } from './icons';
import { View } from './view';

@Component({ selector: 'sc-icon', template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" aria-hidden="true">@for (d of paths(); track d) {<path [attr.d]="d" />}</svg>` })
export class Icon { readonly name = input.required<IconName>(); readonly size = input(22); protected readonly paths = computed<readonly string[]>(() => icons[this.name()]); }

/** `<button sc>` is the main button: green in a row, lime when it is full width. Others: `line` for the one next step in lime, `plain`, `quiet`, `danger`. */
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

@Component({ selector: 'sc-dot', imports: [Icon], host: { class: 'dot', '[class.little]': 'little()', 'aria-hidden': 'true' }, template: `<sc-icon [name]="icon()" [size]="little() ? 13 : 22" />` })
export class Dot { readonly who = input.required<string>(); readonly little = input(false); protected readonly icon = computed(() => DEPT[this.who()] ?? 'staff'); }

/** A person's initials in a circle. */
@Component({ selector: 'sc-face', host: { class: 'face', 'aria-hidden': 'true', '[class.lit]': 'lit()', '[style.width.px]': 'size()', '[style.height.px]': 'size()', '[style.fontSize.px]': 'size() * .36' }, template: `{{ letters() }}` })
export class Face { readonly name = input.required<string>(); readonly size = input(42); readonly lit = input(false); protected readonly letters = computed(() => initials(this.name())); }

/** An icon in a circle. */
@Component({ selector: 'sc-tile', imports: [Icon], host: { class: 'tile', 'aria-hidden': 'true', '[class.lit]': 'lit()' }, template: `<sc-icon [name]="icon()" [size]="21" />` })
export class Tile { readonly icon = input.required<IconName>(); readonly lit = input(false); }
const DEPT: Record<string, IconName> = { doctor: 'doctor', nurse: 'care', lab: 'lab', imaging: 'scan', pharmacy: 'pill', billing: 'bill', insurance: 'shield', insurer: 'shield', support: 'help', family: 'family', reception: 'staff', admin: 'setup', chairman: 'chart', board: 'vote' };

/** The shield and cross on lime. */
@Component({ selector: 'sc-mark', host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' }, template: `<svg [attr.width]="size() * .56" [attr.height]="size() * .56" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 4 5.6v6.1c0 4.9 3.3 8.4 8 9.8 4.7-1.4 8-4.9 8-9.8V5.6Z" stroke="#073B3A" stroke-width="2.4" fill="none" stroke-linejoin="round" /><path d="M12 8v7M8.5 11.5h7" stroke="#073B3A" stroke-width="2.4" stroke-linecap="round" /></svg>`, styles: `:host { display: inline-grid; place-items: center; border-radius: 50%; background: var(--sun); flex: none; }` })
export class Mark { readonly size = input(44); }

/** The two circles behind every green head, and the heartbeat on the first screens. */
@Component({ selector: 'svg[sc-rings]', host: { viewBox: '0 0 260 270', 'aria-hidden': 'true' }, template: `<svg:circle cx="200" cy="80" r="150" fill="none" stroke="#114E4D" stroke-width="2" /><svg:circle cx="200" cy="80" r="70" fill="#114E4D" />` })
export class Rings {}

/** How long something has waited, and whether that is too long. */
@Component({ selector: 'sc-wait', imports: [Tag], template: `<sc-tag [tone]="late() ? 'bad' : 'plain'" [icon]="late() ? 'alert' : 'clock'">{{ late() ? t('late', { x: span(min() - limit()!) }) : span(min()) }}</sc-tag>` })
export class Wait extends View { readonly from = input.required<number>(); readonly limit = input<number | null>(null); protected readonly min = computed(() => this.since(this.from())); protected readonly late = computed(() => !!this.limit() && this.min() > this.limit()!); }

/** The green head with the one number or name that matters, and the white sheet that lies over it. `deep` keeps the head green on a big screen too. */
@Component({ selector: 'sc-page', imports: [Icon, Rings, Tag], host: { class: 'page', '[class.narrow]': 'narrow()' }, template: `
  <header class="head" [class.deep]="deep()"><svg sc-rings class="rings"></svg>
    @if (heading()) {<div class="row said">@if (back()) {<button class="icon" type="button" aria-label="Back" (click)="goBack.emit()"><sc-icon name="back" /></button>}<div class="grow words">
      @if (big()) {<h1 class="kick">{{ heading() }}</h1><p class="sum" [class.mid]="big()!.length > 5" [class.long]="big()!.length > 9">{{ big() }}</p>} @else {@if (kick()) {<p class="kick">{{ kick() }}</p>}<h1 [class.long]="heading()!.length > 14">{{ heading() }}</h1>}
      @if (sub()) {<p class="sub">{{ sub() }}</p>}</div>@if (side(); as s) {<p class="aside-sum"><b class="num">{{ s[0] }}</b><span>{{ s[1] }}</span></p>}</div>}
    <ng-content select="[hero]" /><div class="acts">@if (alert()) {<sc-tag tone="warn">{{ alert() }}</sc-tag>}<ng-content select="[aside]" /></div></header>
  <div class="leaf"><ng-content /></div>` })
export class Page {
  readonly heading = input<string>(); readonly kick = input<string>(); readonly big = input<string>(); readonly sub = input<string>(); readonly side = input<readonly [string, string] | null>(null); readonly alert = input<string | null | false>(null);
  readonly deep = input(false); readonly narrow = input(false); readonly back = input(false); readonly goBack = output<void>();
}

@Component({ selector: 'sc-section', host: { class: 'section' }, template: `<div class="row between"><h2 class="lead w6">{{ heading() }}</h2><ng-content select="[aside]" /></div><ng-content />` })
export class Section { readonly heading = input.required<string>(); }
