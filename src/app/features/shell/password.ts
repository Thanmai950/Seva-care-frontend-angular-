import { Component, output, signal } from '@angular/core';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';

/** A password is optional. The code sent to the phone always works too. */
@Component({ selector: 'sc-password', imports: [UI], template: `<form class="stack" (submit)="$event.preventDefault(); save()"><p class="muted">With a password you can sign in without waiting for an OTP. The OTP keeps working too.</p>
  @if (app.me()?.password) {<sc-field label="Old password" [(value)]="old" [secret]="true" auto="current-password" />}<sc-field label="New password" [(value)]="next" [secret]="true" auto="new-password" hint="At least 8 characters. Not your name, phone number or 12345678" />
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc type="submit" [full]="true" [off]="next().length < 8" [busy]="do.busy()">Save password</button></form>` })
export class Password extends View {
  readonly done = output<void>(); protected readonly do = doer(); protected readonly old = signal(''); protected readonly next = signal('');
  protected async save() { if (await this.do.run('me.password', { password: this.next(), old: this.old() || undefined }, 'Password saved')) this.done.emit(); }
}
