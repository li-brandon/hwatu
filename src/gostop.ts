// Hwatu deck + Go-Stop scoring for one player's captured pile.
// No imports so `node --test` can run it directly.

export type CardType = 'gwang' | 'yeol' | 'tti' | 'pi' | 'ssangpi';

export interface Card {
  id: string;
  month: number;
  type: CardType;
  name: string;
}

export const MONTHS = [
  'Jan · Pine', 'Feb · Plum', 'Mar · Cherry', 'Apr · Wisteria', 'May · Iris', 'Jun · Peony',
  'Jul · Bush clover', 'Aug · Pampas', 'Sep · Chrysanthemum', 'Oct · Maple', 'Nov · Paulownia', 'Dec · Rain',
];

const c = (month: number, key: string, type: CardType, name: string): Card => ({
  id: `${String(month).padStart(2, '0')}-${key}`, month, type, name,
});
const pis = (month: number) => [c(month, 'pi1', 'pi', 'Pi'), c(month, 'pi2', 'pi', 'Pi')];

export const DECK: Card[] = [
  c(1, 'gwang', 'gwang', 'Crane & sun (Gwang)'), c(1, 'tti', 'tti', 'Red poem ribbon'), ...pis(1),
  c(2, 'yeol', 'yeol', 'Bush warbler'), c(2, 'tti', 'tti', 'Red poem ribbon'), ...pis(2),
  c(3, 'gwang', 'gwang', 'Cherry curtain (Gwang)'), c(3, 'tti', 'tti', 'Red poem ribbon'), ...pis(3),
  c(4, 'yeol', 'yeol', 'Cuckoo'), c(4, 'tti', 'tti', 'Grass ribbon'), ...pis(4),
  c(5, 'yeol', 'yeol', 'Bridge'), c(5, 'tti', 'tti', 'Grass ribbon'), ...pis(5),
  c(6, 'yeol', 'yeol', 'Butterflies'), c(6, 'tti', 'tti', 'Blue ribbon'), ...pis(6),
  c(7, 'yeol', 'yeol', 'Boar'), c(7, 'tti', 'tti', 'Grass ribbon'), ...pis(7),
  c(8, 'gwang', 'gwang', 'Full moon (Gwang)'), c(8, 'yeol', 'yeol', 'Geese'), ...pis(8),
  c(9, 'yeol', 'yeol', 'Sake cup'), c(9, 'tti', 'tti', 'Blue ribbon'), ...pis(9),
  c(10, 'yeol', 'yeol', 'Deer'), c(10, 'tti', 'tti', 'Blue ribbon'), ...pis(10),
  c(11, 'gwang', 'gwang', 'Phoenix (Gwang)'), c(11, 'ssangpi', 'ssangpi', 'Double pi'), ...pis(11),
  c(12, 'gwang', 'gwang', 'Rain man (Bi-gwang)'), c(12, 'yeol', 'yeol', 'Swallow'),
  c(12, 'tti', 'tti', 'Plain ribbon'), c(12, 'ssangpi', 'ssangpi', 'Double pi'),
];

export const CARD_BY_ID = new Map(DECK.map((card) => [card.id, card]));

const RAIN_GWANG = '12-gwang';
const SAKE_CUP = '09-yeol';
const GODORI = ['02-yeol', '04-yeol', '08-yeol'];
const RIBBON_SETS = [
  { name: 'Hongdan (red poem ribbons)', ids: ['01-tti', '02-tti', '03-tti'] },
  { name: 'Cheongdan (blue ribbons)', ids: ['06-tti', '09-tti', '10-tti'] },
  { name: 'Chodan (grass ribbons)', ids: ['04-tti', '05-tti', '07-tti'] },
];

export interface Line {
  category: string;
  points: number;
  why: string;
}

export interface ScoreResult {
  total: number;
  lines: Line[];
  notes: string[];
  counts: { gwang: number; yeol: number; tti: number; pi: number };
}

function scoreWith(ids: Set<string>, sakeAsPi: boolean): ScoreResult {
  const cards = [...ids].map((id) => CARD_BY_ID.get(id)).filter((x): x is Card => !!x);
  const has = (id: string) => ids.has(id);
  const lines: Line[] = [];
  const notes: string[] = [];

  // Gwang (brights)
  const gwang = cards.filter((x) => x.type === 'gwang').length;
  if (gwang === 5) lines.push({ category: 'Gwang', points: 15, why: 'All 5 brights (O-gwang) = 15' });
  else if (gwang === 4) lines.push({ category: 'Gwang', points: 4, why: '4 brights (Sa-gwang) = 4' });
  else if (gwang === 3 && has(RAIN_GWANG)) lines.push({ category: 'Gwang', points: 2, why: '3 brights including the Rain man (Bi-sam-gwang) = 2' });
  else if (gwang === 3) lines.push({ category: 'Gwang', points: 3, why: '3 brights without the Rain man (Sam-gwang) = 3' });

  // Yeol (animals)
  const yeolCards = cards.filter((x) => x.type === 'yeol' && !(sakeAsPi && x.id === SAKE_CUP));
  const yeol = yeolCards.length;
  if (yeol >= 5) lines.push({ category: 'Yeol', points: yeol - 4, why: `${yeol} animals: 5 = 1 pt, +1 for each extra` });
  if (GODORI.every(has)) lines.push({ category: 'Godori', points: 5, why: 'All 3 birds (Feb, Apr, Aug) = 5' });
  if (yeol >= 7) notes.push('7+ animals (Meong-ttarigi): many house rules double the final score.');

  // Tti (ribbons)
  const tti = cards.filter((x) => x.type === 'tti').length;
  if (tti >= 5) lines.push({ category: 'Tti', points: tti - 4, why: `${tti} ribbons: 5 = 1 pt, +1 for each extra` });
  for (const set of RIBBON_SETS) {
    if (set.ids.every(has)) lines.push({ category: 'Ribbon set', points: 3, why: `${set.name} = 3` });
  }

  // Pi (junk). Ssangpi counts double.
  const pi = cards.reduce((n, x) => n + (x.type === 'pi' ? 1 : x.type === 'ssangpi' ? 2 : 0), 0)
    + (sakeAsPi && has(SAKE_CUP) ? 2 : 0);
  if (pi >= 10) lines.push({ category: 'Pi', points: pi - 9, why: `${pi} junk (double pi count as 2): 10 = 1 pt, +1 for each extra` });
  if (sakeAsPi && has(SAKE_CUP)) notes.push('Sake cup (Sep animal) was counted as a double pi because it scores higher.');

  const total = lines.reduce((n, l) => n + l.points, 0);
  return { total, lines, notes, counts: { gwang, yeol, tti, pi } };
}

/** Score a captured pile. The Sep sake cup may count as an animal or a double pi; we pick the better one. */
export function score(ids: Iterable<string>): ScoreResult {
  const set = new Set([...ids].filter((id) => CARD_BY_ID.has(id)));
  const asYeol = scoreWith(set, false);
  if (!set.has(SAKE_CUP)) return asYeol;
  const asPi = scoreWith(set, true);
  return asPi.total > asYeol.total ? asPi : asYeol;
}
