import { Component, computed, input } from '@angular/core';
import { View } from '../../ui';

const EVENTS: Record<string, string> = { opened: 'Claim opened', pre_sent: 'First approval asked for', pre_ok: 'First approval received', query: 'Insurer asked a question', reply: 'Hospital replied', bill_closed: 'Final bill ready', final_sent: 'Final approval asked for', final_ok: 'Final approval received', rejected: 'Not approved', settled: 'Insurer paid the hospital', asked_family: 'Family asked', family_replied: 'Family replied', more_sent: 'More asked for', more_refused: 'More was not approved', reminded: 'Reminder about the money', short_paid: 'Insurer paid the rest', short_left: 'Missing amount given up' };
/** Everything that has happened to a claim, the newest first. */
@Component({ selector: 'sc-claim-log', host: { class: 'stack tight' }, template: `@for (e of list(); track $index) {<div class="row top between"><div class="grow"><p [class.w6]="$first">{{ join(events[e.event], e.amount && rupees(e.amount)) }}</p>@if (e.note) {<p class="small muted">{{ e.note }}</p>}</div><p class="small muted">{{ dayTime(e.at) }}</p></div>}` })
export class ClaimLog extends View { readonly log = input.required<any[]>(); protected readonly list = computed(() => [...this.log()].reverse()); protected readonly events = EVENTS; }
