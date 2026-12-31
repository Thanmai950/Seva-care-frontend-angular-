import { Component, computed, input, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { latestVitals } from '@server/vitals';
import { age, plural, readingsLine } from '../../core/format';
import { doer, load } from '../../core/load';
import { now, UI, View } from '../../ui';
import { AddCharge } from '../billing/add-charge';
import { AskBlood, PART } from '../blood/ask-blood';
import { Papers } from '../insurance/papers';
import { Life } from '../life/life';
import { ReportSheet } from '../tests/report';
import { BookTheatre } from '../theatre/book-theatre';
import { Correct, FinishVisit, FitToGo, Leave, NoteForm, OrderForm, Readings } from './chart-forms';

type Open = 'vitals' | 'note' | 'medicine' | 'test' | 'fit' | 'leave' | 'charge' | 'theatre' | 'blood' | 'allergy' | 'finish';
const SHEET: Record<Open, string> = { vitals: 'Readings', note: 'Note', medicine: 'Add a medicine', test: 'Order a test', fit: 'Fit to go home', leave: 'Patient is leaving', theatre: 'Book an operation', blood: 'Ask for blood', allergy: 'Allergies', finish: 'Finish visit', charge: 'Care given' };

/** One patient's chart. Doctors and nurses see the same page with their own buttons. */
@Component({ selector: 'sc-chart', imports: [UI, AddCharge, AskBlood, BookTheatre, Correct, FinishVisit, FitToGo, Leave, Life, NoteForm, OrderForm, Papers, Readings, ReportSheet], templateUrl: './chart.html', styles: `:host { display: block; } .brief { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; } .struck { text-decoration: line-through; } @media (max-width: 1199px) { .columns { grid-template-columns: 1fr; gap: 24px; } }` })
export class Chart extends View {
  readonly visitId = input.required<string>(); readonly back = input(false);
  protected readonly got = load('chart', () => ({ visitId: this.visitId() })); protected readonly do = doer(); protected readonly open = signal<Open | null>(null); protected readonly life = signal(false); protected readonly report = signal<Row | null>(null); protected readonly sheet = SHEET; protected readonly part = PART; protected readonly now = now; protected readonly readings = readingsLine; protected readonly plural = plural;
  protected readonly doc = computed(() => this.role() === 'doctor');
  protected readonly live = computed(() => !this.got.data()?.visit.ended); protected readonly active = computed(() => this.live() && !this.got.data()?.visit.locked);
  protected readonly opd = computed(() => this.got.data()?.visit.kind === 'opd'); protected readonly status = computed(() => this.got.data()?.visit.status as string);
  protected readonly about = computed(() => { const p = this.got.data()?.visit.patient as Row, a = p && age(p.dob); return p ? this.join(a != null && `${a} years`, p.sex, p.uhid) : ''; });
  protected readonly hasPaper = computed(() => this.opd() ? ['after_doctor', 'ended'].includes(this.status()) : !['admitted', 'arrived'].includes(this.status()));
  protected readonly handover = computed(() => this.status() === 'leaving' && this.got.data()?.steps.find(x => x.key === 'handover')?.status === 'active');
  protected readonly unsent = computed(() => this.app.waiting().filter(w => !w.failed && w.input.visitId === this.visitId()));
  protected readonly last = computed(() => {
    const v = latestVitals(this.got.data()?.vitals ?? []) as Row | null; if (!v) return null;
    const all: [string, unknown, boolean, number][] = [['Blood pressure', v.sys && `${v.sys}/${v.dia ?? '–'}`, v.sys > 160 || v.sys < 95, v.at.sys], ['Pulse', v.pulse, v.pulse > 110 || v.pulse < 50, v.at.pulse], ['Oxygen', v.spo2 && `${v.spo2}%`, v.spo2 < 94, v.at.spo2], ['Temperature', v.temp && `${Number(v.temp).toFixed(1)} °C`, v.temp >= 38, v.at.temp], ['Pain', v.pain != null && `${v.pain}/10`, v.pain >= 7, v.at.pain]];
    return { at: v.created_at as number, list: all.filter(x => x[1]).map(([name, value, bad, at]) => ({ name, value, bad, at })) };
  });
  /** One line for each medicine, with its next time. The rest of the day follows in small print. */
  protected readonly doses = computed(() => {
    const d = this.got.data(); if (!d) return [];
    const left = d.doses.filter(x => !x.given_at && !this.app.waiting().some(w => w.input.id === x.id && !w.failed)), order = new Map(d.orders.map(o => [o.id, o]));
    return left.filter((x, i) => left.findIndex(y => y.order_id === x.order_id) === i).map((x): Row => ({ ...x, order: order.get(x.order_id), can: x.due_at < now() + 3_600_000, late: x.due_at < now(), then: left.filter(y => y.order_id === x.order_id && y.id !== x.id && y.due_at < now() + 86_400_000).map(y => this.clockTime(y.due_at)).join(', ') }));
  });
  protected orderState(o: Row) { return o.flagged ? o.kind === 'scan' ? 'Not normal' : 'Outside range' : o.details.outside && o.status === 'done' ? 'To get outside' : ({ open: 'Ordered', taken: o.kind === 'scan' ? 'Scan started' : 'In the lab', check: 'To be signed', done: o.kind === 'medicine' ? 'Given out' : 'Result in', cancelled: 'Stopped' } as Row)[o.status]; }
  protected start(o: Open) { this.do.error.set(null); this.open.set(o); }
  protected finished() { this.open.set(null); this.app.go('patients/' + this.visitId()); }
}
