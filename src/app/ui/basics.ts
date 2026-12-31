import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Session } from '../core/session';
import { initials } from '@server/initials';
import { qrPath } from '@server/qr';
import { icons, type IconName } from './icons';
import { View } from './view';

@Component({ selector: 'sc-icon', template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" aria-hidden="true">@for (d of paths(); track d) {<path [attr.d]="d" />}</svg>` })
export class Icon { readonly name = input.required<IconName>(); readonly size = input(22); protected readonly paths = computed<readonly string[]>(() => icons[this.name()]); }

/** `<button sc>` is the main button: emerald. Others: `line` on mint for a second choice that matters, `pay` in dark red for money due, `plain`, `quiet`, `danger`. */
@Component({ selector: 'button[sc]', imports: [Icon], host: { '[attr.type]': 'type()', '[class]': '"btn " + (sc() || "main")', '[class.full]': 'full()', '[class.dark]': 'dark()', '[disabled]': 'busy() || off()', '[attr.aria-busy]': 'busy() || null' },
  template: `@if (busy()) {<span class="spin small-spin"></span>} @else if (icon()) {<sc-icon [name]="icon()!" [size]="20" />}<span><ng-content /></span>` })
export class Button { readonly type = input('button'); readonly sc = input<'' | 'main' | 'line' | 'pay' | 'plain' | 'quiet' | 'danger'>(''); readonly icon = input<IconName>(); readonly busy = input<unknown>(false); readonly off = input<unknown>(false); readonly full = input(false); readonly dark = input(false); }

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
@Component({ selector: 'sc-tile', imports: [Icon], host: { class: 'tile', 'aria-hidden': 'true', '[class.lit]': 'lit()', '[class.red]': 'red()' }, template: `<sc-icon [name]="icon()" [size]="21" />` })
export class Tile { readonly icon = input.required<IconName>(); readonly lit = input(false); readonly red = input(false); }
const DEPT: Record<string, IconName> = { doctor: 'doctor', nurse: 'care', lab: 'lab', imaging: 'scan', pharmacy: 'pill', billing: 'bill', insurance: 'shield', insurer: 'shield', support: 'help', driver: 'ambulance', family: 'family', reception: 'staff', admin: 'setup', chairman: 'chart', board: 'vote' };

/** The hospital cross on an emerald square. */
@Component({ selector: 'sc-mark', host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' }, template: `<svg [attr.width]="size() * .56" [attr.height]="size() * .56" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" stroke="#fff" stroke-width="2" fill="none" /><path d="M12 8v8M8 12h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round" /></svg>`, styles: `:host { display: inline-grid; place-items: center; border-radius: 28%; background: var(--brand); flex: none; }` })
export class Mark { readonly size = input(44); }

/** Two quiet circles inside an emerald card. */
@Component({ selector: 'svg[sc-rings]', host: { viewBox: '0 0 260 270', 'aria-hidden': 'true' }, template: `<svg:circle cx="200" cy="80" r="150" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="2" /><svg:circle cx="200" cy="80" r="80" fill="#fff" fill-opacity=".04" />` })
export class Rings {}

/** How long something has waited, and whether that is too long. */
@Component({ selector: 'sc-wait', imports: [Tag], template: `<sc-tag [tone]="late() ? 'bad' : 'plain'" [icon]="late() ? 'alert' : 'clock'">{{ late() ? t('late', { x: span(min() - limit()!) }) : span(min()) }}</sc-tag>` })
export class Wait extends View { readonly from = input.required<number>(); readonly limit = input<number | null>(null); protected readonly min = computed(() => this.since(this.from())); protected readonly late = computed(() => !!this.limit() && this.min() > this.limit()!); }

/** The page's name and buttons, then its cards. `deep` makes the head one emerald card with the number that matters. */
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

/** One number of the day in a white card. `lit` makes it the emerald one that leads the row. */
@Component({ selector: 'sc-stat', imports: [Tag, Tile], host: { class: 'stat', '[class.lit]': 'lit()' }, template: `<div class="row between top"><p class="label">{{ label() }}</p><sc-tile [icon]="icon()" [red]="tone() === 'bad' && !lit()" /></div><p class="value num">{{ value() }}</p>@if (note()) {@if (tone() === 'plain') {<p class="small note">{{ note() }}</p>} @else {<sc-tag [tone]="tone()">{{ note() }}</sc-tag>}}` })
export class Stat { readonly label = input.required<string>(); readonly value = input.required<string | number>(); readonly icon = input.required<IconName>(); readonly note = input<string | null>(); readonly tone = input<Tone>('plain'); readonly lit = input(false); }

/** A hospital number as a QR code. Any scanner at a desk types it into the search box. */
@Component({ selector: 'sc-qr', host: { class: 'qr' }, template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="-2 -2 29 29" role="img" [attr.aria-label]="text()"><path fill="#fff" d="M-2-2h29v29h-29z" /><path fill="#181c1c" [attr.d]="path()" /></svg>`, styles: `:host { display: inline-block; border-radius: 12px; overflow: hidden; background: #fff; flex: none; }` })
export class Qr { readonly text = input.required<string>(); readonly size = input(76); protected readonly path = computed(() => qrPath(this.text())); }
