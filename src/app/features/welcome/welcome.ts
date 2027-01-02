import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PRODUCT } from '@server/brand';
import { LANGS } from '@server/words';
import { hoursLine } from '../../core/format';
import { UI, View, type IconName } from '../../ui';
import { SampleNote } from './sample-note';
import { SignForm } from './sign-form';

/**
 * What anyone sees before signing in. A phone opens on the sign-in, with the hospital one press away, on /about.
 * A big screen shows both at once: the hospital on the left, the sign-in on the right.
 */
@Component({ selector: 'sc-welcome', imports: [UI, RouterLink, SampleNote, SignForm], templateUrl: './welcome.html', styleUrl: './welcome.css' })
export class Welcome extends View {
  private readonly router = inject(Router);
  protected readonly signing = inject(ActivatedRoute).snapshot.url[0]?.path !== 'about';
  protected readonly product = PRODUCT; protected readonly langs = LANGS;
  protected readonly gains: [IconName, string, string][] = [['clock', 'Live token', 'See how many people are ahead'], ['file', 'Reports on your phone', 'Blood tests, X-rays and scans'], ['calendar', 'Book a doctor', 'See the free days at any hour']]; protected readonly hours = hoursLine;
  protected readonly doors: [string, IconName, string, string, 'OTP' | 'Password'][] = [['patient', 'user', 'Patient & Family', 'Home, Book, Records, Bill, Help', 'OTP'], ['care', 'doctor', 'Doctor, Nurse & Ward', 'Patients, Chart, Tasks, Rota', 'Password'], ['desk', 'staff', 'Desk, Billing, Lab & Admin', 'Operations, Claims, Board & Setup', 'Password']];
  protected readonly parts: [string, string][] = [['wards', 'Beds'], ['theatre', 'Theatre'], ['blood', 'Blood'], ['pharmacy', 'Pharmacy'], ['lab', 'Lab'], ['insurance', 'Insurance'], ['ambulance', 'Ambulance']];
  protected enter(as?: string, way?: string) { this.router.navigate(['/signin'], { queryParams: { as, way: way === 'Password' ? 'password' : undefined } }); }
}
