/**
 * Bustina in velina, in centesimi della larghezza (--u in glassine-sleeve.component.css): altezza del
 * riquadro, bocca della tasca (le opere escono sopra) e quanto il foglio dietro sporge dalla bocca.
 */
export const SLEEVE = { height: 122, mouth: 78, lip: 7 } as const;

/** Opera da sistemare: proporzioni (larghezza / altezza) e se è una foto piena o una sagoma ritagliata */
export interface SleeveWork {
  ratio: number;
  card: boolean;
}

/** Posto di un'opera nella bustina: centro, misure e inclinazione (gradi) */
export interface Slot {
  x: number;
  w: number;
  h: number;
  tilt: number;
  front: boolean;
  /** Quanta ne resta nella carta quando è fuori con le altre */
  inside: number;
  /** Rientrata: quanto scende e quanto si riduce, perché ne spunti solo la testa */
  sink: number;
  shrink: number;
  /** Sfilata da sola: ingrandimento, e spostamento per non uscire dai lati */
  grow: number;
  slide: number;
}

/** Larghezza a disposizione */
const SPAN = 97;
const MAX_W = 84;
/** Aria sopra l'opera più alta */
const TOP = 2;
/** Spazio massimo tra due opere vicine */
const GAP = 5;
const TILT = 3.5;
/** Quota di un'opera che resta nella carta: due file, come in una foto di gruppo */
const INSIDE = { back: 0.09, front: 0.2 };
/** Grandezza della fila davanti, da 1 a 6 opere (una o due stanno in una fila sola): bassa, scopre i visi dietro */
const FRONT_SIZE = [1, 1, 0.64, 0.64, 0.72, 0.76];
/** Quota di un'opera che la vicina può coprire: le sagome hanno gli angoli vuoti, le foto no. `crowd`: in più, da 4 opere in su */
const COVER = { cutout: 0.46, card: 0.24, crowd: 0.05 };
/** Rientrata: distanza dal fondo della tasca, e quanto può spuntare dalla bocca */
const TUCKED = { floor: 5, peek: 16 };
/** Sfilata: larghezza e ingrandimento massimi */
const PICKED = { w: 92, grow: 1.5 };

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Regia della bustina: dà alle opere la misura più grande che lascia vedere il viso di tutte.
 * L'ordine scelto dall'app si legge da sinistra a destra; le più alte stanno dietro, le altre davanti.
 */
export function sleeveLayout(works: SleeveWork[]): Slot[] {
  const n = Math.min(works.length, FRONT_SIZE.length);
  if (!n) return [];

  // Più o meno la stessa area per tutte: una larga non sembra più importante di una stretta
  const shapes = works.slice(0, n).map(({ ratio }) => ({ w: ratio ** 0.6, h: ratio ** -0.4 }));

  const tallest = (parity: number) => sum(shapes.filter((_, i) => i % 2 === parity).map(s => s.h)) / Math.ceil((n - parity) / 2);
  const frontParity = n > 2 && tallest(1) > tallest(0) ? 0 : 1;
  const front = shapes.map((_, i) => n > 2 && i % 2 === frontParity);
  const inside = front.map(f => f ? INSIDE.front : INSIDE.back);
  const sizes = front.map(f => f ? FRONT_SIZE[n - 1] : 1);
  const widths = shapes.map((s, i) => s.w * sizes[i]);

  /** Quanto si nasconde a ogni incontro, preso da chi sta dietro */
  const hidden = shapes.slice(1).map((_, i) => widths[front[i] ? i + 1 : i]
    * ((works[i].card || works[i + 1].card ? COVER.card : COVER.cutout) + COVER.crowd * Math.max(0, n - 3)));

  const limits = shapes.map((s, i) => Math.min((SLEEVE.mouth - TOP) / (s.h * (1 - inside[i])), MAX_W / s.w));
  const needed = sum(widths) - sum(hidden);
  const scale = Math.min(SPAN / needed, ...limits.map((limit, i) => limit / sizes[i]));

  // Se avanza larghezza le opere prima si scoprono e si distanziano, poi crescono quelle davanti
  const spare = SPAN - needed * scale;
  const airy = sum(hidden) * scale + GAP * (n - 1);
  const frontWidth = sum(widths.filter((_, i) => front[i])) * scale;
  const boost = frontWidth ? Math.min(1 + Math.max(0, spare - airy) / frontWidth, 1 / FRONT_SIZE[n - 1],
    ...limits.filter((_, i) => front[i]).map(limit => limit / (FRONT_SIZE[n - 1] * scale))) : 1;
  const left = spare - frontWidth * (boost - 1);
  const air = Math.min(left, airy);

  const depth = SLEEVE.height - SLEEVE.mouth - TUCKED.floor;
  let x = (100 - SPAN + left - air) / 2;
  return shapes.map((shape, i) => {
    const size = sizes[i] * scale * (front[i] ? boost : 1);
    const w = shape.w * size, h = shape.h * size;
    const centre = x + w / 2;
    x += w - (hidden[i] ?? 0) * scale + air / Math.max(1, n - 1);

    const grow = Math.max(1, Math.min((SLEEVE.mouth - TOP) / h, PICKED.w / w, PICKED.grow));
    const half = w * grow / 2;
    return {
      x: centre, w, h, front: front[i],
      tilt: n > 1 ? (2 * i / (n - 1) - 1) * TILT : 0,
      inside: h * inside[i],
      sink: depth - h * inside[i],
      shrink: Math.min(1, (depth + TUCKED.peek) / h),
      grow,
      slide: Math.min(100 - half, Math.max(half, centre)) - centre,
    };
  });
}
