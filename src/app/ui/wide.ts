import { signal } from '@angular/core';

const wideQuery = matchMedia('(min-width: 900px)');
/** True on tablets held sideways and on computers, where a list and its details fit side by side. */
export const wide = signal(wideQuery.matches);
wideQuery.addEventListener('change', e => wide.set(e.matches));
