import { Component, computed, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import type { Word } from '@server/words';
import { UI, View, type IconName } from '../../ui';
import { AskCard } from '../insurance/ask-card';
import { Book, type Moving } from './book';
import { HelpState } from './help-state';
import { Now } from './now';

/** The first screen for patients and attenders: what happens now, the way home, and anything that needs them. */
@Component({ selector: 'sc-home', imports: [UI, AskCard, Book, HelpState, Now], template: `
  @if (got.data(); as d) {<sc-page><button type="button" class="find" (click)="choose()"><sc-icon name="search" [size]="20" />{{ t('findDoctor') }}</button><sc-now [data]="d" (book)="choose()" />
    <div class="services">@for (s of services(); track s.key) {<button type="button" (click)="s.go()"><sc-tile [icon]="s.icon" [color]="s.color" [large]="true" /><span class="small w5">{{ word(s.key) }}</span></button>}</div>
    @if (app.info()?.doctors?.length) {<section class="stack mid doctors"><h2 class="lead">{{ t('ourDoctors') }}</h2><div class="shelf" tabindex="0" role="group" [attr.aria-label]="t('ourDoctors')">@for (x of app.info()!.doctors; track x.id) {<article><div class="pic"><sc-face [name]="x.name" [size]="112" [bust]="true" [clear]="true" /></div><p class="w6 cut">{{ x.name }}</p><p class="small muted cut">{{ x.dept || x.title }}</p><button sc="plain" [full]="true" [attr.aria-label]="t('book') + ' ' + x.name" (click)="choose(x.id)">{{ t('book') }}</button></article>}</div></section>}
    <div class="columns"><div class="stack loose">@if (d.visit) {<sc-section [heading]="t('journey')"><sc-line [steps]="d.steps" /></sc-section>}</div>
      <div class="stack loose">
        @if (d.claim?.ask && d.access.pay) {<sc-ask-card [patientId]="pid()!" [ask]="d.claim!.ask!" [kinds]="d.claim!.askKinds" />}
        @if (d.operation; as o) {<sc-section [heading]="t('operation')"><div class="op" [class.over]="o.status === 'done'">@if (o.name) {<p class="w6">{{ o.name }}</p>}<p aria-live="polite">{{ o.status === 'planned' ? t('opPlanned', { x: dayTime(o.startAt) }) : o.status === 'running' ? t('opRunning', { x: clockTime(o.startAt), y: o.minutes }) : t('opDone', { x: dayTime(o.endedAt!) }) }}</p></div></sc-section>}
        @if (d.claim?.query) {<sc-notice tone="warn" icon="shield">The insurer has a question: {{ d.claim!.query }}. Our insurance desk is replying</sc-notice>}
        @if (d.note; as n) {<sc-section [heading]="t('fromDoctor')"><div class="panel stack tight"><p class="lead">{{ n.text }}</p><p class="small muted">{{ n.by }}, {{ dayTime(n.at) }}</p></div></sc-section>}
        @if (d.money; as m) {<sc-section [heading]="t('bill')"><div class="row between"><p class="muted">{{ t('total') }}</p><p class="num w5">{{ rupees(m.total) }}</p></div>@if (m.status !== 'none') {<div class="row between"><p class="muted">{{ t('insurancePays') }}</p><p class="num w5">{{ rupees(m.insurer) }}</p></div>}<div class="row between"><p class="w6">{{ t('toPay') }}</p><p class="num w6 lead">{{ rupees(m.due > 0 ? m.due : 0) }}</p></div><button sc="plain" (click)="app.go('bill')">{{ t('seeBill') }}</button></sc-section>}
        @if (d.tasks.length) {<sc-section [heading]="t('help')">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</sc-section>}
        @if (d.upcoming.length) {<sc-section [heading]="t('upcoming')">@for (u of d.upcoming; track u.id) {<div class="card row between wrap"><div><p class="w6">{{ u.doctor?.name }}</p><p class="muted">{{ dateLabel(u.date) }}. {{ t('token') }} {{ u.token }}</p></div><div class="row tight"><button sc="quiet" (click)="move.set($any(u))">{{ t('changeDay') }}</button><sc-sure kind="quiet" [label]="t('cancel')" [sure]="t('cancel') + '?'" [busy]="do.busy()" (done)="do.run('visit.cancel', { visitId: u.id }, 'Booking cancelled')" /></div></div>}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}</sc-section>}
      </div></div>
    @if (d.visit) {<button sc="quiet" icon="calendar" (click)="choose()">{{ t('bookVisit') }}</button>}</sc-page>
    @if (book()) {<sc-sheet [heading]="t('bookVisit')" (closed)="book.set(false)"><sc-book [patientId]="pid()!" [start]="doctorId()" (done)="book.set(false)" /></sc-sheet>}
    @if (move(); as m) {<sc-sheet [heading]="t('changeDay')" (closed)="move.set(null)"><sc-book [patientId]="pid()!" [moving]="m" (done)="move.set(null)" /></sc-sheet>}
  } @else {<sc-loading [error]="got.error()" />}`, styles: `.op { border-left: 10px solid var(--sun); padding-left: 16px; } .op.over { border-color: var(--hair); } .card { display: flex; }
    .find { display: flex; align-items: center; gap: 10px; background: #fff; border-radius: 16px; min-height: 52px; padding: 0 16px; color: var(--ink2); box-shadow: var(--lift); position: relative; }
    .services { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 6px; } .services button { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; border-radius: 16px; line-height: 1.25; } .services span { overflow-wrap: anywhere; }
    .shelf { display: flex; gap: 12px; overflow-x: auto; margin: 0 -16px; padding: 4px 16px 16px; scroll-snap-type: x proximity; scroll-padding: 16px; } article { flex: 0 0 158px; background: #fff; border-radius: 20px; padding: 10px; box-shadow: var(--lift); scroll-snap-align: start; } article button { margin-top: 8px; } .pic { height: 116px; border-radius: 14px; background: var(--sky); display: flex; justify-content: center; align-items: flex-end; overflow: hidden; margin-bottom: 8px; } .pic sc-face { border-radius: 0; } .cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media (max-width: 899px) { .find { z-index: 1; } .find::before { content: ''; position: absolute; z-index: -1; left: -16px; right: -16px; top: -16px; height: 150px; background: var(--brand); border-radius: 0 0 50% 50% / 0 0 26px 26px; } .find::after { content: ''; position: absolute; inset: 0; z-index: -1; background: #fff; border-radius: 16px; } sc-now { position: relative; z-index: 1; } }
    @media (min-width: 900px) { .find { max-width: 420px; } .services { grid-template-columns: repeat(8, minmax(0, 1fr)); background: #fff; border-radius: var(--round); padding: 18px; box-shadow: var(--lift); } .shelf { margin: 0; padding-inline: 0; } }` })
export class Home extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer(); protected readonly book = signal(false); protected readonly doctorId = signal<string | null>(null); protected readonly move = signal<Moving | null>(null);
  protected choose(id: string | null = null) { this.doctorId.set(id); this.book.set(true); }
  /** Eight ways in, made of what this person may see. */
  protected readonly services = computed(() => {
    const d = this.got.data(), to = (path: string) => () => this.app.go(path), all: [Word, IconName, string, boolean, () => unknown][] = [
      ['bookVisit', 'calendar', '#1657E8', true, () => this.choose()], ['payBill', 'bill', '#0B8457', !!d?.access.pay, to('bill')], ['reportsWord', 'lab', '#7A4DE8', !!d?.access.medical, to('care')], ['medicines', 'pill', '#D0306A', !!d?.access.medical, to('care')],
      ['sinceBirth', 'care', '#D85A06', !!d?.access.medical, to('life')], ['nurse', 'bell', '#D42B26', true, to('help')], ['cover', 'shield', '#0B7F8E', !!d?.access.pay && this.app.has('insurance'), to('bill')], ['food', 'food', '#A86A00', true, to('help')], ['wheelchair', 'wheelchair', '#3B4F86', true, to('help')], ['family', 'family', '#0A7FA3', true, to('family')],
    ];
    return all.filter(x => x[3]).slice(0, 8).map(([key, icon, color, , go]) => ({ key, icon, color, go }));
  });
}
