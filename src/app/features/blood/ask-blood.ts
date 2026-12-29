import { Component, computed, input, output, signal } from '@angular/core';
import { compatible } from '@server/groups';
import { plural } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

export const KINDS = [['red', 'Red cells'], ['whole', 'Whole blood'], ['plasma', 'Plasma'], ['platelets', 'Platelets']] as [string, string][];
export const PART: Record<string, string> = Object.fromEntries(KINDS);
export const bags = (n: number) => plural(n, 'bag');

/** A doctor asks for blood and sees at once whether anything in stock suits. */
@Component({ selector: 'sc-ask-blood', imports: [UI], host: { class: 'stack' }, template: `<sc-pick label="Type" [(value)]="part" [options]="kinds" />
  @if (have() !== null) {<p [class]="have()! < +n() ? 'bad-text w5' : 'muted'">{{ have() ? bags(have()!) + ' in stock suit ' + group() : 'Nothing in stock suits ' + group() }}</p>} @else {<p class="muted">The blood group is not on file. The lab will test it</p>}
  <sc-field class="short" label="How many bags" keys="numeric" [(value)]="n" [max]="2" /><sc-field label="Why it is needed" [(value)]="why" /><sc-toggle label="Urgent" hint="Alerts the blood bank right away" [(value)]="urgent" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!+n() || !why().trim()" [busy]="do.busy()" (click)="send()">Send to the blood bank</button>` })
export class AskBlood extends View {
  readonly visitId = input.required<string>(); readonly group = input<string | null>(null); readonly done = output<void>(); protected readonly do = doer(); private readonly got = load('blood.stock'); protected readonly kinds = KINDS; protected readonly bags = bags;
  protected readonly part = signal<any>('red'); protected readonly n = signal('1'); protected readonly why = signal(''); protected readonly urgent = signal(false);
  protected readonly have = computed(() => { const g = this.group(), d = this.got.data(); return g && d ? d.bags.filter(b => !b.old && b.part === this.part() && compatible(g, b.grp, this.part())).length : null; });
  protected async send() { if (await this.do.run('blood.ask', { visitId: this.visitId(), part: this.part(), units: Number(this.n()), urgent: this.urgent(), reason: this.why() }, 'Sent to the blood bank')) this.done.emit(); }
}
