import { Component, computed, input, signal } from '@angular/core';
import { NgStyle } from '@angular/common';
import { OpenInViewDirective } from '../../directives/open-in-view.directive';
import { pastelFan, POUCH } from '../../services/pastel-fan';

/** Opera nella bustina: sagoma ritagliata (PNG trasparente) o foto su cartoncino bianco */
export interface PastelFigure {
  src: string;
  card: boolean;
}

/**
 * La bustina di feltro del vecchio sito, vestita come quello nuovo: stessa sagoma, tasca ondulata, cucitura,
 * ventaglio ed etichetta che spunta da sotto, ma con carattere, inchiostro e ombre del sito, e le opere intere.
 * Si apre al passaggio del mouse; senza mouse si apre da sola a ogni passaggio sullo schermo (OpenInViewDirective),
 * così un tocco entra nel progetto.
 *
 * I posti delle opere li dà pastelFan(), i movimenti sono transizioni CSS.
 * Colori da chi la usa: --back (dietro), --front (tasca), --stitch (cucitura).
 */
@Component({
  selector: 'app-pastel-pouch',
  standalone: true,
  imports: [NgStyle],
  templateUrl: './pastel-pouch.component.html',
  styleUrl: './pastel-pouch.component.css',
  hostDirectives: [OpenInViewDirective],
  host: {
    '[style.--height]': 'pouch.height',
    '[style.--pocket]': 'pouch.pocket',
  },
})
export class PastelPouchComponent {
  readonly pouch = POUCH;

  figures = input.required<PastelFigure[]>();
  title = input.required<string>();
  text = input('');
  cta = input('');

  /** Proporzioni delle immagini, per indirizzo (0 = immagine non caricabile) */
  private ratios = signal<Record<string, number>>({});
  /** Le opere compaiono solo quando sono arrivate tutte: prima i loro posti cambierebbero */
  ready = computed(() => this.figures().every(f => this.ratios()[f.src] !== undefined));

  works = computed(() => {
    // Un'immagine non caricabile non lascia un cartoncino vuoto: le altre si dividono il suo posto
    const figures = this.figures().filter(f => this.ratios()[f.src] !== 0);
    return pastelFan(figures.map(f => this.ratios()[f.src] ?? 1)).map(({ w, h, z, rest, open }, i) => ({
      ...figures[i],
      place: {
        '--i': i, '--w': w, '--h': h, '--z': z,
        '--x': rest.x, '--y': rest.y, '--tilt': `${rest.tilt}deg`,
        '--open-x': open.x, '--open-y': open.y, '--open-tilt': `${open.tilt}deg`,
      },
    }));
  });

  onImage(src: string, event?: Event): void {
    const img = event?.target as HTMLImageElement | undefined;
    const ratio = img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    this.ratios.update(all => ({ ...all, [src]: ratio }));
  }
}
