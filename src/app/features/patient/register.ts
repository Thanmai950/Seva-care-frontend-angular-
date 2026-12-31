import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';

/** For a phone number the hospital has not seen before. */
@Component({ selector: 'sc-register', imports: [UI, RouterLink], template: `<sc-page heading="Tell us who you are" [kick]="app.info()?.hospital" [narrow]="true"><p class="muted">This creates your patient record, so you can book a doctor. If a family member is the patient, ask them to add your number instead.</p>
  <a class="btn danger" routerLink="/emergency"><sc-icon name="ambulance" [size]="20" />{{ t('sos') }}</a><sc-field label="Full name" [(value)]="name" auto="name" /><sc-date label="Date of birth" [(value)]="dob" [max]="today()" /><sc-pick label="Sex" [(value)]="sex" [options]="[['female', 'Female'], ['male', 'Male'], ['other', 'Other']]" />
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [off]="!name().trim() || !dob() || !sex()" [busy]="do.busy()" (click)="save()">Create my record</button></sc-page>` })
export class Register extends View {
  protected readonly do = doer(); protected readonly name = signal(''); protected readonly dob = signal(''); protected readonly sex = signal<'female' | 'male' | 'other' | null>(null);
  protected async save() { if (await this.do.run('patient.registerSelf', { name: this.name(), dob: this.dob(), sex: this.sex()! }, 'Record created')) { await this.app.loadMe(); await this.app.goFirst(); } }
}
