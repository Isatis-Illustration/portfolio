/** Foto mostrate al massimo per una collaborazione (previewImages) */
export const MAX_FIGURES = 6;

/** Misure del libro pop-up in centesimi della larghezza della pagina (--u in popup-book.component.css) */
export const PAGE = {
  /** Altezza della pagina di fondo */
  wall: 105,
  /** Profondità della pagina davanti */
  floor: 66,
} as const;

/** Posto di una figura sulla pagina davanti: centro, distanza dalla piega e misure (centesimi) */
export interface Place {
  x: number;
  z: number;
  w: number;
  h: number;
}

const MARGIN = 3;
/** Altezza e larghezza massime: sopra resta il posto per l'etichetta con il titolo */
const MAX_H = 61;
const MAX_W = 64;
/** Somma delle larghezze / larghezza della pagina, da 1 a 6 figure: più sono, più si coprono tra loro */
const CROWD = [0.64, 0.92, 1.18, 1.36, 1.65, 1.95];
/** File: quella dietro più alta, quella davanti più bassa per non coprirla */
const ROWS = { back: { z: 14, size: 1 }, front: { z: 43, size: 0.84 } };

/**
 * Regia del libro pop-up: dispone le figure come in una foto di gruppo, dalle loro proporzioni
 * (larghezza / altezza). L'ordine scelto dall'app si legge da sinistra a destra; le file si alternano,
 * con le figure più alte dietro, così di ognuna si vede il viso.
 */
export function stageLayout(ratios: number[]): Place[] {
  const n = Math.min(ratios.length, MAX_FIGURES);
  if (!n) return [];

  // Più o meno la stessa area per tutte: una larga non sembra più importante di una stretta
  const shapes = ratios.slice(0, n).map(r => ({ w: r ** 0.6, h: r ** -0.4 }));

  const tallest = (parity: number) => shapes.reduce((sum, s, i) => sum + (i % 2 === parity ? s.h : 0), 0)
    / Math.ceil((n - parity) / 2);
  const backParity = n > 1 && tallest(1) > tallest(0) ? 1 : 0;
  const rows = shapes.map((_, i) => n > 1 && i % 2 !== backParity ? ROWS.front : ROWS.back);

  const usable = 100 - MARGIN * 2;
  const scale = Math.min(
    usable * CROWD[n - 1] / shapes.reduce((sum, s, i) => sum + s.w * rows[i].size, 0),
    ...shapes.map((s, i) => Math.min(MAX_H / s.h, MAX_W / s.w) / rows[i].size),
  );
  const sizes = shapes.map((s, i) => ({ w: s.w * scale * rows[i].size, h: s.h * scale * rows[i].size }));

  // Da un margine all'altro con la stessa sovrapposizione (o lo stesso spazio, se ci stanno larghe)
  const total = sizes.reduce((sum, s) => sum + s.w, 0);
  const gap = n > 1 ? Math.min(7, (usable - total) / (n - 1)) : 0;
  let left = (100 - total - gap * (n - 1)) / 2;
  return sizes.map((s, i) => {
    const x = left + s.w / 2;
    left += s.w + gap;
    return { x, z: n > 1 ? rows[i].z : 28, ...s };
  });
}
