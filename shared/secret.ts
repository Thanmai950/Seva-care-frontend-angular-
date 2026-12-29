/** Passwords are kept only as a slow, salted hash (PBKDF2 with SHA-256), so a stolen database does not reveal them. */
const ROUNDS = 310_000;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
async function derive(password: string, salt: string, rounds: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: rounds }, key, 256));
}
export async function newPassword(password: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${ROUNDS}.${salt}.${await derive(password, salt, ROUNDS)}`;
}
/** Takes the same time when there is no password, so an answer does not show whether a number is registered. */
export async function passwordOk(password: string, stored: string | null | undefined) {
  const [rounds, salt, hash] = (stored ?? `${ROUNDS}.none.none`).split('.'), made = await derive(password, salt, Number(rounds));
  let off = made.length ^ hash.length;
  for (let i = 0; i < made.length; i++) off |= made.charCodeAt(i) ^ (hash.charCodeAt(i) || 0);
  return off === 0;
}
