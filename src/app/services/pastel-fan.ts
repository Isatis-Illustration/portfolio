/** Foto mostrate al massimo per una collaborazione (previewImages) */
export const MAX_FIGURES = 6;

/**
 * Bustina delle collaborazioni (components/pastel-pouch), in centesimi della larghezza (--u): altezza,
 * altezza della tasca davanti e del suo bordo ondulato, misurati dal fondo.
 */
export const POUCH = { height: 76, pocket: 46, edge: 36 } as const;

/** Posto di un'opera rispetto al centro e al fondo della bustina, a riposo e aperta (gradi per l'inclinazione) */
export interface FanSlot {
  w: number;
  h: number;
  z: number;
  rest: { x: number; y: number; tilt: number };
  open: { x: number; y: number; tilt: number };
}

/** Larghezza occupata dai piedi delle opere: stanno sempre dentro la tasca, è l'inclinazione ad aprire il ventaglio */
const SPAN = { rest: 90, open: 98 };
/** Larghezza a cui arrivano le teste, aperta: decide quanto possono essere grandi le opere */
const REACH = 106;
const MAX_W = 58;
const MAX_H = 62;
/** Spazio massimo tra due opere vicine, e quota che la vicina può coprire quando è aperta */
const GAP = 4;
const COVER = 0.34;
/** Inclinazione delle opere esterne, e quanto stanno più in basso di quelle al centro */
const TILT = { rest: 5, open: 14 };
const DROP = { rest: 9, open: 3 };
/** A riposo: aria sotto il bordo alto della bustina, e quota minima di ogni opera che spunta dalla tasca */
const HEADROOM = 2;
const PEEK = 0.6;
/** Aperta: quota di ogni opera che resta nella tasca */
const TUCKED = 0.1;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Il ventaglio della vecchia bustina, ma con le opere intere: ognuna tiene le sue proporzioni (`ratios`,
 * larghezza / altezza) e la misura è la più grande che le fa stare tutte.
 */
export function pastelFan(ratios: number[]): FanSlot[] {
  const n = ratios.length;
  if (!n) return [];

  // Stessa area per tutte: una larga non sembra più importante di una stretta
  const shapes = ratios.map(ratio => ({ w: ratio ** 0.5, h: ratio ** -0.5 }));
  const covers = shapes.slice(1).map((s, i) => COVER * Math.min(s.w, shapes[i].w));
  const scale = Math.min(
    REACH / (sum(shapes.map(s => s.w)) - sum(covers)),
    ...shapes.map(s => Math.min(MAX_W / s.w, MAX_H / s.h)));
  const sizes = shapes.map(s => ({ w: s.w * scale, h: s.h * scale }));

  // Se avanza larghezza le opere si scoprono e si distanziano
  const total = sum(sizes.map(s => s.w));
  const line = (span: number) => {
    const width = Math.min(span, total + GAP * (n - 1));
    let x = -width / 2;
    return sizes.map(s => {
      const centre = x + s.w / 2;
      x += s.w + (width - total) / Math.max(1, n - 1);
      return centre;
    });
  };
  const rest = line(SPAN.rest), open = line(SPAN.open);

  return sizes.map(({ w, h }, i) => {
    // da -1 a 1: le esterne stanno più in basso, più inclinate e sotto quelle al centro
    const side = n > 1 ? 2 * i / (n - 1) - 1 : 0;
    const edge = Math.abs(side);
    const top = Math.min(POUCH.height - HEADROOM - DROP.rest * edge, POUCH.edge + h * PEEK);
    return {
      w, h,
      z: Math.round((1 - edge) * 2),
      rest: { x: rest[i], y: top - h, tilt: side * TILT.rest },
      open: { x: open[i], y: POUCH.edge - h * TUCKED - DROP.open * edge, tilt: side * TILT.open },
    };
  });
}
