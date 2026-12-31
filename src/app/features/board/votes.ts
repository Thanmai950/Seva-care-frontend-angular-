import { Component, computed, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

const CHOICES = [['yes', 'For'], ['no', 'Against'], ['abstain', 'No opinion']] as const;
/** Proposals for the board. The count stays hidden until you have voted, so nobody follows the crowd. */
@Component({ selector: 'sc-votes', imports: [UI], template: `<sc-page heading="Board votes" [deep]="true" [big]="got.data() ? '' + running() : ''" sub="proposals open for voting"><button sc aside icon="plus" (click)="start()">New proposal</button>
  @if (got.data(); as d) {<p class="muted">{{ d.seats.length }} {{ d.seats.length === 1 ? 'person has' : 'people have' }} a vote. You see the count after you vote. More than half must vote before the chairman can close it.</p>@if (do.error() && !open()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @for (m of d.list; track m.id) {<article class="card stack mid"><div class="row between wrap"><sc-tag [tone]="m.status === 'passed' ? 'good' : m.status === 'open' ? 'warn' : 'plain'">{{ m.status === 'passed' ? 'Passed' : m.status === 'open' ? 'Voting is open' : 'Not passed' }}</sc-tag><p class="small muted">{{ m.by }}, {{ dayTime(m.created_at) }}</p></div><div><h2 class="lead w6">{{ m.title }}</h2><p>{{ m.text }}</p></div>
    @if (m.status === 'open' && !m.mine) {<div class="row tight wrap">@for (c of choices; track c[0]) {<button [sc]="c[0] === 'yes' ? 'main' : 'plain'" [attr.aria-label]="c[1] + ': ' + m.title" [busy]="do.busy() === m.id + c[0]" (click)="do.run('motion.vote', { id: m.id, choice: c[0] }, 'Vote recorded', m.id + c[0])">{{ c[1] }}</button>}</div>}
    @if (m.result; as r) {<p class="num small">{{ r.yes }} for, {{ r.no }} against, {{ r.abstain }} no opinion. {{ m.voted }} of {{ d.seats.length }} voted</p>} @else {<p class="num muted">{{ m.voted }} of {{ d.seats.length }} have voted</p>}
    @if (m.status === 'open' && role() === 'chairman' && m.mine) {<button sc="line" icon="lock" [attr.aria-label]="'Close voting: ' + m.title" [busy]="do.busy() === m.id" (click)="do.run('motion.close', { id: m.id }, 'Voting closed', m.id)">Close voting</button>}</article>} @empty {<sc-empty icon="vote">No proposals yet</sc-empty>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (open()) {<sc-sheet heading="New proposal" (closed)="open.set(false)"><sc-field label="Title" [(value)]="title" [max]="120" hint="For example: Buy a second ultrasound machine" /><sc-field label="What the board should know" [many]="true" [(value)]="text" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!title().trim() || !text().trim()" [busy]="do.busy()" (click)="send()">Send to the board</button></sc-sheet>}` })
export class Votes extends View {
  protected readonly got = load('motions.list'); protected readonly do = doer(); protected readonly choices = CHOICES; protected readonly open = signal(false); protected readonly title = signal(''); protected readonly text = signal('');
  protected readonly running = computed(() => (this.got.data()?.list ?? []).filter(m => m.status === 'open').length);
  protected start() { this.do.error.set(null); this.title.set(''); this.text.set(''); this.open.set(true); }
  protected async send() { if (await this.do.run('motion.add', { title: this.title(), text: this.text() }, 'Sent to the board')) this.open.set(false); }
}
