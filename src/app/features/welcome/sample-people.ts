import { Component, computed, input, output } from '@angular/core';
import { DEMO_CODE, DEMO_PASSWORD } from '@server/brand';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

export type Person = Out<'demo.people'>[number];
/** The three doors on the first screen, and who uses each one. */
const GROUPS: [string, string, string[]][] = [['patient', 'Patients and family', ['patient', 'attender']], ['care', 'Doctors, nurses and ward', ['doctor', 'nurse', 'support', 'driver']], ['desk', 'Desks', ['reception', 'billing', 'insurance', 'pharmacy', 'lab', 'imaging']], ['desk', 'Leading the hospital', ['chairman', 'board', 'admin']], ['desk', 'Insurance companies, sample only', ['insurer']]];
/** A number the way people write it: 90000 00013. */
export const tidy = (phone: string) => phone.replace(/^\+?91(?=\d{10}$)/, '').replace(/^(\d{5})(\d{5})$/, '$1 $2');

/** Only at the sample hospital: everyone who can sign in. On the sign-in page a press fills in the number. Inside, it changes to that person at once, to show one story through many people. */
@Component({ selector: 'sc-sample-people', imports: [UI], host: { class: 'stack' }, template: `
  @if (inside()) {<p class="muted small">Everything done so far stays, so you can follow one patient from desk to desk. All of them are invented.</p>}
  @else {<p class="row tight wrap"><sc-tag tone="good">OTP {{ code }}</sc-tag><sc-tag tone="good">Password {{ password }}</sc-tag></p><p class="muted small">Press a person to fill in their number, then press Verify & Enter. All of them are invented.</p>}
  @if (people.data()) {@for (g of groups(); track g.name) {<h3 class="small muted">{{ g.name }}</h3><div class="list">@for (p of g.list; track p.id) {<button type="button" [attr.aria-current]="inside() ? p.id === app.me()?.id : phone() === tidy(p.phone)" [disabled]="busy()" (click)="picked.emit(p)"><sc-face [name]="p.name" /><span class="grow"><span class="w6 block">{{ p.name }}</span><span class="small muted block">{{ about(p) }}</span></span><span class="small num w5">{{ tidy(p.phone) }}</span></button>}</div>}} @else {<sc-loading [error]="people.error()" />}
  @if (inside() && app.canStartEmpty) {<div class="card row wrap"><sc-tile icon="clock" /><div class="basis"><p class="w6">Showing it to someone new?</p><p class="muted small">Everything done here is forgotten, and the sample hospital is as it was at first.</p></div><button sc="line" (click)="app.startAgain()">Start the sample again</button></div>}
  @if (!inside() && app.canStartEmpty) {<div class="card row wrap"><sc-tile icon="setup" /><div class="basis"><p class="w6">Setting up your own hospital?</p><p class="muted small">Start with an empty one and follow the setup, as an administrator would.</p></div><button sc="line" (click)="app.startEmpty()">Set up a new hospital</button></div>}`,
styles: `.block { display: block; } .card { display: flex; } h3 { padding-top: 4px; }` })
export class SamplePeople extends View {
  readonly inside = input(false); readonly phone = input(''); readonly first = input<string | null>(null); readonly busy = input(false); readonly picked = output<Person>();
  protected readonly code = DEMO_CODE; protected readonly password = DEMO_PASSWORD; protected readonly tidy = tidy;
  protected readonly people = load('demo.people');
  protected readonly groups = computed(() => {
    const kind = (p: Person) => { const h = p.hats[0] as any; return (h.type === 'staff' ? h.role : h.type) as string; }, first = this.first();
    return GROUPS.map(([door, name, kinds]) => ({ door, name, list: (this.people.data() ?? []).filter(p => kinds.includes(kind(p))).sort((a, b) => kinds.indexOf(kind(a)) - kinds.indexOf(kind(b)) || a.phone.localeCompare(b.phone)) })).filter(g => g.list.length).sort((a, b) => +(b.door === first) - +(a.door === first));
  });
  protected about(p: Person) { const h = p.hats[0] as any; return h.company ? h.company : h.type === 'staff' ? this.roleName[h.role] : h.type === 'patient' ? 'Patient' : `${h.relation} of ${h.name}`; }
}
/** Changing to another sample person from inside. */
@Component({ selector: 'sc-switch-person', imports: [UI, SamplePeople], template: `<sc-sheet heading="Switch person" (closed)="closed.emit()">@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<sc-sample-people [inside]="true" [busy]="!!do.busy()" (picked)="go($event)" /></sc-sheet>` })
export class SwitchPerson extends View {
  readonly closed = output<void>(); protected readonly do = doer();
  protected async go(p: Person) { if (p.id === this.app.me()?.id) return this.closed.emit(); const r = await this.do.run('demo.enter', { userId: p.id }); if (r) { this.closed.emit(); await this.app.swap(r.token, p.name); } }
}
