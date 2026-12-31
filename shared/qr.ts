/**
 * A small QR code for a hospital number, a token or a pass: up to 26 plain characters, version 2, level M.
 * Any scanner at a desk types the text into the search box, so it needs no machine of its own.
 */
const SIZE = 25, DATA = 28, CHECK = 16;

/** The dark squares of the code, row by row. */
export function qr(text: string): boolean[][] {
  const bytes = [...text].map(c => c.charCodeAt(0) & 255).slice(0, 26), bits: number[] = [];
  const put = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, DATA * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const words: number[] = []; for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let pad = 0xec; words.length < DATA; pad ^= 0xec ^ 0x11) words.push(pad);
  const all = [...words, ...checks(words)];

  const grid: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const square = (r: number, c: number, dark: (dr: number, dc: number) => boolean, n: number) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (grid[r + i] && r + i >= 0 && c + j >= 0 && c + j < SIZE) grid[r + i][c + j] = dark(i, j); };
  const ring = (i: number, j: number, mid: number) => Math.max(Math.abs(i - mid), Math.abs(j - mid));
  for (const [r, c] of [[-1, -1], [-1, SIZE - 8], [SIZE - 8, -1]]) square(r, c, (i, j) => [0, 1, 3].includes(ring(i, j, 4)), 9);
  square(16, 16, (i, j) => ring(i, j, 2) !== 1, 5);
  for (let i = 8; i < SIZE - 8; i++) { grid[6][i] = i % 2 === 0; grid[i][6] = i % 2 === 0; }
  // Level M with the first mask, written twice.
  const form = '101010000010010';
  for (let i = 0; i < 15; i++) {
    const on = form[i] === '1';
    if (i < 6) grid[8][i] = on; else if (i === 6) grid[8][7] = on; else if (i === 7) grid[8][8] = on; else if (i === 8) grid[7][8] = on; else grid[14 - i][8] = on;
    if (i < 7) grid[SIZE - 1 - i][8] = on; else grid[8][SIZE - 15 + i] = on;
  }
  grid[SIZE - 8][8] = true;
  let n = 0, up = true;
  for (let c = SIZE - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let k = 0; k < SIZE; k++) for (const x of [c, c - 1]) { const r = up ? SIZE - 1 - k : k; if (grid[r][x] === null) { const bit = n < all.length * 8 && ((all[n >> 3] >> (7 - (n & 7))) & 1) === 1; n++; grid[r][x] = bit !== ((r + x) % 2 === 0); } }
    up = !up;
  }
  return grid as boolean[][];
}

/** One path for an SVG or a canvas, one unit for each square. */
export const qrPath = (text: string) => qr(text).map((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '').join('')).join('');

/** Reed-Solomon check bytes. */
function checks(data: number[]): number[] {
  const times = (a: number, b: number) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = a << 1 ^ (a & 128 ? 0x11d : 0); } return r; };
  let gen = [1];
  for (let i = 0, root = 1; i < CHECK; i++, root = times(root, 2)) { const next = Array(gen.length + 1).fill(0); gen.forEach((g, k) => { next[k] ^= g; next[k + 1] ^= times(g, root); }); gen = next; }
  const rest = [...data, ...Array(CHECK).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) gen.forEach((g, k) => { rest[i + k] ^= times(g, f); }); }
  return rest.slice(data.length);
}
