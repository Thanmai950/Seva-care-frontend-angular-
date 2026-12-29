import { Component, input } from '@angular/core';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';
import { Papers } from './papers';

/** What the insurance desk needs from the family, with the button to add it right there. */
@Component({ selector: 'sc-ask-card', imports: [UI, Papers], host: { class: 'stack mid' }, template: `<div class="row"><sc-icon name="shield" class="plum" /><h2 class="lead grow">{{ t('deskNeeds') }}</h2></div><p>{{ ask() }}</p>
  @if (kinds().length) {<sc-papers [patientId]="patientId()" [kinds]="kinds()" [fresh]="true" />} @else {<button sc icon="check" [busy]="do.busy()" (click)="do.run('claim.answered', { patientId: patientId() }, 'The insurance desk has been told')">{{ t('done') }}</button>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}`, styles: `:host { border: 2px solid var(--line); border-radius: 14px; padding: 16px; }` })
export class AskCard extends View { readonly patientId = input.required<string>(); readonly ask = input.required<string>(); readonly kinds = input.required<readonly string[]>(); protected readonly do = doer(); }
