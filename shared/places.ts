/** Distance and time on the road, worked out without a map service. Good enough to choose the nearest hospital, never shown as exact. */
export interface Place { lat: number; lng: number }
const rad = (d: number) => d * Math.PI / 180;
/** Roads are longer than a straight line, so the straight line counts 1.3 times. */
export function roadKm(a: Place, b: Place) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(Math.min(1, h))) * 13) / 10;
}
/** About 25 km an hour in a city, and two minutes to get going. */
export const roadMinutes = (km: number) => Math.max(3, Math.round(2 + km * 2.4));
export const placeOf = (x: { lat?: number | null; lng?: number | null } | null | undefined): Place | null => x?.lat != null && x.lng != null ? { lat: x.lat, lng: x.lng } : null;
/** Where the sample hospital's callers are, so that distances make sense wherever the sample is opened. */
export const SAMPLE_HOSPITAL: Place = { lat: 12.966, lng: 77.601 }, SAMPLE_CALLER: Place = { lat: 12.955, lng: 77.612 };
