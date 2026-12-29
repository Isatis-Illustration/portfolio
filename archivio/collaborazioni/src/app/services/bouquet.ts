/**
 * Bustina di semi nel riquadro 100 x 130 del componente (seed-packet.component): bordi, bocca (dove si
 * strappa) e piede. L'unità è un centesimo della larghezza, la stessa dei viewBox e di --u nel CSS.
 */
export const PACKET = { left: 18, right: 82, mouth: 77, foot: 127 } as const;

export interface Point {
  x: number;
  y: number;
}

/** Figura sbocciata: punto in cui lo stelo regge il fiore, misure e inclinazione (gradi) */
export interface Bloom extends Point {
  w: number;
  h: number;
  tilt: number;
}

/** Larghezza a disposizione: un filo più del riquadro, il mazzo può sporgere */
const SPAN = 103;
/** Somma delle larghezze / larghezza a disposizione, da 1 a 6 figure: più sono, più si coprono tra loro */
const CROWD = [0.56, 0.86, 1, 1.06, 1.24, 1.42];
const MAX_W = 58;
/** Bordo alto: le corna più lunghe possono sporgere un filo */
const TOP = -2;
/** Quanto la figura sta sopra il punto in cui lo stelo regge il fiore: i petali ne coprono solo i piedi */
export const SEAT = 5;
/** Lunghezza degli steli sopra la bocca: le figure alte dietro, le basse davanti; ai lati calano a ventaglio */
const RISE = { back: 21, front: 12, alone: 14, fall: 3 };
const TILT = 9;

/**
 * Regia del mazzo: dispone le figure a ventaglio dalle loro proporzioni (larghezza / altezza).
 * L'ordine scelto dall'app si legge da sinistra a destra; steli lunghi e corti si alternano, con le
 * figure più alte su quelli lunghi, così di ognuna si vede il viso.
 */
export function bouquetLayout(ratios: number[]): Bloom[] {
  const n = Math.min(ratios.length, CROWD.length);
  if (!n) return [];

  // Più o meno la stessa area per tutte: una larga non sembra più importante di una stretta
  const shapes = ratios.slice(0, n).map(r => ({ w: r ** 0.6, h: r ** -0.4 }));

  const tallest = (parity: number) => shapes.reduce((sum, s, i) => sum + (i % 2 === parity ? s.h : 0), 0)
    / Math.ceil((n - parity) / 2);
  const backParity = n > 1 && tallest(1) > tallest(0) ? 1 : 0;
  /** Da -1 (a sinistra) a 1 (a destra) */
  const side = (i: number) => n > 1 ? 2 * i / (n - 1) - 1 : 0;
  const rises = shapes.map((_, i) => n === 1 ? RISE.alone
    : (i % 2 === backParity ? RISE.back : RISE.front) - RISE.fall * side(i) ** 2);

  const scale = Math.min(
    SPAN * CROWD[n - 1] / shapes.reduce((sum, s) => sum + s.w, 0),
    ...shapes.map((s, i) => Math.min((PACKET.mouth - rises[i] - SEAT - TOP) / s.h, MAX_W / s.w)),
  );
  const sizes = shapes.map(s => ({ w: s.w * scale, h: s.h * scale }));

  // Da un lato all'altro con la stessa sovrapposizione (o lo stesso spazio, se ci stanno larghe).
  // Le figure ai lati, inclinate, in alto sporgono di `lean`: si toglie dallo spazio (0.6: di rado una
  // sagoma arriva fino all'angolo)
  const lean = (i: number) => 0.6 * Math.abs(Math.sin(TILT * side(i) * Math.PI / 180)) * (sizes[i].h + SEAT);
  const usable = SPAN - lean(0) - lean(n - 1);
  const total = sizes.reduce((sum, s) => sum + s.w, 0);
  const gap = n > 1 ? Math.min(8, (usable - total) / (n - 1)) : 0;
  let left = (100 - SPAN) / 2 + lean(0) + (usable - total - gap * (n - 1)) / 2;
  return sizes.map((s, i) => {
    const x = left + s.w / 2;
    left += s.w + gap;
    return { x, y: PACKET.mouth - rises[i], tilt: TILT * side(i), ...s };
  });
}

/**
 * Punte dei rametti di guado (Isatis tinctoria) che riempiono i vuoti del mazzo: uno spunta dietro ogni
 * figura più bassa delle vicine. Una figura sola ne ha uno per lato.
 */
export function sprigTips(blooms: Bloom[]): Point[] {
  if (blooms.length === 1) {
    const { x, y, w, h } = blooms[0];
    return [{ x: x - w / 2 - 9, y: y - h * 0.66 }, { x: x + w / 2 + 9, y: y - h * 0.9 }];
  }
  const top = (b: Bloom | undefined) => b ? b.y - SEAT - b.h : PACKET.mouth;
  return blooms
    .filter((b, i) => top(b) > Math.min(top(blooms[i - 1]), top(blooms[i + 1])) + 4)
    .map(b => ({ x: b.x + Math.sign(b.tilt) * 3, y: Math.max(8, top(b) - 8) }));
}
