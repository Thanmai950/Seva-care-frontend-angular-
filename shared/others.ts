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
  open: async (id, code) => code === SAMPLE_CODE.replace('-', '') ? { patient: null, items: SAMPLE[id] } : fail('This code does not work. In the sample hospital the code is always ' + SAMPLE_CODE, 'not_found', 404),
};
