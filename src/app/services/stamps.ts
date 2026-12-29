import { LocalizedText } from './models/project.models';

/** Un francobollo da mettere sulla lettera dei Contatti */
export interface Stamp {
  /** File in assets/francobolli */
  file: string;
  name: LocalizedText;
}

/**
 * I francobolli tra cui scegliere. Quello già sulla lettera è a caso, vedi shuffledStamps().
 * Per aggiungerne uno basta il disegno in assets/francobolli (quadrato, circa 480 px, webp) e una riga qui:
 * forma, dentellatura e colore del bordo li ricava StampComponent dal disegno.
 * Per vederlo anche nell'email serve il suo PNG nel backend (cloudinary-backend/lib/letter.js), altrimenti lì esce il gatto.
 */
export const STAMPS: readonly Stamp[] = [
  { file: 'gatto.webp', name: { it: 'Gatto', en: 'Cat' } },
  { file: 'rana.webp', name: { it: 'Rana', en: 'Frog' } },
  { file: 'fiore.webp', name: { it: 'Fiori', en: 'Flowers' } },
  { file: 'topo.webp', name: { it: 'Topo', en: 'Mouse' } },
  { file: 'onde.webp', name: { it: 'Onde', en: 'Waves' } },
];

/** La lista fatta partire da un francobollo a caso: il primo va sulla lettera, gli altri accanto */
export function shuffledStamps(): Stamp[] {
  const start = Math.floor(Math.random() * STAMPS.length);
  return [...STAMPS.slice(start), ...STAMPS.slice(0, start)];
}
