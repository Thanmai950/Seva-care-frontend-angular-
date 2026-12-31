/** Money is whole paise, times are milliseconds, days are Indian calendar days. */
export const rupees = (paise: number) => (paise < 0 ? '−' : '') + '₹' + Math.abs(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: paise % 100 ? 2 : 0, minimumFractionDigits: paise % 100 ? 2 : 0 });
const IN = 'Asia/Kolkata';
export const clockTime = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IN });
export const dayName = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: IN });
export const dayTime = (ms: number) => `${dayName(ms)}, ${clockTime(ms)}`;
export const dateLabel = (day: string) => new Date(day + 'T06:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IN });
/** With the year, for dates of birth and old records. */
export const fullDate = (day: string) => new Date(day + 'T06:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IN });
export const isoDay = (ms: number) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const age = (dob: string | null) => dob ? Math.max(0, Math.floor((Date.now() - Date.parse(dob)) / 31_557_600_000)) : null;
export const minutesSince = (ms: number) => Math.max(0, Math.floor((Date.now() - ms) / 60_000));
/** The time alone for today, with the date for any other day. */
export const whenShort = (ms: number) => (isoDay(ms) === isoDay(Date.now()) ? clockTime(ms) : dayTime(ms));

export const readingsLine = (i: any) => [i.sys && `BP ${i.sys}/${i.dia ?? '–'}`, i.pulse && `pulse ${i.pulse}`, i.spo2 && `oxygen ${i.spo2}%`, i.temp && `${i.temp} °C`, i.pain != null && `pain ${i.pain}/10`].filter(Boolean).join(', ');
export const matches = (q: string, ...parts: unknown[]) => { const all = parts.filter(Boolean).join(' ').toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => all.includes(w)); };
export const roomName: Record<string, string> = { general: 'General ward', twin: 'Twin sharing', private: 'Private room', icu: 'Intensive care', deluxe: 'Deluxe room', nicu: 'Newborn intensive care', maternity: 'Maternity', emergency: 'Emergency', daycare: 'Day care' };
export const roleName: Record<string, string> = { chairman: 'Chairman', board: 'Board member', admin: 'Administrator', doctor: 'Doctor', nurse: 'Nurse', reception: 'Front desk', billing: 'Billing desk', insurance: 'Insurance desk', pharmacy: 'Pharmacy', lab: 'Lab', imaging: 'X-ray and scan', driver: 'Ambulance driver', support: 'Ward support', insurer: 'Insurance company' };
/** What someone typed as rupees, in paise. Not a number when it was not an amount. */
export const toPaise = (x: string) => Math.round(parseFloat(x.replace(/,/g, '')) * 100);
export const lower = (x: string) => x[0].toLowerCase() + x.slice(1);
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const dayPlus = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
export const WEEK = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun']] as const;
export const hoursLine = (h: any) => h.days ? `${h.days.length === 7 ? 'Every day' : WEEK.filter(([k]) => h.days.includes(Number(k))).map(x => x[1]).join(', ')}, ${h.from} to ${h.to}` : 'Every day';
export const monthName = (m: string) => new Date(m + '-15T06:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: IN });
