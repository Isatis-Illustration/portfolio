import { Component, computed, input } from '@angular/core';

interface Puff {
  /** Punto d'arrivo, dal centro (unità del disegno: l'altezza è 100) */
  x: number;
  y: number;
  r: number;
  delay: number;
}

/** Sbuffi sul bordo e, dietro, quelli che coprono il centro */
const RIM = 11;
const CORE = 5;

/**
 * "Poof": la nuvola di fumo dei cartoni animati, da mettere sopra a quello che deve apparire (il contenitore ha
 * `position: relative`). Scoppia una volta sola, appena il componente nasce, e non prende i clic.
 * Ogni sbuffo è disegnato due volte, prima tutti i bordi e poi tutti i bianchi: così sembra una nuvola unica.
 */
@Component({
  selector: 'app-poof',
  standalone: true,
  templateUrl: './poof.component.html',
  styleUrl: './poof.component.css',
  host: { class: 'su-carta', 'aria-hidden': 'true' },
})
export class PoofComponent {
  /** Proporzioni di quello che appare (larghezza / altezza) */
  ratio = input(1);

  viewBox = computed(() => `${-50 * this.ratio()} -50 ${100 * this.ratio()} 100`);

  puffs = computed<Puff[]>(() => {
    const ring = (count: number, reach: number, r: number, turn: number) => Array.from({ length: count }, (_, i) => {
      const angle = (i + turn) / count * 2 * Math.PI;
      // un po' irregolare, ma sempre uguale
      const wobble = Math.sin(i * 2.4 + count);
      return {
        x: Math.cos(angle) * 50 * this.ratio() * (reach + wobble * 0.06),
        y: Math.sin(angle) * 50 * (reach - wobble * 0.05),
        r: r + wobble * 3,
        delay: 22 * (i % 4),
      };
    });
    // più è larga, più gli sbuffi al centro devono crescere per non lasciare buchi
    const wide = Math.max(1, this.ratio());
    return [...ring(RIM, 0.8, 14, 0.3), ...ring(CORE, 0.36, 20 * wide, 0), { x: 0, y: 0, r: 26 * wide, delay: 0 }];
  });
}
