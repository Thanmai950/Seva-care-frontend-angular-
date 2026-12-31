import { inject } from '@angular/core';
import { Router, type ActivatedRouteSnapshot, type Routes, type UrlMatcher, type UrlSegment } from '@angular/router';
import { Session } from './core/session';
import { firstPath, mayOpen } from './core/tabs';

/** One screen for a list and the thing opened from it, such as /patients and /patients/12. */
const withId = (path: string): UrlMatcher => url => url[0]?.path === path && url.length <= 2 ? { consumed: url, posParams: (url[1] ? { id: url[1] } : {}) as Record<string, UrlSegment> } : null;

const start = () => { const s = inject(Session); return s.me() ? inject(Router).parseUrl(firstPath(s.hat(), s.info())) : true; };
const signedIn = () => !!inject(Session).me() || inject(Router).parseUrl('/');
/** Keeps people on their own screens. The server checks every request again, so this is only for a tidy menu. */
const allowed = (route: ActivatedRouteSnapshot) => { const s = inject(Session); return !s.me() ? inject(Router).parseUrl('/') : mayOpen(s.hat(), s.info(), route.url[0]?.path ?? '') || inject(Router).parseUrl(firstPath(s.hat(), s.info())); };

const welcome = () => import('./features/welcome/welcome').then(m => m.Welcome);
export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [start], loadComponent: welcome },
  { path: 'signin', canActivate: [start], loadComponent: welcome },
  { path: 'about', canActivate: [start], loadComponent: welcome },
  { path: 'sos', loadComponent: () => import('./features/emergency/emergency').then(m => m.Sos), canActivate: [() => !inject(Session).me() || inject(Router).parseUrl(mayOpen(inject(Session).hat(), inject(Session).info(), 'emergency') ? '/emergency' : '/')] },
  { path: 'record', loadComponent: () => import('./features/life/open-record').then(m => m.OpenRecord) },
  {
    path: '', canActivate: [signedIn], canActivateChild: [allowed], loadComponent: () => import('./features/shell/shell').then(m => m.Shell),
    children: [
      { path: 'register', loadComponent: () => import('./features/patient/register').then(m => m.Register) },
      // Patients and their attenders
      { path: 'home', loadComponent: () => import('./features/patient/home').then(m => m.Home) },
      { path: 'book', loadComponent: () => import('./features/patient/book-page').then(m => m.BookPage) },
      { path: 'emergency', loadComponent: () => import('./features/emergency/emergency').then(m => m.Sos) },
      { path: 'profile', loadComponent: () => import('./features/patient/profile').then(m => m.Profile) },
      { path: 'bill', loadComponent: () => import('./features/billing/my-bill').then(m => m.MyBill) },
      { path: 'care', loadComponent: () => import('./features/patient/care').then(m => m.Care) },
      { path: 'life', loadComponent: () => import('./features/life/my-life').then(m => m.MyLife) },
      { path: 'help', loadComponent: () => import('./features/patient/help').then(m => m.Help) },
      { path: 'family', loadComponent: () => import('./features/patient/family').then(m => m.Family) },
      // Care
      { matcher: withId('patients'), loadComponent: () => import('./features/clinical/patients').then(m => m.Patients) },
      { path: 'tasks', loadComponent: () => import('./features/clinical/tasks').then(m => m.Tasks) },
      { path: 'ambulance', loadComponent: () => import('./features/ambulance/board').then(m => m.Ambulance) },
      { path: 'trips', loadComponent: () => import('./features/ambulance/trips').then(m => m.Trips) },
      { path: 'theatre', loadComponent: () => import('./features/theatre/theatre').then(m => m.Theatre) },
      { path: 'beds', loadComponent: () => import('./features/desk/beds').then(m => m.Beds) },
      { path: 'orders', loadComponent: () => import('./features/orders/orders').then(m => m.Orders) },
      { path: 'results', loadComponent: () => import('./features/tests/results').then(m => m.Results) },
      { path: 'samples', loadComponent: () => import('./features/tests/samples').then(m => m.Samples) },
      { path: 'ranges', loadComponent: () => import('./features/tests/ranges').then(m => m.Ranges) },
      { path: 'stock', loadComponent: () => import('./features/orders/stock').then(m => m.Stock) },
      { path: 'blood', loadComponent: () => import('./features/blood/blood-bank').then(m => m.BloodBank) },
      // Desks
      { path: 'desk', loadComponent: () => import('./features/desk/front-desk').then(m => m.FrontDesk) },
      { path: 'bookings', loadComponent: () => import('./features/desk/bookings').then(m => m.Bookings) },
      { matcher: withId('bills'), loadComponent: () => import('./features/billing/bills').then(m => m.Bills) },
      { matcher: withId('claims'), loadComponent: () => import('./features/insurance/claims').then(m => m.Claims) },
      { path: 'insurers', loadComponent: () => import('./features/insurance/insurers').then(m => m.Insurers) },
      // An insurance company, only in the sample hospital
      { matcher: withId('company'), loadComponent: () => import('./features/insurance/company').then(m => m.Company) },
      { path: 'payouts', loadComponent: () => import('./features/insurance/company').then(m => m.Payouts) },
      // Leading the hospital
      { path: 'today', loadComponent: () => import('./features/board/overview').then(m => m.Overview) },
      { path: 'reports', loadComponent: () => import('./features/board/reports').then(m => m.Reports) },
      { path: 'approvals', loadComponent: () => import('./features/board/approvals').then(m => m.Approvals) },
      { path: 'votes', loadComponent: () => import('./features/board/votes').then(m => m.Votes) },
      { path: 'salaries', loadComponent: () => import('./features/money/salaries').then(m => m.Salaries) },
      { path: 'spending', loadComponent: () => import('./features/money/spending').then(m => m.Spending) },
      { path: 'staff', loadComponent: () => import('./features/manage/staff').then(m => m.Staff) },
      { path: 'activity', loadComponent: () => import('./features/manage/activity').then(m => m.Activity) },
      { matcher: withId('setup'), loadComponent: () => import('./features/setup/setup').then(m => m.Setup) },
      // Everyone who works here
      { path: 'work', loadComponent: () => import('./features/work/my-work').then(m => m.MyWork) },
      { path: 'rota', loadComponent: () => import('./features/work/rota').then(m => m.Rota) },
    ],
  },
  { path: '**', redirectTo: '' },
];
