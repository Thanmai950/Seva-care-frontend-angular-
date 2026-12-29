import type { Row } from './schema';

const MEASURES = ['sys', 'pulse', 'spo2', 'temp', 'pain'] as const;
/** The newest value of each measure, from readings sorted newest first. A quick pulse check must not hide a low oxygen reading. */
export function latestVitals(rows: Row[]): Row | null {
  if (!rows.length) return null;
  const out: Row = { created_at: rows[0]!.created_at, at: {} };
  for (const m of MEASURES) {
    const r = rows.find(x => x[m] != null);
    if (!r) continue;
    out[m] = r[m]; out.at[m] = r.created_at;
    if (m === 'sys') out.dia = r.dia;
  }
  return out;
}
