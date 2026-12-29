import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UI, View } from '../../ui';
import { Life } from './life';

/** Health now, or since birth. */
@Component({ selector: 'sc-health-tabs', imports: [RouterLink, RouterLinkActive], template: `<nav [attr.aria-label]="t('care')"><a routerLink="/care" routerLinkActive="on" ariaCurrentWhenActive="page">{{ t('nowCare') }}</a><a routerLink="/life" routerLinkActive="on" ariaCurrentWhenActive="page">{{ t('sinceBirth') }}</a></nav>`,
  styles: `nav { display: flex; gap: 4px; background: var(--brand-dark); border-radius: 14px; padding: 4px; } a { min-height: 44px; padding: 0 18px; display: grid; place-items: center; border-radius: 11px; text-decoration: none; font-weight: 700; color: #fff; } .on { background: #fff; color: var(--brand-dark); }` })
export class HealthTabs extends View {}

@Component({ selector: 'sc-my-life', imports: [UI, Life, HealthTabs], template: `<sc-page [heading]="t('lifeTitle')" [narrow]="true"><sc-health-tabs aside />@if (pid(); as p) {<sc-life [patientId]="p" />}</sc-page>` })
export class MyLife extends View {}
