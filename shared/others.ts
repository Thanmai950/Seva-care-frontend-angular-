import { fail, type Others } from './kernel';

/** Two invented hospitals, so that bringing a record can be tried in the sample hospital. */
export const SAMPLE_CODE = '11111-11111';
const at = (place: string, doctor: string) => (day: string, kind: string, title: string, detail: string, flagged = false) => ({ day, kind, title, detail, place, doctor, flagged });
const city = at('City Care Hospital', 'Dr Nisha Kapoor'), eye = at('Sunrise Eye Centre', 'Dr Peter Dsouza');
const SAMPLE: Record<string, unknown[]> = {
  city: [
    city('2025-08-19', 'visit', 'Yearly health check', 'Everything is well. Come again in one year'),
    city('2025-08-19', 'test', 'Vitamin D', '18 ng/mL. A little low. Take the weekly tablet for eight weeks', true),
    city('2024-06-03', 'visit', 'Sprained ankle', 'No broken bone. Rest and a support bandage for two weeks'),
    city('2024-06-03', 'test', 'Ankle X-ray', 'No fracture'),
    city('2023-10-12', 'vaccine', 'Flu vaccine', 'Given in the left arm'),
  ],
  eye: [
    eye('2025-02-07', 'visit', 'Eye check', 'Healthy eyes. Glasses for reading'),
    eye('2025-02-07', 'test', 'Eye pressure', '15 mmHg in both eyes, which is normal'),
  ],
};
export const sampleOthers: Others = {
  list: [{ id: 'city', name: 'City Care Hospital' }, { id: 'eye', name: 'Sunrise Eye Centre' }],
  // City Care always has an ambulance free. Its trip moves on by itself with the clock.
  near: async () => [{ id: 'city', name: 'City Care Hospital', phone: '080 4000 0200', address: '3 Park Street, Bengaluru', lat: 12.979, lng: 77.59, free: 1, icu: 2 }, { id: 'eye', name: 'Sunrise Eye Centre', phone: '080 4000 0300', address: '88 Temple Road, Bengaluru', lat: 12.945, lng: 77.642, free: 0, icu: 0 }],
  send: async (id, _ask, now) => ({ ref: `${id}.${now}` }),
  follow: async (_id, ref, now) => {
    const from = Number(ref.split('.')[1]), min = (now - from) / 60_000, t = (n: number) => (min >= n ? from + n * 60_000 : null);
    return { status: min < .3 ? 'asked' : min < 1 ? 'sent' : min < 10 ? 'going' : min < 14 ? 'there' : min < 24 ? 'moving' : 'done', vehicle: min < .3 ? null : 'KA 03 CC 4417', kind: 'basic', driver: min < .3 ? null : 'Naresh Kumar', driverPhone: '9845000417', etaAt: min < .3 ? null : min < 10 ? from + 10 * 60_000 : min >= 14 && min < 24 ? from + 24 * 60_000 : null, goingAt: t(1), thereAt: t(10), movingAt: t(14), doneAt: t(24), ready: min >= 16 ? 'Emergency, door 2' : null };
  },
  cancel: async () => ({}),
  open: async (id, code) => code === SAMPLE_CODE.replace('-', '') ? { patient: null, items: SAMPLE[id] } : fail('This code does not work. In the sample hospital the code is always ' + SAMPLE_CODE, 'not_found', 404),
};
