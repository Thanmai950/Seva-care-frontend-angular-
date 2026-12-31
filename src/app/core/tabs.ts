import type { Word } from '@server/words';
import type { IconName } from '../ui/icons';
import type { Out } from './api';
import type { Hat } from './session';

export interface Tab { key: string; label: string; icon: IconName; group: Group }
export type Group = 'Hospital' | 'Money' | 'People' | 'You';
export const GROUPS: Group[] = ['Hospital', 'Money', 'People', 'You'];

/** Words that patients and ward support see are translated. The desks are in English. */
const TABS = {
  home: ['t:home', 'home', 'You'], book: ['t:bookVisit', 'calendar', 'You'], emergency: ['t:ambulance', 'ambulance', 'You'], profile: ['t:profile', 'user', 'You'], bill: ['t:bill', 'bill', 'You'], care: ['t:records', 'file', 'You'], help: ['t:help', 'question', 'You'], family: ['t:family', 'family', 'You'],
  tasks: ['t:tasks', 'tasks', 'Hospital'], ambulance: ['Ambulance', 'ambulance', 'Hospital'], trips: ['t:trips', 'ambulance', 'Hospital'], work: ['t:myWork', 'work', 'You'], patients: ['Patients', 'family', 'Hospital'], beds: ['Beds', 'bed', 'Hospital'], theatre: ['Theatre', 'theatre', 'Hospital'],
  desk: ['Front desk', 'staff', 'Hospital'], bookings: ['Bookings', 'calendar', 'Hospital'], bills: ['Bills', 'bill', 'Money'], claims: ['Claims', 'shield', 'Money'], insurers: ['Insurers', 'staff', 'Money'], company: ['Claims', 'shield', 'Money'], payouts: ['Payments', 'wallet', 'Money'],
  results: ['Reports', 'file', 'Hospital'], samples: ['Samples', 'lab', 'Hospital'], ranges: ['Test ranges', 'setup', 'Hospital'], orders: ['Medicines', 'pill', 'Hospital'], stock: ['Stock', 'box', 'Hospital'], blood: ['Blood bank', 'blood', 'Hospital'], today: ['Today', 'home', 'Hospital'], reports: ['Reports', 'chart', 'Hospital'], votes: ['Votes', 'vote', 'Hospital'],
  approvals: ['Approvals', 'check', 'Money'], salaries: ['Salaries', 'wallet', 'Money'], spending: ['Spending', 'price', 'Money'], staff: ['Staff', 'staff', 'People'], rota: ['Rota', 'clock', 'People'], activity: ['Activity', 'log', 'People'], setup: ['Setup', 'setup', 'Hospital'],
} satisfies Record<string, [string, IconName, Group]>;
type Key = keyof typeof TABS;

const ROLE: Record<string, Key[]> = {
  doctor: ['patients', 'results', 'theatre', 'tasks', 'ambulance', 'work'], nurse: ['patients', 'samples', 'tasks', 'beds', 'ambulance', 'theatre', 'rota', 'work'], support: ['tasks', 'beds', 'work'], driver: ['trips', 'work'],
  reception: ['desk', 'ambulance', 'bookings', 'beds', 'bills', 'tasks', 'work'], billing: ['bills', 'tasks', 'work'], insurance: ['claims', 'insurers', 'tasks', 'work'], insurer: ['company', 'payouts'],
  pharmacy: ['orders', 'stock', 'tasks', 'work'], lab: ['orders', 'blood', 'ranges', 'tasks', 'work'], imaging: ['orders', 'tasks', 'work'], board: ['today', 'reports', 'votes'],
  chairman: ['today', 'approvals', 'reports', 'votes', 'staff', 'salaries', 'spending', 'rota', 'activity'],
  admin: ['today', 'setup', 'staff', 'approvals', 'salaries', 'spending', 'reports', 'rota', 'theatre', 'beds', 'ranges', 'activity', 'work'],
};
const NEEDS: Partial<Record<Key, string>> = { blood: 'blood', results: 'lab', samples: 'lab', ranges: 'lab', beds: 'wards', theatre: 'theatre', ambulance: 'ambulance' };

function keysFor(hat: Hat | null, info: Out<'public.info'> | null): Key[] {
  if (!hat) return [];
  if (hat.type !== 'staff') return ['home', 'book', 'emergency', ...(hat.type === 'patient' || hat.canMedical ? ['care' as const] : []), ...(hat.type === 'patient' || hat.canPay ? ['bill' as const] : []), 'help', 'family', 'profile'];
  const mine = (ROLE[hat.role!] ?? []).filter(k => !NEEDS[k] || (info?.parts as string[] | undefined)?.includes(NEEDS[k]!) !== false);
  // A radiologist or pathologist starts at the reports to sign.
  if (hat.signs?.length && mine.includes('results')) return ['results', ...mine.filter(k => k !== 'results')];
  // A hospital that is not set up yet starts at Setup.
  return hat.role === 'admin' && info && !info.ready ? ['setup', ...mine.filter(k => k !== 'setup')] : mine;
}
/** Each person gets a short menu made for their job, never the whole hospital. */
export const tabsFor = (hat: Hat | null, info: Out<'public.info'> | null, t: (k: Word) => string): Tab[] => keysFor(hat, info).map(key => {
  const [label, icon, group] = TABS[key], other = key === 'orders' && hat?.role === 'lab' ? ['Tests', 'lab'] as const : key === 'orders' && hat?.role === 'imaging' ? ['Scans', 'scan'] as const : key === 'staff' && hat?.role === 'chairman' ? ['People', icon] as const : null;
  return { key, group, icon: other?.[1] ?? icon, label: other?.[0] ?? (label.startsWith('t:') ? t(label.slice(2) as Word) : label) };
});
/** The few that fit along the bottom of a phone. A family reaches the others from Home and Profile, staff from More. */
export const barOf = (tabs: Tab[], hat: Hat | null, t: (k: Word) => string): Tab[] => {
  if (hat?.type === 'staff') return tabs.length > 5 ? tabs.slice(0, 4) : tabs;
  const has = (k: string) => tabs.find(x => x.key === k), short = has('book');
  return [has('home'), short && { ...short, label: t('book') }, has('care') ?? has('bill'), has('profile')].filter(x => !!x);
};
/** Where this person starts. Someone who is not known here yet tells us who they are first. */
export const firstPath = (hat: Hat | null, info: Out<'public.info'> | null) => '/' + (keysFor(hat, info)[0] ?? 'register');
export const mayOpen = (hat: Hat | null, info: Out<'public.info'> | null, name: string) => { const key = name === 'life' ? 'care' : name; const keys: string[] = keysFor(hat, info); return keys.length ? keys.includes(key) : key === 'register' || key === 'emergency'; };
