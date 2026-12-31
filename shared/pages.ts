import type { Row as Rec } from './schema';
import { age, dateLabel, dayTime, rupees } from './format';
import { FLAG_WORD, rangeText, valueText, type Value } from './tests';

const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const rows = (list: [string, unknown][]) => list.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
const part = (title: string, body: string) => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '');
const room: Record<string, string> = { general: 'General ward', twin: 'Twin sharing', private: 'Private room', icu: 'Intensive care' };

/** One look for every paper: the hospital's name, who it is for, and nothing that needs colour to be understood. */
export const sheetOf = (h: { name: string; address?: string | null; phone?: string | null }, title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:14px/1.5 "Plus Jakarta Sans","Anek Latin",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#141918;margin:0;padding:20px}@media print{body{padding:0}}
header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #073B3A;padding-bottom:12px}header b{font-size:20px;line-height:1.25;display:block}header p{margin:2px 0 0;color:#5C6361}h1{font-size:18px;margin:18px 0 10px}h2{font-size:14px;margin:20px 0 6px;padding-bottom:4px;border-bottom:1px solid #8C9390}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 20px;margin:0}dt{color:#5C6361;font-size:12px}dd{margin:0;font-weight:600}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:6px 8px 6px 0;border-bottom:1px solid #E6E2D8;vertical-align:top}th{font-size:12px;color:#5C6361;font-weight:500}.n{text-align:right;padding-right:0;font-variant-numeric:tabular-nums;white-space:nowrap}
.sum td{border:0;padding:3px 0}.sum .t td{font-weight:700;font-size:16px;border-top:1px solid #141918;padding-top:8px}.warn{border:1.5px solid #141918;padding:8px 10px;font-weight:600;margin:12px 0 0}p{margin:4px 0;white-space:pre-line}section,tr{break-inside:avoid}.sign{margin-top:56px;display:flex;justify-content:flex-end}.sign div{border-top:1px solid #141918;padding-top:6px;min-width:220px}img{max-width:100%;max-height:88mm;object-fit:contain;background:#000}.pics{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.b td{font-weight:700}footer{margin-top:28px;color:#5C6361;font-size:12px}
</style></head><body><header><div><b>${esc(h.name)}</b><p>${esc([h.address, h.phone].filter(Boolean).join('. '))}</p></div></header><h1>${esc(title)}</h1>${body}</body></html>`;

const day = (ms: number | null) => (ms ? dayTime(ms) : null);
/** One paper as a page ready to print. The website and the Android app both show this page. Every value on it is escaped. */
export function build(d: Rec): [title: string, html: string] {
  const p = d.patient, years = age(p.dob);
  const who = `<dl>${rows([['Patient', p.name], ['Hospital number', p.uhid], ['Age and sex', [years != null && `${years} years`, p.sex].filter(Boolean).join(', ')], ['Doctor', [d.doctor.name, d.doctor.title].filter(Boolean).join(', ')], [d.stay ? 'Admitted' : 'Visit', day(d.from)], [d.stay ? 'Left' : '', d.stay ? day(d.to) : null], ['Bed', d.bed], ['Blood group', p.blood]])}</dl>${p.allergies?.length ? `<p class="warn">Allergic to ${esc(p.allergies.join(', '))}</p>` : ''}`;
  const tests = d.tests?.length ? `<table>${d.tests.map((t: Rec) => `<tr><td><b>${esc(t.name)}</b>${t.flagged ? ' (outside the usual range)' : ''}<p>${esc(t.result)}</p>${t.plain ? `<p>In plain words: ${esc(t.plain)}</p>` : ''}</td><td class="n">${esc(day(t.at))}</td></tr>`).join('')}</table>` : '';
  const out = (title: string, body: string): [string, string] => [title, sheetOf(d.hospital, title, who + body)];
  if (d.bill) {
    const b = d.bill, line = (k: string, v: number, cls = '') => `<tr class="${cls}"><td>${esc(k)}</td><td class="n">${esc(rupees(v))}</td></tr>`;
    return out(d.final ? 'Final bill' : 'Bill so far', part('Charges', `<table><tr><th>Item</th><th class="n">Amount</th></tr>${b.lines.map((l: Rec) => `<tr><td>${esc(l.category === 'room' ? `${room[l.label] ?? l.label}, ${l.qty} ${l.qty > 1 ? 'days' : 'day'}` : `${l.label}${l.qty > 1 ? ` × ${l.qty}` : ''}`)}</td><td class="n">${esc(rupees(l.amount))}</td></tr>`).join('')}</table>`)
      + `<section><table class="sum">${line('Total', b.total)}${d.policy ? line(`${d.policy.insurer}, policy ${d.policy.number}${b.insurerStatus === 'confirmed' ? '' : ' (not confirmed yet)'}`, -b.insurer) : ''}${line('Paid', -b.paid)}${line(b.due < 0 ? 'To be refunded' : 'Left to pay', Math.abs(b.due), 't')}</table></section>`
      + part('Payments received', d.payments?.length ? `<table><tr><th>Receipt</th><th>Paid by</th><th>How</th><th>When</th><th class="n">Amount</th></tr>${d.payments.map((x: Rec) => `<tr><td>${esc(x.receipt)}</td><td>${esc(x.payer)}</td><td>${esc(String(x.method).toUpperCase())}</td><td>${esc(day(x.at))}</td><td class="n">${esc(rupees(x.amount))}</td></tr>`).join('')}</table>` : '')
      + (d.final ? '' : '<footer>This is not the final bill. Charges may still be added.</footer>'));
  }
  if (d.kind === 'reports') return out('Test reports', part('Results', tests) || '<p>No results are ready yet.</p>');
  const x = d, sum = x.summary ?? {};
  const meds = x.medicines.length ? `<table><tr><th>Medicine</th><th>Each time</th><th>When</th><th>Days</th></tr>${x.medicines.map((m: Rec) => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.dose)}</td><td>${esc(m.times.join(', '))}${m.food === 'before' ? ', before food' : m.food === 'after' ? ', after food' : ''}</td><td>${esc(m.days)}</td></tr>`).join('')}</table>` : '', v = x.vitals;
  return out(!d.stay ? 'Prescription' : d.to || d.leaving ? 'Discharge summary' : 'Treatment so far', part('Reason for visit', d.reason ? `<p>${esc(d.reason)}</p>` : '') + part('What was found', sum.diagnosis ? `<p>${esc(sum.diagnosis)}</p>` : '')
    + part('Operations', x.operations.map((o: Rec) => `<p>${esc(o.name)}, ${esc(day(o.at))}</p>`).join('')) + (d.stay ? part('Tests in this stay', tests) : '') + part('Last readings', v ? `<p>${esc([v.sys && `Blood pressure ${v.sys}/${v.dia ?? '–'}`, v.pulse && `pulse ${v.pulse}`, v.spo2 && `oxygen ${v.spo2}%`, v.temp && `temperature ${Number(v.temp).toFixed(1)} °C`].filter(Boolean).join(', '))}</p>` : '')
    + part(d.stay ? 'Medicines in this stay' : 'Medicines', meds) + part('Medicines at home', sum.home ? `<p>${esc(sum.home)}</p>` : '') + part('Tests to get done', x.toDo.map((t: string) => `<p>${esc(t)}</p>`).join('')) + part('Advice', x.advice ? `<p>${esc(x.advice)}</p>` : '') + part('Next visit', sum.followUp ? `<p>${esc(dateLabel(sum.followUp))} ${esc(sum.followUp.slice(0, 4))}</p>` : '')
    + `<div class="sign"><div>${esc(d.doctor.name)}<br>${esc(d.doctor.title)}</div></div>`);
}

/** One blood report or scan report, as the hospital hands it out. */
export function reportPage(r: Rec, pictures: Rec[]): string {
  const p = r.patient, years = age(p.dob), when = r.at, row = (v: Rec) => `<tr class="${v.flag ? 'b' : ''}"><td>${esc(v.name)}</td><td class="n">${esc(valueText(v as Value))}</td><td>${esc(v.unit)}</td><td>${esc(rangeText(v as Value))}</td><td>${esc(FLAG_WORD[(v as Value).flag])}</td></tr>`;
  const who = `<dl>${rows([['Patient', p.name], ['Hospital number', p.uhid], ['Age and sex', [years != null && `${years} years`, p.sex].filter(Boolean).join(', ')], ['Asked by', r.orderedBy?.name], ['Sample number', r.sampleNo], [r.kind === 'lab' ? 'Sample taken' : 'Scan done', day(when.taken)], ['Report signed', day(when.done)]])}</dl>`;
  const main = r.vals.length ? part('Results', `<table><tr><th>Test</th><th class="n">Result</th><th>Unit</th><th>Usual range</th><th></th></tr>${r.vals.map(row).join('')}</table>${r.child ? '<p>The ranges are for adults.</p>' : ''}`) + part('Comment', r.report?.comment ? `<p>${esc(r.report.comment)}</p>` : '')
    : r.report?.findings ? part('Findings', `<p>${esc(r.report.findings)}</p>`) + part('Conclusion', `<p><b>${esc(r.report.conclusion)}</b></p>`) : part('Result', `<p>${esc(r.result)}</p>`);
  return sheetOf(r.hospital, r.name, who + main + part('In plain words', r.plain ? `<p>${esc(r.plain)}</p>` : '') + part('Pictures', pictures.length ? `<div class="pics">${pictures.map(x => `<img alt="Picture from the scan" src="data:${esc(x.mime)};base64,${esc(x.data)}">`).join('')}</div>` : '')
    + (r.versions.length ? part('Corrected', r.versions.map((v: Rec) => `<p>${esc(day(v.changedAt))}: ${esc(v.reason)}. Before: ${esc(v.result)}</p>`).join('')) : '')
    + (r.signedBy ? `<div class="sign"><div>${esc(r.signedBy.name)}<br>${esc(r.signedBy.title)}</div></div>` : `<footer>Entered by ${esc(r.enteredBy?.name ?? 'the hospital')}. No second person has checked this report.</footer>`));
}

export const payslip = (h: { hospital: string; address?: string | null; phone?: string | null }, who: string, job: string, s: Rec, month: string) => sheetOf({ name: h.hospital, address: h.address, phone: h.phone }, `Payslip, ${month}`,
  `<dl>${rows([['Name', who], ['Job', job], ['Paid on', day(s.paid_at)]])}</dl>${part('Salary', `<table class="sum"><tr><td>Monthly salary</td><td class="n">${esc(rupees(s.basic))}</td></tr>${s.unpaid_days ? `<tr><td>${esc(s.unpaid_days)} unpaid days of ${esc(s.days)}</td><td class="n">${esc(rupees(-Math.round(s.basic * s.unpaid_days / s.days)))}</td></tr>` : ''}${s.extra ? `<tr><td>Added</td><td class="n">${esc(rupees(s.extra))}</td></tr>` : ''}${s.cut ? `<tr><td>Taken off</td><td class="n">${esc(rupees(-s.cut))}</td></tr>` : ''}<tr class="t"><td>Paid to you</td><td class="n">${esc(rupees(s.net))}</td></tr></table>`)}${s.note ? part('Note', `<p>${esc(s.note)}</p>`) : ''}`);
