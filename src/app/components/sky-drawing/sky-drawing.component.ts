import { Component, input } from '@angular/core';

let count = 0;

/**
 * Il sole e la luna del sito: lo stesso disegno, che con `night` diventa spicchio e si addormenta.
 * Lo usano il sole in Home (sky-toggle) e la scelta del tema nelle altre pagine (theme-switch).
 */
@Component({
  selector: 'app-sky-drawing',
  templateUrl: './sky-drawing.component.html',
  styleUrl: './sky-drawing.component.css',
  host: { '[class.night]': 'night()' },
})
export class SkyDrawingComponent {
  night = input(false);
  /** Maschera e ritaglio si richiamano per id: con più disegni nella pagina devono essere diversi */
  readonly id = `sky-${count++}`;
  /** Dieci raggi attorno al disco (centro 60,60) */
  readonly rays = Array.from({ length: 10 }, (_, i) => {
    const size = i % 2 ? 0.72 : 0.94;
    return `rotate(${i * 36 + (i % 3) * 2 - 2} 60 60) translate(60 25.6) scale(${size}) translate(-60 -25.6)`;
  });
}
