import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UI, View } from '../../ui';
import { Life } from './life';

/** Health now, or since birth. */
@Component({ selector: 'sc-health-tabs', imports: [RouterLink, RouterLinkActive], template: `<nav class="seg" [attr.aria-label]="t('care')"><a routerLink="/care" routerLinkActive ariaCurrentWhenActive="page">{{ t('nowCare') }}</a><a routerLink="/life" routerLinkActive ariaCurrentWhenActive="page">{{ t('sinceBirth') }}</a></nav>`,
  styles: `@media (min-width: 900px) { nav { background: #fff; align-self: flex-start; min-width: 360px; } }` })
export class HealthTabs extends View {}

@Component({ selector: 'sc-my-life', imports: [UI, Life, HealthTabs], template: `<sc-page [heading]="t('care')" [kick]="t('sinceBirth')" [sub]="app.hat()?.name"><sc-health-tabs />@if (pid(); as p) {<sc-life [patientId]="p" />}</sc-page>` })
export class MyLife extends View {}
