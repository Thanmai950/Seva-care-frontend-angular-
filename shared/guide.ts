import type { Word } from './words';

/** Three or four things worth knowing on the first day, in the order the work happens. */
export const STAFF: Record<string, string[]> = {
  doctor: ['Patients shows today’s tokens and your ward patients. Choose one to open the chart.', 'Order medicines and tests from the chart. An allergy stops the order until you decide.', 'When an outpatient is done, choose Finish visit. For a ward patient, choose Fit to go home, and every other desk is told at once.', 'My work has your hours and leave. Patients can only book inside your hours.'],
  nurse: ['Patients lists your wards. An orange mark means a dose is due.', 'Open a patient to add readings, notes and doses. This also works when the internet is down.', 'Tasks has calls from patients. Choose “I will do it” so nobody else walks there too.'],
  support: [],
  reception: ['Type a name or phone number to find someone, or choose New patient.', 'Check in people as they arrive. Their phone then shows their place in the queue.', 'For someone who cannot tell you their name, choose Emergency. They get a bed first and a name later.', 'Bookings shows the coming days. Move a booking there when a doctor is away.'],
  billing: ['Bills that need you are at the top.', 'Open a bill to add charges, take a payment or close the final bill.', 'Print or save any bill from the button at the top of it.'],
  insurance: ['Claims has three groups: for you to send, with the insurer, and answered.', 'Open a claim to see which papers are missing. Ask the family for them with one tap.', 'Send the request on the insurer’s site, then record it here. The clock starts for you and the family.'],
  pharmacy: ['New orders appear here by themselves, the oldest first.', 'Choose Given out when you hand over a medicine. The bill and the stock change by themselves.', 'Stock shows what to order at the top.'],
  lab: ['New tests appear here by themselves, the oldest first.', 'Choose Sample taken, then Enter result. The patient sees it at once.', 'Switch on “Outside the usual range” and the doctor is alerted.'],
  admin: ['Today shows who is waiting too long, and where.', 'Setup has your wards, prices, medicines and staff. Change them at any time.', 'Approvals has requests that need a decision. Salaries and Spending keep the money side.'],
  chairman: ['Today shows beds, waiting times and money as they are right now.', 'Approvals has everything above your limit, and the monthly salaries.', 'Votes sends a proposal to the board and counts the answers.'],
  board: ['Today and Reports show the hospital in totals. No patient is named.', 'Votes has proposals. You see the count after you vote.'],
};
export const PEOPLE: Word[] = ['g1', 'g2', 'g3'], SUPPORT: Word[] = ['gs1', 'gs2', 'gs3'];

export const guideFor = (hat: { type: string; role?: string }, t: (k: Word) => string) => hat.type !== 'staff' ? PEOPLE.map(k => t(k)) : hat.role === 'support' ? SUPPORT.map(k => t(k)) : STAFF[hat.role!] ?? [];
