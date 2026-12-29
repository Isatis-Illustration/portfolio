import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { NgStyle } from '@angular/common';
import { fanLayout } from '../../services/pouch-fan';

/** Foto nella bustina: immagine senza sfondo (PNG trasparente) o foto con cornice polaroid */
export interface PouchFigure {
  src: string;
  card: boolean;
}

let count = 0;

/**
 * La bustina di feltro del vecchio sito, com'era: stessi colori, caratteri, ombre e movimenti
 * (git show 8379d24:src/app/components/home/home.component.css). Cambia solo la misura: segue la larghezza che le si dà.
 * Le foto si aprono a ventaglio al passaggio del mouse; da touch il primo tocco le apre, il secondo entra nel progetto.
 * Colori da chi la usa: --back (dietro), --front (tasca), --stitch (cucitura).
 */
@Component({
  selector: 'app-felt-pouch',
  standalone: true,
  imports: [NgStyle],
  templateUrl: './felt-pouch.component.html',
  styleUrl: './felt-pouch.component.css',
  host: {
    '[class.open]': 'open()',
    '(click)': 'onClick($event)',
    '(document:pointerdown)': 'onPointerDown($event)',
  },
})
export class FeltPouchComponent {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  figures = input.required<PouchFigure[]>();
  title = input.required<string>();
  text = input('');
  cta = input('');

  /** Gli id dei filtri SVG valgono per tutta la pagina: ogni bustina ha i suoi */
  readonly id = ++count;

  fan = computed(() => fanLayout(this.figures().length));

  /** Aperta con un tocco (con il mouse basta :hover) */
  open = signal(false);

  /** Senza mouse il primo tocco apre soltanto: il link attorno alla bustina non deve partire */
  onClick(event: MouseEvent): void {
    if (this.open() || matchMedia('(hover: hover)').matches) return;
    event.preventDefault();
    event.stopPropagation();
    this.open.set(true);
  }

  /** Toccando altrove si richiude: ne resta aperta una sola */
  onPointerDown(event: Event): void {
    if (!this.host.contains(event.target as Node)) this.open.set(false);
  }
}
