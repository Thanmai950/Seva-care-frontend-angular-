import { Component, computed, ElementRef, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DEMO_CODE, DEMO_PASSWORD, PRODUCT } from '@server/brand';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

type Person = Out<'demo.people'>[number];
const GROUPS: [string, string[]][] = [['Patients and family', ['patient', 'attender']], ['Doctors and nurses', ['doctor', 'nurse']], ['Desks and ward', ['reception', 'billing', 'insurance', 'pharmacy', 'lab', 'support']], ['Leading the hospital', ['chairman', 'board', 'admin']]];

/** Everyone signs in here with their mobile number: with a code sent to the phone, or with a password they have set. */
@Component({ selector: 'sc-sign-in', imports: [UI, RouterLink], templateUrl: './sign-in.html', styleUrl: './sign-in.css' })
export class SignIn extends View {
  protected readonly product = PRODUCT; protected readonly do = doer();
  protected readonly way = signal<'code' | 'password'>('code'); protected readonly phone = signal(''); protected readonly code = signal(''); protected readonly password = signal(''); protected readonly sent = signal(false);
  protected readonly demo = computed(() => !!this.app.info()?.demo); protected readonly demoCode = DEMO_CODE; protected readonly demoPassword = DEMO_PASSWORD;
  protected readonly people = load('demo.people', () => (this.demo() ? {} : null));
  private readonly form = viewChild.required<ElementRef<HTMLElement>>('form');
  protected readonly groups = computed(() => {
    const kind = (p: Person) => { const h = p.hats[0] as any; return (h.type === 'staff' ? h.role : h.type) as string; };
    return GROUPS.map(([name, kinds]) => ({ name, list: (this.people.data() ?? []).filter(p => kinds.includes(kind(p))).sort((a, b) => kinds.indexOf(kind(a)) - kinds.indexOf(kind(b)) || a.phone.localeCompare(b.phone)) })).filter(g => g.list.length);
  });
  protected about(p: Person) { const h = p.hats[0] as any; return h.type === 'staff' ? this.roleName[h.role] : h.type === 'patient' ? 'Patient' : `${h.relation} of ${h.name}`; }
  protected tidy(phone: string) { return phone.replace(/^\+?91(?=\d{10}$)/, '').replace(/^(\d{5})(\d{5})$/, '$1 $2'); }

  /** Fills in a sample person's number with the sample code or password. */
  protected async use(p: Person) {
    this.phone.set(this.tidy(p.phone)); this.do.error.set(null);
    if (this.way() === 'password') this.password.set(DEMO_PASSWORD);
    else { this.sent.set(false); await this.ask(); this.code.set(DEMO_CODE); }
    this.form().nativeElement.scrollIntoView({ block: 'center' });
  }
  protected choose(way: 'code' | 'password') { this.way.set(way); this.do.error.set(null); }
  protected async ask() { if (await this.do.run('auth.request', { phone: this.phone() })) this.sent.set(true); }
  protected again() { this.sent.set(false); this.code.set(''); this.do.error.set(null); }
  protected async enter() {
    if (this.way() === 'code' && !this.sent()) return this.ask();
    const r = this.way() === 'code' ? await this.do.run('auth.verify', { phone: this.phone(), code: this.code() }) : await this.do.run('auth.password', { phone: this.phone(), password: this.password() });
    if (!r) return; if ('error' in r) this.do.error.set(r.error as string); else await this.app.enter(r.token as string);
  }
}
