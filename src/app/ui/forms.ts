import { afterNextRender, Component, computed, ElementRef, input, model, signal, viewChild } from '@angular/core';
import { matches } from '../core/format';
import { Button, Icon } from './basics';
import type { IconName } from './icons';

let count = 0;
const nextId = () => `f${++count}`;

@Component({ selector: 'sc-field', imports: [Icon], host: { class: 'field' }, template: `
  <label [for]="id">{{ label() }}</label>
  <div class="box" [class.tall]="many()">@if (icon()) {<sc-icon [name]="icon()!" [size]="20" />}@if (prefix()) {<span class="muted">{{ prefix() }}</span>}
    @if (many()) {<textarea [id]="id" rows="3" [value]="value()" [attr.maxlength]="max()" [attr.aria-describedby]="hint() ? id + 'h' : null" (input)="value.set($any($event.target).value)"></textarea>}
    @else {<input [id]="id" [type]="secret() ? 'password' : keys() === 'tel' ? 'tel' : 'text'" [value]="value()" [attr.inputmode]="keys()" [attr.maxlength]="max()" [attr.autocomplete]="auto()" [attr.aria-describedby]="hint() ? id + 'h' : null" (input)="typed($any($event.target))" />}</div>
  @if (hint()) {<p class="hint" [id]="id + 'h'">{{ hint() }}</p>}` })
export class Field {
  protected readonly id = nextId();
  readonly label = input.required<string>(); readonly value = model.required<string>(); readonly hint = input<string>(); readonly keys = input<'text' | 'numeric' | 'decimal' | 'tel'>('text');
  readonly many = input(false); readonly max = input<number>(); readonly auto = input('off'); readonly prefix = input<string>(); readonly icon = input<IconName>(); readonly upper = input(false); readonly secret = input(false);
  /** Numbers stay numbers, whatever is pasted: commas and signs are taken out as the person types. */
  protected typed(box: HTMLInputElement) {
    const v = this.keys() === 'numeric' ? box.value.replace(/\D/g, '') : this.keys() === 'decimal' ? box.value.replace(/[^\d.]/g, '') : this.upper() ? box.value.toUpperCase() : box.value;
    if (v !== box.value) box.value = v;
    this.value.set(v);
  }
}

/** Finds rows as the person types. Shown only when a list is long enough to need it. */
@Component({ selector: 'sc-search', imports: [Field], template: `<sc-field icon="search" [label]="label()" [(value)]="value" [hint]="hint()" />` })
export class Search { readonly value = model.required<string>(); readonly label = input('Search'); readonly hint = input<string>(); }

@Component({ selector: 'sc-date', host: { class: 'field' }, template: `<label [for]="id">{{ label() }}</label><div class="box"><input [id]="id" [type]="kind()" [value]="value()" [min]="min() ?? ''" [max]="max() ?? ''" (input)="value.set($any($event.target).value)" /></div>@if (hint()) {<p class="hint">{{ hint() }}</p>}` })
export class DateField { protected readonly id = nextId(); readonly label = input.required<string>(); readonly value = model.required<string>(); readonly kind = input<'date' | 'time'>('date'); readonly min = input<string>(); readonly max = input<string>(); readonly hint = input<string>(); }

export type Option = readonly [string, string];
/** One choice from a few. A long list becomes a searchable one that closes once something is chosen. */
@Component({ selector: 'sc-pick', imports: [Button, Field], host: { class: 'field' }, template: `
  @if (options().length > 9) {
    @if (chosen() && !open()) {<span class="label">{{ label() }}</span><div class="box row between"><span class="w5 grow pad">{{ chosen()![1] }}</span><button sc="quiet" [attr.aria-label]="'Change ' + label().toLowerCase()" (click)="q.set(''); open.set(true)">Change</button></div>}
    @else {<sc-field icon="search" [label]="label()" [(value)]="q" [hint]="'Type to search ' + options().length + ' choices'" />
      <div class="options" role="radiogroup" [attr.aria-label]="label()">@for (o of found(); track o[0]) {<button type="button" role="radio" [attr.aria-checked]="o[0] === value()" (click)="choose(o[0]); open.set(false)">{{ o[1] }}</button>} @empty {<p class="muted pad">Nothing matches</p>}</div>}
  } @else {<span class="label">{{ label() }}</span><div class="chips" role="radiogroup" [attr.aria-label]="label()">@for (o of options(); track o[0]) {<button type="button" role="radio" class="chip" [attr.aria-checked]="o[0] === value()" (click)="choose(o[0])">{{ o[1] }}</button>}</div>}` })
export class Pick {
  readonly label = input.required<string>(); readonly options = input.required<readonly Option[]>(); readonly value = model<any>(null);
  protected readonly q = signal(''); protected readonly open = signal(false);
  protected readonly chosen = computed(() => this.options().find(o => o[0] === this.value()));
  protected readonly found = computed(() => this.options().filter(o => matches(this.q(), o[1])).slice(0, 60));
  protected choose(v: string) { this.value.set(v); }
}
/** Any number of choices. */
@Component({ selector: 'sc-checks', host: { class: 'field' }, template: `<span class="label">{{ label() }}</span><div class="chips" role="group" [attr.aria-label]="label()">@for (o of options(); track o[0]) {<button type="button" role="checkbox" class="chip" [attr.aria-checked]="value().includes(o[0])" (click)="flip(o[0])">{{ o[1] }}</button>}</div>` })
export class Checks {
  readonly label = input.required<string>(); readonly options = input.required<readonly Option[]>(); readonly value = model.required<string[]>(); readonly most = input(0);
  protected flip(v: string) { const now = this.value(), next = now.includes(v) ? now.filter(x => x !== v) : [...now, v]; if (!this.most() || next.length <= this.most()) this.value.set(next); }
}
@Component({ selector: 'sc-toggle', host: { class: 'row between toggle' }, template: `<div class="grow"><label class="w5" [for]="id">{{ label() }}</label>@if (hint()) {<p class="small muted">{{ hint() }}</p>}</div><input [id]="id" type="checkbox" role="switch" [checked]="value()" (change)="value.set($any($event.target).checked)" />` })
export class Toggle { protected readonly id = nextId(); readonly label = input.required<string>(); readonly hint = input<string>(); readonly value = model.required<boolean>(); }

/** Six boxes for the code from the phone. One real input lies over them, so pasting and filling from the message work. */
@Component({ selector: 'sc-code', host: { class: 'field' }, template: `<label [for]="id">{{ label() }}</label><div class="six"><input #box [id]="id" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [value]="value()" [attr.aria-describedby]="hint() ? id + 'h' : null" (input)="typed($any($event.target))" />@for (i of [0, 1, 2, 3, 4, 5]; track i) {<span aria-hidden="true" [class.at]="value().length === i || (i === 5 && value().length === 6)" [class.full]="!!value()[i]">{{ value()[i] }}</span>}</div>@if (hint()) {<p class="hint" [id]="id + 'h'">{{ hint() }}</p>}`,
  styles: `.six { position: relative; display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; } input { position: absolute; inset: 0; width: 100%; opacity: 0; font-size: 24px; } span { height: 50px; border-radius: 12px; border: 1px solid #a4aeab; background: var(--floor); display: grid; place-items: center; font-size: 20px; font-weight: 700; } .full { background: #fff; } .at.full { background: var(--good-soft); color: var(--brand); } input:focus ~ .at { border: 2px solid var(--brand); }` })
export class Code {
  protected readonly id = nextId(); readonly label = input.required<string>(); readonly value = model.required<string>(); readonly hint = input<string>();
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  /** Ready to type in as soon as it appears, unless it is already filled in. */
  constructor() { afterNextRender(() => { if (!this.value()) this.box().nativeElement.focus({ preventScroll: true }); }); }
  protected typed(box: HTMLInputElement) { box.value = box.value.replace(/\D/g, '').slice(0, 6); this.value.set(box.value); }
}
