import { Component, computed, ElementRef, inject, signal } from '@angular/core';
import { matches } from '../../core/format';
import { load } from '../../core/load';
import { tabsFor } from '../../core/tabs';
import { UI, View, type IconName } from '../../ui';

interface Found { path: string; name: string; note: string; icon?: IconName }
/** The search bar on big screens: the person's own pages, and the patients they may already open. */
@Component({ selector: 'sc-find', imports: [UI], host: { '(document:pointerdown)': 'outside($event)', '(keydown.escape)': 'close()' }, template: `
  <div class="box"><sc-icon name="search" [size]="20" /><input type="search" role="combobox" aria-autocomplete="list" aria-controls="found" [attr.aria-expanded]="open()" [attr.aria-activedescendant]="open() && list().length ? 'found' + at() : null" [attr.aria-label]="hint()" [placeholder]="hint()" [value]="q()" (input)="q.set($any($event.target).value); at.set(0); on.set(true)" (focus)="on.set(true)" (keydown.arrowdown)="$event.preventDefault(); move(1)" (keydown.arrowup)="$event.preventDefault(); move(-1)" (keydown.enter)="pick(list()[at()])" /></div>
  @if (open()) {<div class="found" id="found" role="listbox" [attr.aria-label]="hint()">@for (x of list(); track x.path + x.name) {<div role="option" [id]="'found' + $index" [attr.aria-selected]="$index === at()" (click)="pick(x)" (pointerenter)="at.set($index)">@if (x.icon) {<sc-tile [icon]="x.icon" />} @else {<sc-face [name]="x.name" />}<span class="grow"><span class="w6 block">{{ x.name }}</span><span class="small muted block">{{ x.note }}</span></span></div>}</div>@if (!list().length) {<p class="found muted none" role="status">Nothing matches</p>}}`,
  styles: `:host { display: block; position: relative; flex: 0 1 440px; } .box { background: var(--floor); border-color: #d5dcda; border-radius: 24px; } .box input { min-height: 44px; padding-block: 8px; } .box input::placeholder { color: var(--ink3); opacity: 1; } input::-webkit-search-cancel-button { display: none; }
    .found { position: absolute; top: 52px; left: 0; right: 0; z-index: 9; background: #fff; border-radius: var(--row); box-shadow: var(--lift-more); padding: 8px; max-height: 60vh; overflow: auto; } .none { padding: 16px; } .found > div { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 12px; cursor: pointer; } .found > [aria-selected='true'] { background: var(--mint-soft); } .block { display: block; }` })
export class Find extends View {
  private readonly me = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly q = signal(''); protected readonly on = signal(false); protected readonly at = signal(0);
  private readonly long = computed(() => this.on() && this.q().trim().length > 1); protected readonly open = computed(() => this.long());
  private readonly has = (...r: string[]) => r.includes(this.role() ?? '');
  private readonly care = load('care.list', () => this.long() && this.has('doctor', 'nurse') ? {} : null);
  private readonly bills = load('bills.list', () => this.long() && this.has('billing') ? {} : null);
  private readonly claims = load('claims.list', () => this.long() && this.has('insurance') ? {} : null);
  private readonly people = load('patients.search', () => this.long() && this.q().trim().length > 2 && this.has('reception') ? { q: this.q().trim() } : null);
  protected readonly hint = computed(() => this.has('doctor', 'nurse', 'billing', 'insurance', 'reception') ? 'Search a patient or a page' : 'Search a page');
  protected readonly list = computed((): Found[] => {
    const q = this.q(), care = this.care.data(), pages = tabsFor(this.app.hat(), this.app.info(), this.t).filter(x => matches(q, x.label)).map(x => ({ path: x.key, name: x.label, note: 'Page', icon: x.icon }));
    const at = (v: any) => this.join(v.bed ? `Bed ${v.bed.number}` : v.token ? `Token ${v.token}` : '', v.patient.uhid), hit = (v: any) => matches(q, v.patient.name, v.patient.uhid, v.bed?.number);
    return [...[...care?.opd ?? [], ...care?.ipd ?? []].filter(hit).map((v: any) => ({ path: 'patients/' + v.id, name: v.patient.name, note: at(v) })), ...(this.bills.data() ?? []).filter(hit).map((v: any) => ({ path: 'bills/' + v.id, name: v.patient.name, note: at(v) })),
      ...(this.claims.data()?.claims ?? []).filter((x: any) => matches(q, x.visit.patient.name, x.insurer, x.policyNo)).map((x: any) => ({ path: 'claims/' + x.id, name: x.visit.patient.name, note: x.insurer })), ...(this.people.data() ?? []).map((p: any) => ({ path: 'desk?find=' + encodeURIComponent(p.uhid), name: p.name, note: this.join(p.uhid, p.phone) })), ...pages].slice(0, 8);
  });
  protected move(n: number) { const l = this.list().length; if (l) this.at.set((this.at() + n + l) % l); }
  protected pick(x?: Found) { if (!x) return; this.close(); this.q.set(''); this.app.go(x.path); }
  protected close() { this.on.set(false); }
  protected outside(e: Event) { if (!this.me.nativeElement.contains(e.target as Node)) this.close(); }
}
