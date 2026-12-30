/** The letters shown for a person, in a circle. */
export const initials = (name: string) => name.replace(/^Dr\.? /, '').split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase();
