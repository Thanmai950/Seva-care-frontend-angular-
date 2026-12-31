/**
 * What comes off a month's salary by law, and what the hospital adds. All money is in paise.
 *
 * The figures are India's, as they stood in December 2026: PF 12% each on wages up to ₹25,000 (since 17 September 2026),
 * ESI 0.75% and 3.25% for wages up to ₹21,000, Karnataka's professional tax, and income tax by the new regime for 2026-27.
 * A hospital can change the limits. Its accountant has to confirm them before real salaries are paid.
 */
export interface PayRules { pf: boolean; esi: boolean; pt: boolean; tax: boolean; /** Part of the salary that counts as wages for PF and ESI, in percent. The law wants at least half. */ wages: number; pf_max: number; esi_max: number; pt_from: number; pt_month: number; pt_feb: number }
export const PAY_RULES: PayRules = { pf: true, esi: true, pt: true, tax: true, wages: 50, pf_max: 25000_00, esi_max: 21000_00, pt_from: 25000_00, pt_month: 200_00, pt_feb: 300_00 };
export const NO_RULES: PayRules = { ...PAY_RULES, pf: false, esi: false, pt: false, tax: false };

const SLABS: [upTo: number, percent: number][] = [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [Infinity, 30]];
/** Income tax for a year on a salary, in rupees: new regime, standard deduction ₹75,000, nothing up to ₹12 lakh, 4% cess. Surcharge above ₹50 lakh is left to the accountant. */
export function yearTax(salary: number) {
  const income = Math.max(0, salary - 75000);
  if (income <= 1200000) return 0;
  let tax = 0, from = 0;
  for (const [to, percent] of SLABS) { if (income > from) tax += (Math.min(income, to) - from) * percent / 100; from = to; }
  // Just above ₹12 lakh, the tax is never more than what was earned above it.
  return Math.round(Math.min(tax, income - 1200000) * 1.04);
}

export interface PayInput { basic: number; unpaid_days: number; extra: number; cut: number; /** Income tax typed by the administrator instead of the estimate. */ tax_set?: number | null }
const rupee = (paise: number) => Math.round(paise / 100) * 100;
export function workOut(r: PayRules, month: string, days: number, x: PayInput) {
  const unpaid = Math.round(x.basic * x.unpaid_days / days), earned = x.basic - unpaid, gross = earned + x.extra;
  const wages = Math.round(earned * r.wages / 100), full = x.basic * r.wages / 100, base = Math.min(wages, r.pf_max), insured = r.esi && full <= r.esi_max;
  const pf = r.pf ? rupee(base * .12) : 0, esi = insured ? Math.ceil(wages * .0075 / 100) * 100 : 0;
  const pt = r.pt && gross >= r.pt_from ? (month.endsWith('-02') ? r.pt_feb : r.pt_month) : 0;
  const tax = x.tax_set ?? (r.tax ? Math.round(yearTax(x.basic * 12 / 100) / 12) * 100 : 0);
  return { unpaid, gross, pf, esi, pt, tax, er_pf: pf, er_esi: insured ? Math.ceil(wages * .0325 / 100) * 100 : 0, net: gross - x.cut - pf - esi - pt - tax };
}
