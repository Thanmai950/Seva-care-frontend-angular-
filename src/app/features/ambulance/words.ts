/** Said the short way, for the people who read it in a hurry. */
const AWAKE: Record<string, string> = { yes: 'Awake', drowsy: 'Sleepy, confused', no: 'Not awake' }, BREATH: Record<string, string> = { well: 'breathing well', hard: 'breathing with difficulty', no: 'not breathing' };
export const stateLine = (s: any) => [AWAKE[s.awake], BREATH[s.breathing], s.bleeding && 'bleeding a lot', s.pulse != null && `pulse ${s.pulse}`, s.spo2 != null && `oxygen ${s.spo2}%`].filter(Boolean).join(', ') + (s.note ? `. ${s.note}` : '');
export const badState = (s: any) => !!s && (s.awake !== 'yes' || s.breathing !== 'well' || s.bleeding);
export const KIND: Record<string, string> = { transport: 'Patient transport', basic: 'Oxygen and first aid', icu: 'Intensive care' };
export const STATUS: Record<string, string> = { asked: 'Not sent yet', sent: 'Driver told', going: 'Going to the patient', there: 'With the patient', moving: 'Patient inside', done: 'Finished' };
export const MOVE: Record<string, string> = { walk: 'Walks', wheelchair: 'Wheelchair', stretcher: 'Lying down' };
