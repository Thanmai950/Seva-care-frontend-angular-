import { Component, computed, input, output, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { hoursLine, matches, toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { PasteStaff } from '../setup/paste';
import { HoursForm } from '../work/hours-form';

/** Everyone who works here. Only the chairman can change who is on the board. */
@Component({ selector: 'sc-staff', imports: [UI, HoursForm, PasteStaff], template: `<sc-page [heading]="chair() ? 'People' : 'Staff'" [big]="got.data() ? '' + working() : ''" sub="people work here" [back]="back()" (goBack)="goBack.emit()"><div aside class="row wrap tight">@if (!chair()) {<button sc="plain" icon="file" (click)="paste.set(true)">Paste a list</button>}<button sc icon="plus" (click)="edit()">Add staff</button></div>
  @if (got.data(); as d) {@if (d.length > 8) {<sc-search [(value)]="q" label="Find a person" hint="Name, job or department" />}<div class="list">@for (u of list(); track u.id) {<button type="button" (click)="edit(u)"><sc-face [name]="u.name" /><span class="grow"><span class="w6" [class.muted]="!u.active">{{ u.name }}</span><br /><span class="small muted">{{ join(roleName[u.role], u.dept) }}</span></span>@if (!u.active) {<sc-tag>Switched off</sc-tag>}<sc-icon name="right" [size]="18" /></button>}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (open()) {<sc-sheet [heading]="who()?.name ?? 'Add staff'" (closed)="open.set(false)"><sc-field label="Name" [(value)]="name" /><sc-field label="Mobile number" prefix="+91" keys="tel" [(value)]="phone" hint="They sign in with a code sent to this number" /><sc-pick label="Job" [(value)]="job" [options]="jobs()" />@if (!chair() && !hasChair() && job() === 'chairman') {<p class="small muted">After this, only the chairman can change who is on the board.</p>}<sc-field label="Qualification or title" [(value)]="title" /><sc-field label="Department" [(value)]="dept" />
    @if (job() === 'doctor') {<sc-checks label="Signs reports (optional)" [options]="signList" [(value)]="signs" /><p class="small muted">A report waits for this doctor before the patient sees it. Choose this for a pathologist or a radiologist.</p><sc-field label="Consultation fee (optional)" prefix="₹" keys="decimal" [(value)]="fee" hint="Leave empty to use the hospital’s usual fee" />}@if (job() && !lead(job()!)) {<sc-field label="Monthly salary (optional)" prefix="₹" keys="decimal" [(value)]="pay" hint="Used on the Salaries page. Only administrators and the chairman see it" />}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!name() || !phone() || !job()" [busy]="do.busy() === 'staff.save' || do.busy() === 'pay.set'" (click)="save()">Save</button>
    @if (who(); as u) {<div class="row wrap tight">@if (u.role === 'doctor') {<button sc="plain" icon="clock" (click)="open.set(false); hours.set(u)">Outpatient hours</button>}@if (u.active) {<sc-sure kind="plain" label="Switch off this account" sure="Yes, sign them out" (done)="active(u, false)" />} @else {<button sc="plain" (click)="active(u, true)">Switch on again</button>}</div>}</sc-sheet>}
  @if (paste()) {<sc-sheet heading="Paste a staff list" (closed)="paste.set(false)"><sc-paste-staff (done)="paste.set(false)" /></sc-sheet>}
  @if (hours(); as h) {<sc-sheet [heading]="'Hours for ' + h.name" (closed)="hours.set(null)">@if (chair()) {<p>{{ hoursLine(h) }}</p>} @else {<sc-hours-form [doctorId]="h.id" [first]="h" (done)="hours.set(null)" />}</sc-sheet>}` })
export class Staff extends View {
  readonly back = input(false); readonly goBack = output<void>(); protected readonly chair = computed(() => this.role() === 'chairman'); private readonly info = load('setup.get', () => this.chair() ? null : {}); protected readonly hasChair = computed(() => this.info.data()?.jobs.includes('chairman'));
  protected readonly got = load('staff.list'); protected readonly do = doer(); protected readonly hoursLine = hoursLine; protected readonly q = signal(''); protected readonly open = signal(false); protected readonly paste = signal(false); protected readonly who = signal<Row | null>(null); protected readonly hours = signal<Row | null>(null);
  protected readonly name = signal(''); protected readonly phone = signal(''); protected readonly title = signal(''); protected readonly dept = signal(''); protected readonly fee = signal(''); protected readonly pay = signal(''); protected readonly job = signal<any>(null); protected readonly signs = signal<string[]>([]); protected readonly signList: [string, string][] = [['lab', 'Blood and urine'], ['scan', 'X-ray and scan']];
  protected readonly list = computed<Row[]>(() => (this.got.data() ?? []).filter(u => matches(this.q(), u.name, this.roleName[u.role], u.dept, u.phone)));
  protected readonly working = computed(() => (this.got.data() ?? []).filter(u => u.active).length);
  protected lead(j: string) { return ['chairman', 'board'].includes(j); }
  protected readonly jobs = computed(() => Object.entries(this.roleName).filter(([k]) => this.chair() || !this.hasChair() || !this.lead(k)));
  protected edit(u?: Row) { const rs = (n: number | null) => n == null ? '' : String(n / 100); this.do.error.set(null); this.name.set(u?.name ?? ''); this.phone.set(u?.phone ?? ''); this.title.set(u?.title ?? ''); this.dept.set(u?.dept ?? ''); this.fee.set(rs(u?.fee ?? null)); this.pay.set(rs(u?.pay ?? null)); this.job.set(u?.role ?? null); this.signs.set(u?.signs ?? []); this.who.set(u ?? null); this.open.set(true); }
  protected async save() {
    const who = this.who(), u = await this.do.run('staff.save', { ...(who ? { id: who.id } : {}), name: this.name(), phone: this.phone(), title: this.title(), dept: this.dept(), role: this.job(), fee: this.fee() ? toPaise(this.fee()) : null, ...(this.job() === 'doctor' ? { signs: this.signs() as ('lab' | 'scan')[] } : {}) }, 'Saved'); if (!u) return;
    const pay = this.pay() ? toPaise(this.pay()) : null; if (pay !== (who?.pay ?? null) && !await this.do.run('pay.set', { userId: u.id, pay }, 'Saved')) return; this.open.set(false);
  }
  protected async active(u: Row, active: boolean) { if (await this.do.run('staff.active', { id: u.id, active }, active ? 'Switched on' : 'Switched off')) this.open.set(false); }
}
