import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRODUCT } from '@server/brand';
import { LANGS } from '@server/words';
import { hoursLine } from '../../core/format';
import { UI, View, type IconName } from '../../ui';

/** What anyone sees before signing in: the hospital, its doctors, rooms and rates. */
@Component({ selector: 'sc-welcome', imports: [UI, RouterLink], templateUrl: './welcome.html', styleUrl: './welcome.css' })
export class Welcome extends View {
  protected readonly menu = signal(false);
  protected readonly langs = LANGS; protected readonly product = PRODUCT; protected readonly hours = hoursLine;
  protected readonly gives: [IconName, string, string, string][] = [
    ['care', '#D0306A', 'Health since birth', 'Vaccines, visits, tests and papers from every hospital in one line, from the day you were born'],
    ['clock', '#1657E8', 'Know what happens next', 'See the step you are on, who you are waiting for and how long it should take'],
    ['shield', '#D85A06', 'Insurance without running around', 'Add your papers once. See what is covered, what is not, and why'],
    ['family', '#0A7FA3', 'Family can follow along', 'Children, parents and helpers each see only what the patient allows'],
  ];
  protected readonly story: [string, string, IconName, string][] = [['Today', 'Doctor visit', 'doctor', '#1657E8'], ['2021', 'COVID vaccine', 'shield', '#0B8457'], ['2009', 'Broken arm, healed', 'bed', '#D85A06'], ['1996', 'Born, 2.9 kg', 'family', '#0A7FA3']];
}
