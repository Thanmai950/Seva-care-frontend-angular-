import { Component, computed, input, output, signal } from '@angular/core';
import { compatible } from '@server/groups';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { BLOOD_GROUPS } from '../clinical/chart-forms';
import { bags, KINDS, PART } from './ask-blood';

/** Gives blood only after the group tested now agrees with the file, the bag suits, and the crossmatch is done. */
@Component({ selector: 'sc-give-blood', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">{{ bags(r().units) }}, {{ part[r().part].toLowerCase() }}. {{ r().reason }}</p><sc-pick label="Group in the sample you tested now" [value]="group()" (valueChange)="group.set($event); picked.set([])" [options]="groups" />
  @if (wrong()) {<sc-notice>The file says {{ r().patient.blood }}. Stop and take a new sample. If the file is wrong, ask the doctor to correct it</sc-notice>}
  @else if (group()) {@if (fits().length) {<sc-checks [label]="'Choose ' + bags(r().units)" [options]="fits()" [(value)]="picked" />
    @if (picked().length > r().units) {<p class="bad-text w5">That is more than was asked for</p>} @else if (picked().length && picked().length < r().units) {<p class="warn-text w5">This closes the request with {{ bags(picked().length) }}. The doctor can ask again for the rest</p>}
    <sc-toggle label="Crossmatch done, and it is safe" hint="With the patient’s own sample and these bags" [(value)]="cross" />} @else {<sc-notice tone="warn">No bag in stock suits this patient</sc-notice>}}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!picked().length || picked().length > r().units || !cross()" [busy]="do.busy()" (click)="give()">Give these bags</button>` })
class GiveBlood extends View {
  readonly r = input.required<Row>(); readonly stock = input.required<Row[]>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly groups = BLOOD_GROUPS; protected readonly part = PART; protected readonly bags = bags;
  protected readonly group = signal<any>(null); protected readonly picked = signal<string[]>([]); protected readonly cross = signal(false);
  protected readonly wrong = computed(() => !!this.group() && !!this.r().patient.blood && this.r().patient.blood !== this.group());
  /** The same group first, then the bags that expire soonest. */
  protected readonly fits = computed(() => { const g = this.group(); return this.stock().filter(b => b.part === this.r().part && compatible(g, b.grp, b.part)).sort((a, b) => Number(b.grp === g) - Number(a.grp === g) || a.expiry.localeCompare(b.expiry)).slice(0, 12).map(b => [b.id, `${b.bag_no}, ${b.grp}, till ${this.dateLabel(b.expiry).split(', ')[1] ?? b.expiry}`] as [string, string]); });
  protected async give() { const out = await this.do.run('blood.issue', { id: this.r().id, group: this.group(), bags: this.picked(), crossmatch: true }); if (out) { this.app.say(out.billed ? 'Given and added to the bill' : 'Given. No price is set, so nothing was added to the bill'); this.done.emit(); } }
}

@Component({ selector: 'sc-blood-bank', imports: [UI, GiveBlood], templateUrl: './blood-bank.html', styles: `.hot { box-shadow: inset 0 0 0 2px var(--coral); } .groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); gap: 12px; } @media (min-width: 900px) { .groups { grid-template-columns: repeat(4, 1fr); } } .groups button { background: var(--floor); border-radius: 16px; padding: 14px; } .groups .low { background: var(--bad-soft); }` })
export class BloodBank extends View {
  protected readonly got = load('blood.stock'); protected readonly do = doer(); protected readonly kinds = KINDS; protected readonly part = PART; protected readonly groups = BLOOD_GROUPS; protected readonly bags = bags;
  protected readonly type = signal<any>('red'); protected readonly open = signal<string | null>(null); protected readonly give = signal<Row | null>(null); protected readonly bad = signal<Row | null>(null); protected readonly why = signal(''); protected readonly bag = signal(''); protected readonly expiry = signal(''); protected readonly group = signal<any>(null);
  protected readonly good = computed(() => (this.got.data()?.bags ?? []).filter(b => b.part === this.type() && !b.old)); protected readonly fresh = computed(() => (this.got.data()?.bags ?? []).filter(b => !b.old)); protected readonly old = computed(() => (this.got.data()?.bags ?? []).filter(b => b.old));
  protected count(g: string) { return this.good().filter(b => b.grp === g).length; }
  protected readonly ofGroup = computed(() => this.good().filter(b => b.grp === this.open()));
  protected startAdd() { this.do.error.set(null); this.bag.set(''); this.expiry.set(''); this.group.set(null); this.open.set('add'); }
  protected damaged(b: Row) { this.why.set(''); this.open.set(null); this.bad.set(b); }
  protected async add() { if (await this.do.run('blood.add', { group: this.group(), part: this.type(), bag: this.bag(), expiry: this.expiry() }, 'Bag added')) this.bag.set(''); }
  protected async discard() { if (await this.do.run('blood.discard', { id: this.bad()!.id, reason: this.why() }, 'Removed')) this.bad.set(null); }
}
