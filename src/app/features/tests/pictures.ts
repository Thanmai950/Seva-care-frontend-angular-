import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { UI, View } from '../../ui';

export interface Pic { id: string; note: string | null }
/** Pictures already fetched, so opening one again costs nothing. They are never saved on the device. */
const seen = new Map<string, Promise<string>>();
export function picture(app: View['app'], id: string): Promise<string> {
  let p = seen.get(id);
  if (!p) { p = app.call('picture.get', { id }).then(d => `data:${d.mime};base64,${d.data}`); p.catch(() => seen.delete(id)); seen.set(id, p); if (seen.size > 24) seen.delete(seen.keys().next().value!); }
  return p;
}

@Component({ selector: 'sc-thumb', imports: [UI], template: `@if (src(); as s) {<img [src]="s" alt="" />} @else if (bad()) {<sc-icon name="alert" />} @else {<span class="spin small-spin"></span>}`, styles: `:host { display: grid; place-items: center; width: 100%; aspect-ratio: 4 / 3; background: #0d1413; color: #fff; border-radius: 14px; overflow: hidden; } img { width: 100%; height: 100%; object-fit: contain; } sc-icon { color: #fff; }` })
export class Thumb extends View {
  readonly id = input.required<string>(); protected readonly src = signal<string | null>(null); protected readonly bad = signal(false);
  constructor() { super(); effect(() => { const id = this.id(); this.src.set(null); picture(this.app, id).then(s => this.src.set(s), () => this.bad.set(true)); }); }
}

/** One picture on black, as large as the screen allows. Press + to look closer, then drag. */
@Component({ selector: 'sc-viewer', imports: [UI], template: `<dialog #box [attr.aria-label]="name()" (cancel)="$event.preventDefault(); closed.emit()" (keydown.arrowRight)="go(1)" (keydown.arrowLeft)="go(-1)">
  <header class="row between"><p class="w6 grow cut">{{ name() }}@if (list().length > 1) {<span class="soft num"> {{ at() + 1 }} / {{ list().length }}</span>}</p><button class="icon dark" type="button" aria-label="Smaller" [disabled]="zoom() <= 1" (click)="zoom.set(zoom() - 1)"><b aria-hidden="true">−</b></button><button class="icon dark" type="button" aria-label="Larger" [disabled]="zoom() >= 5" (click)="zoom.set(zoom() + 1)"><b aria-hidden="true">+</b></button><button class="icon dark" type="button" aria-label="Close picture" (click)="closed.emit()"><sc-icon name="close" /></button></header>
  <div class="film" #film tabindex="0" role="img" [attr.aria-label]="list()[at()].note || name()" (pointerdown)="hold($event)" (pointermove)="drag($event)" (pointerup)="held = null" (pointercancel)="held = null">@if (src(); as s) {<img [src]="s" alt="" draggable="false" [style.width.%]="zoom() * 100" [style.height.%]="zoom() * 100" />} @else {<span class="spin"></span>}</div>
  <footer class="row between">@if (list().length > 1) {<button class="icon dark" type="button" aria-label="Previous picture" (click)="go(-1)"><sc-icon name="back" /></button>}<p class="grow center">{{ list()[at()].note }}</p>@if (list().length > 1) {<button class="icon dark" type="button" aria-label="Next picture" (click)="go(1)"><sc-icon name="right" /></button>}</footer></dialog>`,
  styles: `dialog { max-width: none; width: 100vw; height: 100dvh; background: #050908; color: #fff; justify-content: stretch; } header, footer { flex: none; padding: 8px 12px; min-height: 60px; } header b { font-size: 26px; font-weight: 500; line-height: 1; } button:disabled { opacity: .4; } .film { flex: 1; min-height: 0; overflow: auto; display: grid; place-items: safe center; touch-action: pan-x pan-y pinch-zoom; cursor: grab; } img { object-fit: contain; max-width: none; user-select: none; } .center { text-align: center; } .cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .spin { color: #fff; } .film:focus-visible { outline-color: var(--sun); outline-offset: -3px; }` })
export class Viewer extends View {
  readonly list = input.required<Pic[]>(); readonly start = input(0); readonly name = input.required<string>(); readonly closed = output<void>();
  protected readonly at = signal(0); protected readonly zoom = signal(1); protected readonly src = signal<string | null>(null);
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box'); private readonly film = viewChild.required<ElementRef<HTMLElement>>('film');
  protected held: { x: number; y: number; left: number; top: number } | null = null;
  constructor() {
    super(); const before = document.activeElement as HTMLElement | null;
    afterNextRender(() => { this.at.set(this.start()); this.box().nativeElement.showModal(); });
    inject(DestroyRef).onDestroy(() => { this.box().nativeElement.close(); if (before?.isConnected) before.focus(); });
    effect(() => { const p = this.list()[this.at()]; if (p) picture(this.app, p.id).then(s => this.src.set(s), () => {}); });
  }
  protected go(by: number) { const n = this.list().length; this.zoom.set(1); this.at.set((this.at() + by + n) % n); }
  protected hold(e: PointerEvent) { if (e.pointerType !== 'mouse') return; const f = this.film().nativeElement; this.held = { x: e.clientX, y: e.clientY, left: f.scrollLeft, top: f.scrollTop }; }
  protected drag(e: PointerEvent) { const h = this.held, f = this.film().nativeElement; if (h) { f.scrollLeft = h.left - (e.clientX - h.x); f.scrollTop = h.top - (e.clientY - h.y); } }
}

/** A row of pictures that open large. */
@Component({ selector: 'sc-pictures', imports: [UI, Thumb, Viewer], template: `<ul class="pics">@for (p of list(); track p.id) {<li><button type="button" class="open" [attr.aria-label]="(p.note || name()) + ', open picture ' + ($index + 1)" (click)="open.set($index)"><sc-thumb [id]="p.id" /></button>@if (p.note) {<p class="small muted">{{ p.note }}</p>}@if (edit()) {<sc-sure kind="quiet" label="Remove" [a11y]="'Remove picture ' + ($index + 1)" sure="Yes, remove it" (done)="remove.emit(p.id)" />}</li>}</ul>@if (open() != null) {<sc-viewer [list]="list()" [start]="open()!" [name]="name()" (closed)="open.set(null)" />}`,
  styles: `.pics { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); } .pics:has(li:only-child) { grid-template-columns: minmax(0, 560px); } .open { width: 100%; }` })
export class Pictures extends View { readonly list = input.required<Pic[]>(); readonly name = input.required<string>(); readonly edit = input(false); readonly remove = output<string>(); protected readonly open = signal<number | null>(null); }
