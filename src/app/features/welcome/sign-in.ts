import { Component, computed, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

type Person = Out<'demo.people'>[number];

/** Only at the sample hospital: a way in as each kind of person. */
@Component({ selector: 'sc-demo-people', imports: [UI], host: { class: 'stack tight rule' }, template: `
  @if (got.data()) {
    @if (app.canStartEmpty) {<div class="panel stack tight"><p class="w6">Setting up your own hospital?</p><p class="muted">Start with an empty one and follow the setup, as an administrator would.</p><button sc="line" (click)="app.startEmpty()">Set up a new hospital</button></div>}
    <p class="w6">Or look around as someone at the sample hospital</p>
    <div class="list">@for (p of people(); track p.id) {<button type="button" [disabled]="do.busy()" (click)="enter(p)"><sc-dot [who]="p.hats[0].role ?? 'family'" /><span class="grow"><span class="w5">{{ p.name }}</span><br /><span class="small muted">{{ line(p) }}</span></span><sc-icon name="right" [size]="18" /></button>}</div>
  } @else {<sc-loading [error]="got.error()" />}` })
export class DemoPeople extends View {
  protected readonly got = load('demo.people'); protected readonly do = doer();
  protected readonly people = computed(() => {
    const all = this.got.data() ?? [], role = (p: Person) => p.hats[0].role as string | undefined, first = (r: string, n = 1) => all.filter(p => role(p) === r).slice(0, n);
    return [...all.filter(p => p.name === 'Divya Suresh'), ...all.filter(p => !role(p) && p.name !== 'Divya Suresh'), ...first('chairman'), ...first('board'), ...first('doctor', 2), ...all.filter(p => role(p) && !['doctor', 'chairman', 'board'].includes(role(p)!))];
  });
  protected line(p: Person) { const h = p.hats[0] as any; return h.type === 'staff' ? this.roleName[h.role] : h.type === 'patient' ? 'Patient' : `${h.relation} of ${h.name}`; }
  protected async enter(p: Person) { const r = await this.do.run('demo.enter', { userId: p.id }, undefined, p.id); if (r) await this.app.enter(r.token); }
}

/** Everyone signs in the same way, with a code sent to their phone. */
@Component({ selector: 'sc-sign-in', imports: [UI, DemoPeople], host: { class: 'stack' }, template: `
  @if (sent() === false) {<form class="stack" (submit)="$event.preventDefault(); ask()"><sc-field label="Mobile number" [(value)]="phone" keys="tel" auto="tel" prefix="+91" [max]="14" hint="We will send a 6-digit code. Patients, attenders and staff all sign in here" /><button sc type="submit" [full]="true" [busy]="do.busy()">Send code</button></form>}
  @else {<form class="stack" (submit)="$event.preventDefault(); check()"><sc-field [label]="'Code sent to ' + phone()" [(value)]="code" keys="numeric" auto="one-time-code" [max]="6" [hint]="sent() ? 'Sample hospital: use ' + sent() : 'It can take a minute to arrive'" /><button sc type="submit" [full]="true" [busy]="do.busy()">Sign in</button></form><button sc="quiet" (click)="again()">Use another number</button>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (app.info()?.demo) {<sc-demo-people />}` })
export class SignIn extends View {
  protected readonly do = doer(); protected readonly phone = signal(''); protected readonly code = signal('');
  /** False until a code is sent. At the sample hospital it is the code itself. */
  protected readonly sent = signal<string | null | false>(false);
  protected async ask() { const r = await this.do.run('auth.request', { phone: this.phone() }); if (r) this.sent.set(r.demoCode ?? null); }
  protected async check() { const r = await this.do.run('auth.verify', { phone: this.phone(), code: this.code() }); if (!r) return; if ('error' in r) this.do.error.set(r.error as string); else await this.app.enter(r.token); }
  protected again() { this.sent.set(false); this.code.set(''); this.do.error.set(null); }
}
