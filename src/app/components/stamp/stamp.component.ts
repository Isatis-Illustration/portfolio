import { Component, computed, input } from '@angular/core';

/**
 * Un disegno ritagliato a francobollo. Il bordo dentellato ha il colore dell'angolo in alto a sinistra del disegno:
 * dietro c'è il disegno stesso, ingrandito finché si vede solo quell'angolo. Così ogni francobollo nuovo si adatta da solo.
 * La larghezza è --stamp, sempre un multiplo di 12px (il passo dei denti).
 */
@Component({
  selector: 'app-stamp',
  template: '<img [src]="src()" alt="" decoding="sync" draggable="false" />',
  styleUrl: './stamp.component.css',
  host: { '[style.background-image]': 'corner()' },
})
export class StampComponent {
  file = input.required<string>();
  src = computed(() => `assets/francobolli/${this.file()}`);
  corner = computed(() => `url("${this.src()}")`);
}
