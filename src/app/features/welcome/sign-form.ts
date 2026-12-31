import { Component, computed, ElementRef, inject, model, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DEMO_CODE, DEMO_PASSWORD, PRODUCT } from '@server/brand';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';
import { SamplePeople, tidy, type Person } from './sample-people';

type Way = 'code' | 'password' | 'record';

/** Everyone signs in here with their mobile number: with a code sent to the phone, or with a password they have set. */
@Component({ selector: 'sc-sign-form', imports: [UI, SamplePeople], templateUrl: './sign-form.html', styleUrl: './sign-form.css' })
export class SignForm extends View {
  private readonly asked = inject(ActivatedRoute).snapshot.queryParamMap; private readonly router = inject(Router);
  protected readonly do = doer(); protected readonly product = PRODUCT; protected readonly ways: [Way, string][] = [['code', 'Mobile OTP'], ['password', 'Password'], ['record', 'Record code']];
  readonly way = model<Way>(this.asked.get('way') === 'password' ? 'password' : 'code');
  protected readonly phone = signal(''); protected readonly code = signal(''); protected readonly password = signal(''); protected readonly sent = signal(false); protected readonly picking = signal(false); protected readonly record = signal(''); protected readonly by = signal('');
  protected readonly demo = computed(() => !!this.app.info()?.demo); protected readonly demoCode = DEMO_CODE; protected readonly demoPassword = DEMO_PASSWORD;
  protected readonly door = this.asked.get('as');
  private readonly form = viewChild.required<ElementRef<HTMLElement>>('form');

  /** Fills in a sample person's number with the sample code or password. */
  protected async use(p: Person) {
    this.picking.set(false); this.phone.set(tidy(p.phone)); this.do.error.set(null);
    if (this.way() === 'password') this.password.set(DEMO_PASSWORD);
    else { this.way.set('code'); this.sent.set(false); await this.ask(); this.code.set(DEMO_CODE); }
    this.form().nativeElement.scrollIntoView({ block: 'center' });
  }
  protected choose(way: Way) { this.way.set(way); this.do.error.set(null); }
  protected async ask() { if (await this.do.run('auth.request', { phone: this.phone() })) this.sent.set(true); }
  protected again() { this.sent.set(false); this.code.set(''); this.do.error.set(null); }
  protected async enter() {
    if (this.way() === 'record') return void this.router.navigate(['/record'], { state: { code: this.record(), by: this.by() } });
    if (this.way() === 'code' && !this.sent()) return this.ask();
    const r = this.way() === 'code' ? await this.do.run('auth.verify', { phone: this.phone(), code: this.code() }) : await this.do.run('auth.password', { phone: this.phone(), password: this.password() });
    if (!r) return; if ('error' in r) this.do.error.set(r.error as string); else await this.app.enter(r.token as string);
  }
}
