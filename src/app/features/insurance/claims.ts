import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Row } from '@server/schema';
import { matches, plural } from '../../core/format';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { short } from '../board/parts';
import { Claim } from './claim';

export const STAGE: Record<string, [string, string]> = { to_send: ['Send first request', 'todo'], final_to_send: ['Send final bill', 'todo'], pre_sent: ['First approval', 'insurer'], final_sent: ['Final approval', 'insurer'], pre_ok: ['First approval in', 'done'], final_ok: ['Waiting for money', 'done'], rejected: ['Not approved', 'done'], settled: ['Settled', 'done'] };

/** Every cashless claim, by who has to move next. The one closest to its time limit is on top. */
@Component({ selector: 'sc-claims', imports: [UI, Claim, RouterLink], template: `
  @if (got.data(); as d) {@if (chosen(); as x) {<sc-claim [claim]="x" [hospital]="d.hospital" />} @else {<sc-page heading="Claims" [sub]="app.info()?.hospital" [alert]="asks() ? asks() + (asks() === 1 ? ' question' : ' questions') + ' to answer' : null">
    <div class="stats"><sc-stat [lit]="true" label="Pending claims" icon="shield" [value]="short(pending())" /><sc-stat label="For us to send" icon="ahead" [value]="count('todo')" [note]="count('todo') ? 'Papers and questions' : 'Nothing to send'" [tone]="count('todo') ? 'bad' : 'good'" /><sc-stat label="With the insurer" icon="clock" [value]="count('insurer')" /><sc-stat label="Answered" icon="check" [value]="count('done')" /></div>
    @if (d.money.length) {<sc-section heading="Money to collect"><div class="list">@for (m of d.money; track m.insurer) {<div class="stack tight"><div class="row between"><div class="grow"><p class="w6">{{ m.insurer }}</p><p class="small muted">{{ plural(m.claims, 'claim') }}. Oldest approval {{ m.days ? plural(m.days, 'day') + ' ago' : 'today' }}</p></div><p class="w6 num">{{ rupees(m.amount) }}</p></div><div class="row tight wrap">@for (a of m.ages; track $index) {@if (a) {<sc-tag [tone]="$index > 1 ? 'bad' : $index ? 'warn' : 'plain'">{{ ages[$index] }}: {{ rupees(a) }}</sc-tag>}}</div></div>}</div></sc-section>}
    @if (d.claims.length > 6) {<sc-search [(value)]="q" label="Find a claim" hint="Name, insurer or policy number" />}
    <div class="cols">@for (g of groups(); track g.key) {<sc-section [heading]="g.name + ', ' + g.list.length">@for (x of g.list; track x.id) {<a class="card" [routerLink]="['/claims', x.id]"><span class="stack tight"><span class="row between wrap name"><span class="w6">{{ x.visit.patient.name }}</span>@if (x.clock_at) {<sc-wait [from]="x.clock_at" [limit]="x.clock_min" />}</span><span class="small muted">{{ x.insurer }}</span>
      <span class="row between wrap">@if (x.query) {<sc-tag tone="warn" icon="alert">Reply to a question</sc-tag>} @else {<sc-tag [tone]="x.stage === 'rejected' ? 'bad' : g.key === 'done' ? 'good' : 'plain'">{{ x.short_state === 'open' ? 'Paid less' : stage[x.stage][0] }}</sc-tag>}@if (x.ask) {<sc-tag icon="family">Family asked</sc-tag>} @else if (g.key === 'todo' && x.missing.length) {<sc-tag tone="warn" icon="file">{{ x.missing.length }} missing</sc-tag>}<span class="w6 num">{{ rupees(x.final_ok ?? x.final_asked ?? x.pre_ok ?? x.asked ?? x.expected) }}</span></span></span></a>} @empty {<p class="muted">Nothing here</p>}</sc-section>}</div></sc-page>}} @else {<sc-page heading="Claims"><sc-loading [error]="got.error()" /></sc-page>}`,
  styles: `.cols { display: grid; gap: 14px; } .name { row-gap: 6px; } @media (min-width: 680px) { .cols { grid-template-columns: 1fr 1fr; align-items: start; } .cols > :last-child { grid-column: 1 / -1; } } @media (min-width: 900px) { .cols { gap: 20px; } } @media (min-width: 1200px) { .cols { grid-template-columns: repeat(3, 1fr); } .cols > :last-child { grid-column: auto; } }` })
export class Claims extends View {
  readonly id = input<string>(); protected readonly got = load('claims.list'); protected readonly q = signal(''); protected readonly stage = STAGE; protected readonly plural = plural; protected readonly ages = ['Up to 15 days', '16 to 30 days', '31 to 60 days', 'Over 60 days'];
  protected readonly chosen = computed(() => this.got.data()?.claims.find(x => x.id === this.id()));
  protected readonly short = short; protected readonly asks = computed(() => (this.got.data()?.claims ?? []).filter(x => x.query).length); protected count(key: string) { return this.groups().find(g => g.key === key)!.list.length; }
  protected readonly pending = computed(() => this.groups().filter(g => g.key !== 'done').flatMap(g => g.list).reduce((n: number, x: Row) => n + (x.final_asked ?? x.asked ?? x.expected ?? 0), 0));
  protected readonly groups = computed(() => ([['todo', 'For us to send'], ['insurer', 'With the insurer'], ['done', 'Answered']] as const).map(([key, name]) => ({ key, name, list: (this.got.data()?.claims ?? []).filter((x: Row) => (x.query ? 'todo' : STAGE[x.stage][1]) === key && matches(this.q(), x.visit.patient.name, x.insurer, x.policyNo)).sort((a: Row, b: Row) => (a.clock_at ?? 9e15) - (b.clock_at ?? 9e15)) })));
}
