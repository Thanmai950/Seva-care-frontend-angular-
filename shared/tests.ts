import type { Row } from './schema';

/**
 * What each test measures, and what each kind of scan needs. A hospital's own lab can change any of it in the app; these are the values it starts from.
 * Adult ranges: NBME Laboratory Reference Values (2024), except urea, LDL, CRP and vitamin D, which use values common in Indian labs.
 * Dangerous values: University of Iowa pathology handbook. Every lab has to confirm both for its own machines.
 */
export interface Measure { key: string; name: string; unit: string; low: number | null; high: number | null; /** When the usual range is different for women. */ female?: [number | null, number | null]; critLow?: number | null; critHigh?: number | null; /** The answer is a word, such as Negative, and this is the usual one. */ usual?: string }
export type Prep = 'none' | 'fasting' | 'full_bladder' | 'no_metal';
export type Machine = 'xray' | 'ct' | 'mri' | 'usg' | 'ecg' | 'other';
export interface Form { sample: string | null; prep: Prep; measures: Measure[]; machine: Machine | null; /** The hospital's own lab has checked it. */ confirmed: boolean }

const m = (key: string, name: string, unit: string, low: number | null, high: number | null, x: Partial<Measure> = {}): Measure => ({ key, name, unit, low, high, ...x });
const M = {
  hb: m('hb', 'Haemoglobin', 'g/dL', 13.5, 17.5, { female: [12, 16], critLow: 7, critHigh: 22 }), rbc: m('rbc', 'Red cells', 'million/µL', 4.3, 5.9, { female: [3.5, 5.5] }), wbc: m('wbc', 'White cells', 'per µL', 4500, 11000, { critLow: 1000, critHigh: 50000 }),
  plt: m('plt', 'Platelets', 'per µL', 150000, 400000, { critLow: 10000, critHigh: 1000000 }), hct: m('hct', 'Packed cell volume', '%', 41, 53, { female: [36, 46] }), mcv: m('mcv', 'Red cell size (MCV)', 'fL', 80, 100), esr: m('esr', 'ESR', 'mm/hour', 0, 15, { female: [0, 20] }),
  sugar: m('sugar', 'Fasting sugar', 'mg/dL', 70, 100, { critLow: 50, critHigh: 450 }), random: m('random', 'Sugar, any time', 'mg/dL', 70, 140, { critLow: 50, critHigh: 450 }), hba1c: m('hba1c', 'HbA1c, three-month sugar', '%', null, 6),
  creat: m('creat', 'Creatinine', 'mg/dL', 0.6, 1.2), urea: m('urea', 'Urea', 'mg/dL', 15, 40), uric: m('uric', 'Uric acid', 'mg/dL', 3, 8.2), na: m('na', 'Sodium', 'mEq/L', 136, 146, { critLow: 120, critHigh: 160 }), k: m('k', 'Potassium', 'mEq/L', 3.5, 5, { critLow: 2.8, critHigh: 6.2 }), cl: m('cl', 'Chloride', 'mEq/L', 95, 105), ca: m('ca', 'Calcium', 'mg/dL', 8.4, 10.2, { critLow: 6, critHigh: 13 }),
  bili: m('bili', 'Bilirubin, total', 'mg/dL', 0.1, 1), dbili: m('dbili', 'Bilirubin, direct', 'mg/dL', 0, 0.3), alt: m('alt', 'ALT (SGPT)', 'U/L', 10, 40), ast: m('ast', 'AST (SGOT)', 'U/L', 12, 38), alp: m('alp', 'Alkaline phosphatase', 'U/L', 25, 100), alb: m('alb', 'Albumin', 'g/dL', 3.5, 5.5), prot: m('prot', 'Total protein', 'g/dL', 6, 7.8),
  chol: m('chol', 'Total cholesterol', 'mg/dL', null, 200), ldl: m('ldl', 'LDL cholesterol', 'mg/dL', null, 130), hdl: m('hdl', 'HDL cholesterol', 'mg/dL', 40, null), tg: m('tg', 'Triglycerides', 'mg/dL', null, 150),
  tsh: m('tsh', 'TSH', 'µIU/mL', 0.4, 4), t3: m('t3', 'T3', 'ng/dL', 100, 200), t4: m('t4', 'T4', 'µg/dL', 5, 12), crp: m('crp', 'CRP', 'mg/L', null, 6), vitd: m('vitd', 'Vitamin D', 'ng/mL', 30, 100), trop: m('trop', 'Troponin I', 'ng/mL', null, 0.04),
  usugar: m('usugar', 'Sugar in urine', '', null, null, { usual: 'Negative' }), uprot: m('uprot', 'Protein in urine', '', null, null, { usual: 'Negative' }), upus: m('upus', 'Pus cells', 'per field', 0, 5), urbc: m('urbc', 'Red cells in urine', 'per field', 0, 2),
  dengue: m('dengue', 'Dengue NS1', '', null, null, { usual: 'Negative' }), malaria: m('malaria', 'Malaria parasite', '', null, null, { usual: 'Not seen' }),
};
const lab = (name: RegExp, measures: Measure[], sample = 'Blood', prep: Prep = 'none') => ({ name, form: { sample, prep, measures, machine: null } });
const scan = (name: RegExp, machine: Machine, prep: Prep = 'none') => ({ name, form: { sample: null, prep, measures: [], machine } });
/** Found by the test's own name, so a price list pasted from a spreadsheet is ready to use. The first match wins. */
const LAB = [
  lab(/blood count|cbc|hemogram|haemogram/i, [M.hb, M.rbc, M.hct, M.mcv, M.wbc, M.plt]), lab(/\bcrp\b|c.reactive/i, [M.crp]), lab(/hba1c|glyc/i, [M.hba1c]), lab(/(sugar|glucose).*(random|after|pp)|\brbs\b|\bppbs\b/i, [M.random]), lab(/sugar|glucose|\bfbs\b/i, [M.sugar], 'Blood', 'fasting'),
  lab(/kidney|renal|\bkft\b|\brft\b|creatinine/i, [M.creat, M.urea, M.uric, M.na, M.k, M.cl]), lab(/liver|\blft\b/i, [M.bili, M.dbili, M.alt, M.ast, M.alp, M.alb, M.prot]), lab(/lipid|cholesterol/i, [M.chol, M.ldl, M.hdl, M.tg], 'Blood', 'fasting'), lab(/thyroid|\btsh\b/i, [M.tsh, M.t3, M.t4]),
  lab(/electrolyte/i, [M.na, M.k, M.cl]), lab(/calcium/i, [M.ca]), lab(/vitamin d/i, [M.vitd]), lab(/troponin/i, [M.trop]), lab(/\besr\b/i, [M.esr]), lab(/uric/i, [M.uric]), lab(/dengue/i, [M.dengue, M.plt]), lab(/malaria/i, [M.malaria]), lab(/urine/i, [M.usugar, M.uprot, M.upus, M.urbc], 'Urine'),
];
const SCAN = [scan(/\bct\b|computed/i, 'ct'), scan(/\bmri\b|magnetic/i, 'mri', 'no_metal'), scan(/(ultrasound|\busg\b|sonograph).*(pelvi|pregnan)/i, 'usg', 'full_bladder'), scan(/(ultrasound|\busg\b|sonograph).*abdom/i, 'usg', 'fasting'), scan(/ultrasound|\busg\b|sonograph|doppler|\becho/i, 'usg'), scan(/\becg\b|\bekg\b/i, 'ecg'), scan(/x.?ray|mammogra/i, 'xray', 'no_metal')];
const other = (category: string): Form => ({ sample: category === 'lab' ? 'Blood' : null, prep: 'none', measures: [], machine: category === 'scan' ? 'other' : null, confirmed: false });

export function formOf(t: Row | null): Form {
  if (!t) return other('lab');
  if (t.form) return { ...other(t.category), ...t.form, confirmed: true };
  const found = (t.category === 'scan' ? SCAN : LAB).find(x => x.name.test(t.label));
  return found ? { ...found.form, confirmed: false } : other(t.category);
}

/** The range that fits this person. Someone whose sex is not known gets the wider of the two. */
export function rangeFor(x: Measure, sex: string | null): [number | null, number | null] {
  if (!x.female || sex === 'male') return [x.low, x.high];
  if (sex === 'female') return x.female;
  const wide = (a: number | null, b: number | null, f: (...n: number[]) => number) => (a == null || b == null ? null : f(a, b));
  return [wide(x.low, x.female[0], Math.min), wide(x.high, x.female[1], Math.max)];
}
export type Flag = '' | 'L' | 'H' | 'LL' | 'HH' | 'A';
/** One measured value with the range it was judged by, so an old report never changes when a range does. */
export interface Value { key: string; name: string; unit: string; value: string; num: number | null; low: number | null; high: number | null; critLow: number | null; critHigh: number | null; usual: string | null; flag: Flag }
export const numberIn = (s: string) => { const x = s.replace(/,/g, '').trim(); return /^[<>]?\s*-?\d+(\.\d+)?$/.test(x) ? Number(x.replace(/[<>\s]/g, '')) : null; };
export function judge(x: Measure, value: string, sex: string | null): Value {
  const [low, high] = rangeFor(x, sex), num = numberIn(value), critLow = x.critLow ?? null, critHigh = x.critHigh ?? null;
  const flag: Flag = x.usual ? (value.trim().toLowerCase() === x.usual.toLowerCase() ? '' : 'A') : num == null ? '' : critLow != null && num <= critLow ? 'LL' : critHigh != null && num >= critHigh ? 'HH' : low != null && num < low ? 'L' : high != null && num > high ? 'H' : '';
  return { key: x.key, name: x.name, unit: x.unit, value: value.trim(), num, low, high, critLow, critHigh, usual: x.usual ?? null, flag };
}
export const isCritical = (v: Value) => v.flag === 'LL' || v.flag === 'HH';
const n = (x: number) => (Number.isInteger(x) ? x.toLocaleString('en-IN') : String(x));
export const rangeText = (v: { low: number | null; high: number | null; usual?: string | null }) => v.usual ?? (v.low != null && v.high != null ? `${n(v.low)} to ${n(v.high)}` : v.high != null ? `below ${n(v.high)}` : v.low != null ? `above ${n(v.low)}` : '');
export const valueText = (v: { value: string; num: number | null }) => (v.num != null && /^\d+$/.test(v.value.replace(/,/g, '')) ? n(v.num) : v.value);
export const FLAG_WORD: Record<Flag, string> = { '': '', L: 'low', H: 'high', LL: 'very low', HH: 'very high', A: 'not usual' };
/** The whole result in one line, for lists, papers and phones that have not updated yet. */
export const lineOf = (vals: Value[]) => vals.map(v => `${v.name} ${valueText(v)}${v.unit ? ' ' + v.unit : ''}${rangeText(v) ? ` (${rangeText(v)})` : ''}${v.flag ? ', ' + FLAG_WORD[v.flag] : ''}`).join('. ');

export interface Question { key: string; text: string; /** What has to be true before the scan when the answer is yes. */ then: string }
/** Asked at the machine, before anything starts. */
export function questionsFor(machine: Machine | null, sex: string | null, years: number | null): Question[] {
  const mayBePregnant = sex !== 'male' && (years == null || (years >= 10 && years <= 55)), out: Question[] = [];
  if ((machine === 'xray' || machine === 'ct') && mayBePregnant) out.push({ key: 'pregnant', text: 'Is she pregnant, or could she be?', then: 'The doctor has decided that this scan is still needed' });
  if (machine === 'usg' && mayBePregnant) out.push({ key: 'form_f', text: 'Is she pregnant?', then: 'Form F is filled in and signed. The sex of the baby is never told or written' });
  if (machine === 'ct') out.push({ key: 'contrast', text: 'Will dye be used, and is there an allergy to it or a kidney problem?', then: 'The doctor knows and has agreed' });
  if (machine === 'mri') out.push({ key: 'metal', text: 'Is there a pacemaker, an implant or any metal in the body?', then: 'The radiologist has checked that it is safe' });
  return out;
}
