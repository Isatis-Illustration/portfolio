import { Component, computed, DestroyRef, effect, ElementRef, inject, Signal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, Scroll } from '@angular/router';
import { Content } from '../../services/models/models';
import { ContentService } from '../../services/content.service';
import { DyeService, GROUND } from '../../services/dye.service';
import { cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';
import { DyeDirective } from '../../directives/dye.directive';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { StorageKey } from '../../services/models/enums';

/** Opere per riga, a rotazione: l'alternanza di righe da 2 (grandi) e da 3 dà il ritmo della parete */
const HANGING = { wide: [2, 3], medium: [2], phone: [1, 2] };

interface HungWork extends Content {
  src: string;
  ratio: number;
  wall: string;
}

/**
 * Parete della galleria. Ogni riga occupa tutta la larghezza e le sue opere hanno la stessa altezza:
 * la larghezza di ognuna è proporzionale alle sue proporzioni (flex-grow = ratio), quindi nessuna
 * viene tagliata e l'ordine scelto dall'app si legge da sinistra a destra.
 * Le proporzioni arrivano da DyeService prima delle immagini: la pagina non si muove mentre carica.
 */
@Component({
  selector: 'app-gallery',
  standalone: true,
  imports: [RouterLink, DyeDirective, TranslatePipe],
  templateUrl: './gallery.component.html',
  styleUrl: './gallery.component.css'
})
export class GalleryComponent {

  private router: Router = inject(Router);
  private host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private contentService: ContentService = inject(ContentService);
  private dye: DyeService = inject(DyeService);

  private hanging: Signal<number[]> = this.watchHanging();

  /** Opera cliccata: è quella che si trasforma nel dettaglio (view transition) */
  leaving = signal<number | null>(null);

  works: Signal<HungWork[]> = computed(() => {
    const dyes = this.dye.dyes();
    const list = this.contentService.filteredContent().filter(c => c.imageUrl);
    if (list.some(c => !dyes[c.imageUrl!])) return [];
    return list.map(c => ({
      ...c,
      src: cloudinaryResized(c.imageUrl!, IMAGE_WIDTH.card),
      ratio: dyes[c.imageUrl!].ratio,
      wall: dyes[c.imageUrl!].wall,
    }));
  });

  rows: Signal<HungWork[][]> = computed(() => {
    const pattern = this.hanging();
    const list = [...this.works()];
    const rows: HungWork[][] = [];
    while (list.length) rows.push(list.splice(0, pattern[rows.length % pattern.length]));
    // un'opera sola in fondo sarebbe enorme: sale nella riga prima
    if (pattern[0] > 1 && rows.length > 1 && rows[rows.length - 1].length === 1) {
      rows[rows.length - 2].push(...rows.pop()!);
    }
    return rows;
  });

  /** Tornando da un'opera la parete riparte da lì e non dall'inizio */
  private returningTo: string | null =
    this.router.getCurrentNavigation()?.previousNavigation?.finalUrl?.toString().startsWith('/detail/')
      ? localStorage.getItem(StorageKey.DETAIL_ID) : null;

  constructor() {
    this.contentService.setFilter('all');
    this.dye.drop(GROUND.salvia);

    effect(() => {
      this.dye.request(this.contentService.filteredContent().map(c => c.imageUrl));
    });

    // al fotogramma dopo il router, che a ogni pagina riporta lo scroll in cima
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => {
      if (!(e instanceof Scroll) || this.returningTo === null) return;
      const selector = `[data-work="${this.returningTo}"]`;
      this.returningTo = null;
      requestAnimationFrame(() => this.host.querySelector(selector)?.scrollIntoView({ block: 'center', behavior: 'instant' }));
    });
  }

  paint(event: MouseEvent, work: HungWork): void {
    if (!matchMedia('(hover: hover)').matches) return;
    this.dye.drop(work.wall, { x: event.clientX, y: event.clientY });
  }

  private watchHanging(): Signal<number[]> {
    const wide = matchMedia('(min-width: 1000px)');
    const medium = matchMedia('(min-width: 620px)');
    const pick = () => wide.matches ? HANGING.wide : medium.matches ? HANGING.medium : HANGING.phone;
    const current = signal(pick());
    const abort = new AbortController();
    [wide, medium].forEach(q => q.addEventListener('change', () => current.set(pick()), { signal: abort.signal }));
    inject(DestroyRef).onDestroy(() => abort.abort());
    return current;
  }
}
