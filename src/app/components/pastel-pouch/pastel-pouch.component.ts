import { Component, computed, ElementRef, inject, input, OnDestroy, signal } from '@angular/core';
import { NgStyle } from '@angular/common';
import { pastelFan, POUCH } from '../../services/pastel-fan';

/** Opera nella bustina: sagoma ritagliata (PNG trasparente) o foto su cartoncino bianco */
export interface PastelFigure {
  src: string;
  card: boolean;
}

/** Senza mouse la bustina si apre quando arriva a questa altezza dello schermo (0 = in alto, 1 = in basso) */
const OPENS = 0.7;

/**
 * La bustina di feltro del vecchio sito, vestita come quello nuovo: stessa sagoma, tasca ondulata, cucitura,
 * ventaglio ed etichetta che spunta da sotto, ma con carattere, inchiostro e ombre del sito, e le opere intere.
 * Si apre al passaggio del mouse; senza mouse si apre da sola scorrendo, così un tocco entra nel progetto.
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
  host: {
    '[class.open]': 'open()',
    '[style.--height]': 'pouch.height',
    '[style.--pocket]': 'pouch.pocket',
  },
})
export class PastelPouchComponent implements OnDestroy {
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

  /** Aperta scorrendo (con il mouse basta :hover) */
  open = signal(false);

  private observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    this.observer.disconnect();
    this.open.set(true);
  }, { rootMargin: `0px 0px ${(OPENS - 1) * 100}% 0px`, threshold: 0.5 });

  constructor() {
    if (!matchMedia('(hover: hover)').matches) {
      this.observer.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    }
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }

  onImage(src: string, event?: Event): void {
    const img = event?.target as HTMLImageElement | undefined;
    const ratio = img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    this.ratios.update(all => ({ ...all, [src]: ratio }));
  }
}
