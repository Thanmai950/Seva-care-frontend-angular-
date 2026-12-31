import { signal } from '@angular/core';

const wideQuery = matchMedia('(min-width: 900px)');
/** True on tablets held sideways and on computers, where a list and its details fit side by side. */
export const wide = signal(wideQuery.matches);
wideQuery.addEventListener('change', e => wide.set(e.matches));

const narrowQuery = matchMedia('(max-width: 759px)');
/** True where a table of a whole week does not fit, so it is shown one day at a time. */
export const narrow = signal(narrowQuery.matches);
narrowQuery.addEventListener('change', e => narrow.set(e.matches));
