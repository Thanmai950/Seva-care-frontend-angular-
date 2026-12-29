import { Component, computed, input, output, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { shrink } from '../insurance/papers';
import { Timeline } from './timeline';

/** Something that happened at another hospital, typed in or photographed. */
@Component({ selector: 'sc-add-record', imports: [UI], host: { class: 'stack' }, template: `
  <sc-pick [label]="'What was it?'" [(value)]="kind" [options]="kinds()" /><sc-field label="Name" hint="For example, Typhoid vaccine or Blood sugar test" [(value)]="title" [max]="120" /><sc-date label="Date" hint="If you are not sure, choose the closest day" [(value)]="day" [max]="today()" /><sc-field label="Hospital or clinic" [(value)]="place" [max]="120" /><sc-field label="Doctor (optional)" [(value)]="doctor" [max]="80" /><sc-field label="Details (optional)" [many]="true" [(value)]="detail" [max]="1000" />
  <div class="row between"><p class="w5">{{ photo() ? 'Photo added' : 'Photo of the paper (optional)' }}</p><button sc="plain" icon="camera" (click)="pick.click()">{{ photo() ? 'Change photo' : 'Add photo' }}</button><input #pick type="file" accept="image/*" hidden aria-label="Photo of the paper" (change)="take(pick)" /></div>
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!kind() || !title().trim() || !day() || !place().trim()" [busy]="do.busy()" (click)="save()">Save</button>` })
export class AddRecord extends View {
  readonly patientId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer();
  protected readonly kind = signal<any>(null); protected readonly title = signal(''); protected readonly day = signal(''); protected readonly place = signal(''); protected readonly doctor = signal(''); protected readonly detail = signal(''); protected readonly photo = signal<{ mime: 'image/jpeg'; data: string } | null>(null);
  protected readonly kinds = computed(() => (['visit', 'stay', 'operation', 'test', 'vaccine', 'medicine', 'birth', 'paper'] as const).map(k => [k, this.word('k_' + k)] as const));
  protected async take(box: HTMLInputElement) { const f = box.files?.[0]; box.value = ''; if (!f) return; const p = await shrink(f).catch(() => null); if (p) this.photo.set(p); else this.do.error.set('This file could not be read as a photo. Choose a JPG, PNG or WebP photo'); }
  protected async save() { if (await this.do.run('life.add', { patientId: this.patientId(), kind: this.kind(), title: this.title(), day: this.day(), place: this.place(), doctor: this.doctor() || undefined, detail: this.detail() || undefined, photo: this.photo() ?? undefined }, 'Added to the record')) this.done.emit(); }
}

/** The patient's yes: for whom, for how long, and who has looked since. */
@Component({ selector: 'sc-share-record', imports: [UI], host: { class: 'stack' }, template: `
  @if (made(); as m) {<div class="panel stack mid center"><p class="big-text w6 num code">{{ m.code }}</p><p>{{ t('codeHint', { x: address }) }}</p><p class="muted">{{ t('canSee', { x: dayTime(m.until) }) }}</p></div><button sc [full]="true" (click)="made.set(null)">{{ t('gotIt') }}</button>}
  @else {<div class="row top"><sc-tile icon="lock" color="#D85A06" /><p class="grow">{{ t('shareWhy') }}</p></div>
    <sc-field [label]="t('shareTo')" [(value)]="to" [max]="80" /><sc-pick [label]="t('howLong')" [(value)]="hours" [options]="lengths()" />
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!to().trim()" [busy]="do.busy() === 'life.share'" (click)="make()">{{ t('makeCode') }}</button>
    @if (got.data()?.length) {<div class="list rule">@for (s of got.data(); track s.id) {<div class="stack tight"><div class="row between"><div class="grow"><p class="w6">{{ s.to }}</p><p class="small muted">{{ s.on ? t('canSee', { x: dayTime(s.until) }) : t('shareEnded') }}</p></div>@if (s.on) {<button sc="danger" [attr.aria-label]="t('stopNow') + ', ' + s.to" [busy]="do.busy() === s.id" (click)="do.run('life.stop', { id: s.id }, undefined, s.id)">{{ t('stopNow') }}</button>}</div>
      @for (o of s.opens; track o.at) {<p class="small">{{ t('openedBy', { x: o.by }) }}, {{ dayTime(o.at) }}</p>} @empty {<p class="small muted">{{ t('notOpened') }}</p>}</div>}</div>}}`, styles: `.center { align-items: center; text-align: center; }` })
export class ShareRecord extends View {
  readonly patientId = input.required<string>(); protected readonly do = doer(); protected readonly got = load('life.shares', () => ({ patientId: this.patientId() }));
  protected readonly to = signal(''); protected readonly hours = signal('24'); protected readonly made = signal<{ code: string; until: number } | null>(null); protected readonly address = location.host ? location.host + '/record' : 'SevaCare';
  protected readonly lengths = computed(() => [['1', `1 ${this.t('hour')}`], ['24', `24 ${this.t('hour')}`], ['168', `7 ${this.t('days')}`]] as const);
  protected async make() { const r = await this.do.run('life.share', { patientId: this.patientId(), hours: Number(this.hours()) as 24, for: this.to() }); if (r) { this.made.set(r); this.to.set(''); } }
}

/** Copies the record that another hospital holds, with the code the patient got there. */
@Component({ selector: 'sc-bring-record', imports: [UI], host: { class: 'stack' }, template: `
  @if (made(); as m) {<div class="panel stack mid center" role="status"><sc-tile icon="check" color="#0B8457" /><p class="lead w6">{{ m.added ? t('brought', { x: m.added }) : t('broughtNone') }}</p><p class="muted">{{ m.from }}</p>@for (a of m.allergies; track a) {<sc-tag tone="warn" icon="alert">Allergic to {{ a }}</sc-tag>}</div><button sc [full]="true" (click)="done.emit()">{{ t('gotIt') }}</button>}
  @else if (got.data(); as d) {<div class="row top"><sc-tile icon="home" color="#1657E8" /><p class="grow">{{ t('bringWhy') }}</p></div>
    <sc-pick [label]="t('whichHospital')" [(value)]="from" [options]="names()" /><sc-field [label]="t('theirCode')" [hint]="d.sampleCode ? t('sampleCodeHint', { x: d.sampleCode }) : ''" [(value)]="code" [max]="13" />
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!from() || !code().trim()" [busy]="do.busy()" (click)="bring()">{{ t('bringNow') }}</button>}
  @else {<sc-loading [error]="got.error()" />}`, styles: `.center { align-items: center; text-align: center; }` })
export class BringRecord extends View {
  readonly patientId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly got = load('life.others', () => ({}));
  protected readonly from = signal<any>(null); protected readonly code = signal(''); protected readonly made = signal<{ added: number; allergies: string[]; from: string } | null>(null);
  protected readonly names = computed(() => (this.got.data()?.hospitals ?? []).map(h => [h.id, h.name] as const));
  protected async bring() { const r = await this.do.run('life.bring', { patientId: this.patientId(), hospitalId: this.from(), code: this.code() }); if (r) this.made.set(r); }
}

/** The whole record of one person, for the family and for a doctor treating them. */
@Component({ selector: 'sc-life', imports: [UI, Timeline, AddRecord, BringRecord, ShareRecord], host: { class: 'stack' }, template: `
  @if (got.data(); as d) {
    <div class="card top-card"><div class="row"><sc-face [name]="d.patient.name" [size]="58" /><div class="grow"><p class="lead w6">{{ d.patient.name }}</p><p class="muted small">{{ t('lifeHint', { x: d.places }) }}</p></div></div>
      <div class="row wrap tight">@if (d.patient.dob) {<sc-tag icon="calendar">{{ fullDate(d.patient.dob) }}</sc-tag>}@if (d.patient.blood) {<sc-tag tone="bad" icon="blood">{{ d.patient.blood }}</sc-tag>}@for (a of d.patient.allergies; track a) {<sc-tag tone="warn" icon="alert">Allergic to {{ a }}</sc-tag>}</div>
      <div class="row wrap tight">@if (d.canBring) {<button sc="plain" icon="home" (click)="open.set('bring')">{{ t('bringRecord') }}</button>}@if (d.canAdd) {<button sc="plain" icon="plus" (click)="open.set('add')">{{ t('addRecord') }}</button>}@if (d.canShare) {<button sc icon="lock" (click)="open.set('share')">{{ t('shareRecord') }}</button>}</div></div>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <div class="card"><sc-timeline [items]="d.items" [edit]="d.canShare" (photo)="show($event)" (remove)="do.run('life.remove', { id: $event }, 'Removed')" /></div>
  } @else {<sc-loading [error]="got.error()" />}
  @switch (open()) {@case ('add') {<sc-sheet [heading]="t('addRecord')" (closed)="open.set(null)"><sc-add-record [patientId]="patientId()" (done)="open.set(null)" /></sc-sheet>} @case ('bring') {<sc-sheet [heading]="t('bringRecord')" (closed)="open.set(null)"><sc-bring-record [patientId]="patientId()" (done)="open.set(null)" /></sc-sheet>} @case ('share') {<sc-sheet [heading]="t('shareRecord')" (closed)="open.set(null)"><sc-share-record [patientId]="patientId()" /></sc-sheet>}}
  @if (view(); as v) {<sc-sheet heading="Document" (closed)="view.set(null)"><img [src]="v" alt="Photo of the paper" /></sc-sheet>}`,
  styles: `.card { border-color: transparent; border-radius: var(--round); box-shadow: var(--lift); } .top-card { display: flex; flex-direction: column; gap: 14px; } img { width: 100%; max-height: 60vh; object-fit: contain; }` })
export class Life extends View {
  readonly patientId = input.required<string>(); protected readonly do = doer(); protected readonly got = load('life.list', () => ({ patientId: this.patientId() }));
  protected readonly open = signal<null | 'add' | 'bring' | 'share'>(null); protected readonly view = signal<string | null>(null);
  protected show(id: string) { this.app.call('docs.get', { id }).then(d => this.view.set(`data:${d.mime};base64,${d.data}`), e => this.do.error.set(e.message)); }
}
