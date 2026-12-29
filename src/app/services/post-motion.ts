/**
 * Come si muovono lettera e cassetta quando il messaggio parte (vedi PostedLetterComponent).
 * Solo conti: dato un istante `t` in secondi, dicono dove sta ogni pezzo. Le misure della cassetta sono quelle del suo
 * disegno: il fondo è y = 0, la bocca va da x = 0 a 92, il palo è attorno a 204.
 */
export const TOTAL = 3.55;
/** Quando comincia e finisce la piega */
const FOLD = [0.24, 0.86] as const;
/** La lettera è tutta dentro, lo sportello è chiuso, la bandierina scatta, compare la conferma */
const INSIDE = 2.22;
const SHUT = 2.34;
const FLAG = 2.5;
const TEXT = 2.66;

export interface Pose { x: number; y: number; turn: number; }

/** Misure della lettera chiusa e centro da cui parte, rispetto al centro dello schermo */
export interface LetterSize { width: number; height: number; start: readonly [number, number]; tall: boolean; }

const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

type Ease = (k: number) => number;
const fall: Ease = k => k * k;
const settle: Ease = k => 1 - (1 - k) ** 3;
const sine: Ease = k => 0.5 - Math.cos(Math.PI * k) / 2;
const inOut: Ease = k => k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;

/** Da 0 a 1 tra due istanti */
export const seg = (t: number, from: number, to: number, ease: Ease = inOut) => ease(clamp((t - from) / (to - from)));
/** Da 0 a 1 a partire da un istante, con rimbalzo attorno all'arrivo */
const spring = (t: number, from: number, speed: number, damp: number) =>
  t <= from ? 0 : 1 - Math.exp(-damp * (t - from)) * Math.cos(speed * (t - from));
/** Contraccolpo di un urto, che si spegne */
const shake = (t: number, from: number, speed = 22, damp = 6) =>
  t <= from ? 0 : Math.exp(-damp * (t - from)) * Math.sin(speed * (t - from));

export const fold = (t: number) => seg(t, ...FOLD, k => mix(inOut(k), sine(k), 0.5));
/** La pagina sale in cima e svanisce mentre la lettera si piega */
export const RISE = 0.7;
export const rise = (t: number) => seg(t, 0, RISE, sine);
export const pageOpacity = (t: number) => 1 - seg(t, 0.1, 0.5, sine);
export const postmark = (t: number) => ({ opacity: 0.85 * seg(t, 0, 0.12), scale: mix(2.4, 1, seg(t, 0, 0.2, fall)) });
export const letterVisible = (t: number) => t < INSIDE;
/** Il fianco passa davanti alla lettera solo quando lei sta per entrare: prima la cassetta sale da dietro */
export const boxInFront = (t: number) => t >= 1.2;
export const shadeOpacity = (t: number) => 1 - seg(t, 1.3, 1.7);
/** Angolo dello sportello in radianti: 0 chiuso */
export const door = (t: number) => Math.PI * 0.7 * Math.max(0, spring(t, 0.95, 12, 6) - seg(t, SHUT - 0.16, SHUT, fall));
/** Angolo della bandierina in gradi: 90 abbassata, 0 alzata */
export const flag = (t: number) => 90 * (1 - spring(t, FLAG, 15, 6.5));
export const confirmation = (t: number) => seg(t, TEXT, TEXT + 0.45, settle);

/** La cassetta: grandezza, piede del palo (attorno a cui dondola) e posizione istante per istante */
export function boxMotion(vw: number, vh: number) {
  const k = clamp(Math.min(vw / 620, vh / 740), 0.5, 1.25);
  const x = Math.min(26, vw * 0.05) - 166 * k;
  const y = vh * 0.235;
  const foot = [204 * k, vh * 0.5] as const;

  const at = (t: number): Pose & { stretch: number } => ({
    x,
    y: y + (1 - spring(t, 0.54, 9, 7)) * vh * 0.8,
    // Si sporge verso la lettera, viene spinta indietro quando entra, trema quando lo sportello sbatte
    turn: -2.4 * seg(t, 1.12, 1.5, sine) + 5 * seg(t, 1.72, 2.06, sine) - 2.6 * seg(t, 2.08, SHUT, sine) + 2.6 * shake(t, SHUT - 0.02),
    stretch: 1 - 0.05 * shake(t, 0.72, 16) + 0.045 * shake(t, FLAG, 20),
  });

  /** Dove finisce sullo schermo un punto della cassetta (px dal suo angolo in basso a sinistra) */
  const point = (t: number, px: number, py: number): [number, number] => {
    const { x, y, turn, stretch } = at(t);
    const a = turn * Math.PI / 180;
    const dx = px - foot[0];
    const dy = (py - foot[1]) * stretch;
    return [x + foot[0] + dx * Math.cos(a) - dy * Math.sin(a), y + foot[1] + dx * Math.sin(a) + dy * Math.cos(a)];
  };

  return { k, foot, at, point };
}

/** La lettera chiusa: si solleva, prende la rincorsa, fa un arco e si infila nella bocca */
export function letterMotion(size: LetterSize, box: ReturnType<typeof boxMotion>, vw: number, vh: number) {
  const { k } = box;
  const held = Math.min(1, vh * 0.5 / size.height, vw * 0.6 / size.width);
  const posted = Math.min(126 * k / size.height, 156 * k / size.width);
  const hold = size.tall ? [-vw * 0.1, -vh * 0.16] : [-Math.min(vw * 0.26, 380), -vh * 0.07];
  const half = size.width * posted / 2;

  return (t: number): Pose & { scale: number } => {
    const lift = seg(t, FOLD[0], 0.94);
    const wind = seg(t, 0.92, 1.16, sine);
    const fly = seg(t, 1.14, 1.74, u => mix(sine(u), u ** 1.5, 0.5));
    const from = [mix(size.start[0], hold[0], lift) - 38 * wind, mix(size.start[1], hold[1], lift) + 22 * wind];
    // Davanti alla bocca, poi dentro fino a sparire dietro il fianco
    const to = box.point(t, mix(-half - 34 * k, 92 * k + half + 10, seg(t, 1.6, 2.18, sine)), -78 * k);
    const top = [mix(from[0], to[0], 0.3), -vh * 0.56];
    const arc = (i: 0 | 1) => (1 - fly) ** 2 * from[i] + 2 * fly * (1 - fly) * top[i] + fly ** 2 * to[i];
    return {
      x: arc(0),
      y: arc(1),
      turn: -9 * wind * (1 - fly) + 20 * Math.sin(fly * Math.PI) * (1 - fly * 0.5) + box.at(t).turn * fly,
      scale: mix(mix(1, held, lift), posted, fly ** 0.8),
    };
  };
}
