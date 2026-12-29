import { Component, input, linkedSignal, signal } from '@angular/core';
import { PRODUCT } from '@server/brand';
import { LANGS } from '@server/words';
import { hoursLine } from '../../core/format';
import { UI, View } from '../../ui';
import { Corridor } from './corridor';
import { SignIn } from './sign-in';

/** What anyone sees before signing in: the hospital, its doctors, rooms and rates. */
@Component({ selector: 'sc-welcome', imports: [UI, Corridor, SignIn], templateUrl: './welcome.html', styleUrl: './welcome.css' })
export class Welcome extends View {
  /** True at /signin, so a hospital can link straight to it. */
  readonly signin = input(false);
  protected readonly sign = linkedSignal(() => this.signin());
  protected readonly menu = signal(false);
  protected readonly langs = LANGS; protected readonly product = PRODUCT; protected readonly hours = hoursLine;
}
