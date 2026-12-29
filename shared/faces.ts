/** Drawn portraits for the invented people of the sample hospital. Real people are shown by their initials. */
export type Shape = readonly [path: string, fill: string, stroke?: string, width?: number];
export const FACE_BOX = [30, 8, 140, 150] as const, BUST_BOX = [0, 0, 200, 220] as const;

const round = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const SKIN = ['#C98A5E', '#B97A4F', '#A86B42', '#D39B70'], CLOTH = ['#F08A5D', '#4B5B9A', '#3E8E7E', '#7B6BD6', '#D9668B', '#5B78C7', '#C78B3B', '#2D8FA8'];
type Hair = 'bun' | 'long' | 'short' | 'bald' | 'scarf';
type Look = [hair: Hair, skin: number, wear: 'coat' | 'scrubs' | 'suit' | number, grey?: 'grey', glasses?: 'glasses'];
/** Hair, skin, clothes. A number picks an everyday colour. */
const LOOKS: Record<string, Look> = {
  'Raghunath Pai': ['bald', 0, 'suit', 'grey'], 'Sudha Raman': ['bun', 1, 'suit', 'grey', 'glasses'], 'Zubeda Merchant': ['scarf', 3, 'suit'], 'Thomas Kurian': ['short', 1, 'suit', 'grey', 'glasses'], 'Imran Sheikh': ['short', 3, 1],
  'Dr Meera Nair': ['bun', 0, 'coat'], 'Dr Arjun Rao': ['short', 1, 'coat', undefined, 'glasses'], 'Dr Fathima Begum': ['scarf', 3, 'coat'], 'Dr Vikram Shetty': ['bald', 2, 'coat', 'grey'],
  'Lakshmi Prasad': ['bun', 2, 'scrubs'], 'Kavya Reddy': ['long', 0, 1], 'Joseph Mathew': ['short', 2, 5], 'Neha Kulkarni': ['long', 3, 3], 'Ravi Teja': ['short', 0, 'scrubs'], 'Anita Das': ['long', 1, 'coat', undefined, 'glasses'], 'Manju Gowda': ['short', 2, 2],
  'Suresh Kumar': ['bald', 1, 5, 'grey'], 'Divya Suresh': ['long', 0, 0], 'Arun Suresh': ['short', 1, 2], 'Asha Menon': ['long', 3, 3], 'Latha Rao': ['bun', 0, 4], 'Gopal Hegde': ['bald', 1, 6, 'grey', 'glasses'], 'Rukmini Bai': ['bun', 2, 4, 'grey', 'glasses'],
  'Faisal Khan': ['short', 3, 7], 'Mary D’Souza': ['long', 1, 5], 'Harish Patil': ['short', 2, 0], 'Prakash Iyer': ['short', 1, 5, 'grey', 'glasses'], 'Shabana Khan': ['scarf', 3, 4], 'Naveen Bhat': ['short', 2, 2], 'Nandini Shenoy': ['long', 0, 7], 'Imtiaz Ali': ['bald', 3, 1, 'grey'],
  'Savitha Kamath': ['bun', 1, 3], 'George Fernandes': ['short', 2, 6, 'grey'], 'Pooja Desai': ['long', 3, 0],
};

export const faceNames = Object.keys(LOOKS);
export function faceOf(name: string): Shape[] | null {
  const look = Object.hasOwn(LOOKS, name) ? LOOKS[name] : null;
  if (!look) return null;
  const [hair, tone, wear, grey, glasses] = look, skin = SKIN[tone], dark = grey ? '#8B8580' : '#2A1D1A', out: Shape[] = [], bald = hair === 'bald';
  const coat = wear === 'coat' ? '#FFFFFF' : wear === 'scrubs' ? '#5DB8B0' : wear === 'suit' ? '#2D3448' : CLOTH[wear], shirt = wear === 'coat' ? ['#7FB2FF', '#9FD6C4', '#C7B7F2', '#F2A7B8'][tone] : wear === 'scrubs' ? '#E4F6F4' : '#FFFFFF';
  if (hair === 'long') out.push(['M58 78C54 20 146 20 142 78L150 150H50Z', dark]);
  if (hair === 'bun') out.push([round(100, 20, 17), dark]);
  if (hair === 'scarf') out.push(['M52 84C46 14 154 14 148 84L156 158H44Z', coat === '#FFFFFF' ? '#2F6FB5' : '#7A4DB0']);
  out.push(['M84 108H116V148H84Z', skin], ['M84 122Q100 138 116 122V132Q100 146 84 132Z', '#0000001A']);
  out.push(['M18 220C18 170 44 154 80 146L100 168L120 146C156 154 182 170 182 220Z', coat], ['M80 146L100 190L120 146L112 142H88Z', shirt]);
  if (wear === 'coat') out.push(['M80 146L68 168L88 178L100 200L112 178L132 168L120 146L100 196Z', '#E3EAF6']);
  if (wear === 'coat' || wear === 'scrubs') out.push(['M78 150C70 178 78 192 88 196M122 150C130 172 128 182 126 190', 'none', '#33415C', 5], [round(126, 196, 8), '#33415C'], [round(126, 196, 3.5), '#C9D3E6']);
  if (hair !== 'scarf') out.push([round(62, 84, 8, 11), skin], [round(138, 84, 8, 11), skin]);
  out.push(['M64 70C64 34 136 34 136 70V86C136 112 118 126 100 126C82 126 64 112 64 86Z', skin]);
  if (hair === 'short') out.push(['M60 76C54 26 88 18 106 20C138 20 146 48 140 76C136 62 130 54 122 52C104 58 82 56 72 52C66 58 62 66 60 76Z', dark]);
  if (hair === 'bun' || hair === 'long') out.push(['M60 80C54 32 82 24 100 24C118 24 146 32 140 80C136 62 122 52 104 42C92 54 70 60 60 80Z', dark]);
  if (hair === 'scarf') out.push(['M56 92C50 22 150 22 144 92C140 62 128 50 100 50C72 50 60 62 56 92Z', coat === '#FFFFFF' ? '#3F82CC' : '#8E63C4'], ['M62 96C62 126 84 140 100 140C116 140 138 126 138 96C142 130 128 158 100 158C72 158 58 130 62 96Z', coat === '#FFFFFF' ? '#3F82CC' : '#8E63C4']);
  if (bald) out.push(['M60 82C58 66 60 58 66 52C66 64 64 72 62 84ZM140 82C142 66 140 58 134 52C134 64 136 72 138 84Z', dark], ['M82 106Q100 96 118 106Q110 112 100 110Q90 112 82 106Z', dark]);
  out.push([round(84, 84, 4), '#1F1A24'], [round(116, 84, 4), '#1F1A24'], ['M76 74Q84 69 91 73M109 73Q116 69 124 74', 'none', '#2A1D1A', 3], [bald ? 'M88 112Q100 119 112 112' : 'M88 104Q100 114 112 104', 'none', '#8C3B33', 3.5]);
  if (glasses) out.push([`${round(84, 85, 12)}${round(116, 85, 12)}M96 84H104`, 'none', '#33415C', 3]);
  return out;
}
export const initials = (name: string) => name.replace(/^Dr\.? /, '').split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase();
/** Calm backgrounds for initials and portraits. The same name always gets the same one. */
export const TINTS = ['#DCE8FF', '#DDF3E8', '#FFE7CF', '#ECE4FF', '#FFE0E8', '#D8F1F5'];
export const tintOf = (name: string) => TINTS[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
