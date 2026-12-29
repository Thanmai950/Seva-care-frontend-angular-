export const GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export const BLOOD_PARTS = ['red', 'whole', 'plasma', 'platelets'] as const;
const abo = (g: string) => g.slice(0, -1).replace('O', '').split(''), has = (a: string[], b: string[]) => b.every(x => a.includes(x));

/** Which bags may be offered for a patient's tested group. The lab's own crossmatch still decides. */
export function compatible(patient: string, bag: string, part: string) {
  if (part === 'whole') return patient === bag;
  // Plasma and platelets carry the giver's antibodies, so the rule for A and B runs the other way round.
  if (part !== 'red') return has(abo(bag), abo(patient));
  return has(abo(patient), abo(bag)) && (patient.endsWith('+') || bag.endsWith('-'));
}
