import { Component, computed, effect, ElementRef, inject, input, OnDestroy, signal, viewChild } from '@angular/core';
import { NgStyle } from '@angular/common';
import { SLEEVE, sleeveLayout } from '../../services/sleeve-layout';

/** Opera nella bustina: sagoma ritagliata (PNG trasparente) o foto su cartoncino bianco */
export interface SleeveFigure {
  src: string;
  card: boolean;
}

/** Le opere escono quando la bocca della bustina sale sopra questa altezza dello schermo (0 = in alto, 1 = in basso) */
const OPENS = 0.82;
/** Bustine affiancate: si aprono una dopo l'altra (ms da un bordo all'altro dello schermo) */
const STAGGER = 450;

/**
 * Bustina in carta velina di una collaborazione: quella semitrasparente in cui si consegnano stampe e adesivi.
 * Le opere si intravedono nella carta; quando la bustina entra nello schermo escono, poi restano ferme.
 * Con il mouse quella sotto il puntatore si sfila tutta e le altre rientrano.
 *
 * Qui si decide solo chi è fuori e chi è dentro: i posti li dà sleeveLayout(), i movimenti sono transizioni CSS.
 * Colori da chi la usa: --back (foglio dietro), --front (velina), --stitch (cucitura).
 */
@Component({
  selector: 'app-glassine-sleeve',
  standalone: true,
  imports: [NgStyle],
  templateUrl: './glassine-sleeve.component.html',
  styleUrl: './glassine-sleeve.component.css',
  host: {
    '[style.--height]': 'sleeve.height',
    '[style.--mouth]': 'sleeve.mouth',
    '[style.--lip]': 'sleeve.lip',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerleave)': 'onPointerLeave()',
  },
})
export class GlassineSleeveComponent implements OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private pocket = viewChild.required<ElementRef<HTMLElement>>('pocket');

  readonly sleeve = SLEEVE;

  figures = input.required<SleeveFigure[]>();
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
    const slots = sleeveLayout(figures.map(f => ({ card: f.card, ratio: this.ratios()[f.src] ?? 1 })));
    return slots.map(({ x, w, front, ...slot }, i) => ({
      ...figures[i], x, w, front,
      place: {
        '--i': i, '--x': x, '--w': w, '--h': slot.h, '--tilt': `${slot.tilt}deg`,
        '--inside': slot.inside, '--sink': slot.sink, '--shrink': slot.shrink, '--grow': slot.grow, '--slide': slot.slide,
      },
    }));
  });

  /** Attesa (ms) prima di aprirsi, da quando la bustina entra nello schermo. null = ancora chiusa */
  turn = signal<number | null>(null);

  /** Opera sfilata con il mouse (null = nessuna). undefined finché il mouse non passa: è la prima uscita */
  picked = signal<number | null | undefined>(undefined);

  private observer = new IntersectionObserver(entries => {
    const entry = entries.find(e => e.isIntersecting);
    if (!entry) return;
    this.observer.disconnect();
    this.turn.set(entry.boundingClientRect.left / innerWidth * STAGGER);
  }, { rootMargin: `0px 0px ${(OPENS - 1) * 100}% 0px` });

  constructor() {
    // Solo a opere arrivate: così ognuna parte dal suo posto dentro la carta
    effect(() => {
      if (this.ready()) this.observer.observe(this.pocket().nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }

  onImage(src: string, event?: Event): void {
    const img = event?.target as HTMLImageElement | undefined;
    const ratio = img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    this.ratios.update(all => ({ ...all, [src]: ratio }));
  }

  /** Conta il posto di partenza, non dove si trova l'opera adesso: così muovendosi non sfugge al puntatore */
  onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || this.turn() === null) return;
    const box = this.host.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * 100;
    const y = (event.clientY - box.top) / box.width * 100;
    const distances = this.works().map(work => Math.abs(x - work.x) / work.w);
    this.picked.set(y < SLEEVE.mouth ? distances.indexOf(Math.min(...distances)) : null);
  }

  onPointerLeave(): void {
    if (this.picked() !== undefined) this.picked.set(null);
  }
}
