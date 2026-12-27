import { Component, computed, effect, HostListener, inject, Signal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { ContentService } from '../../services/content.service';
import { ArtworkDye, DyeService, Swatch } from '../../services/dye.service';
import { cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';
import { Content } from '../../services/models/models';
import { StorageKey } from '../../services/models/enums';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ZoomPanDirective } from '../../directives/zoom-pan.directive';

const SWIPE_THRESHOLD = 50;

/**
 * Un'opera sulla sua parete: a sinistra il foglio (zoom dentro la cornice, ZoomPanDirective), a destra
 * titolo, descrizione e le tinte dell'opera. Ogni tinta è una goccia: cliccandola la parete si ridipinge.
 * Frecce, swipe e tastiera passano alla precedente/successiva della lista filtrata della galleria.
 */
@Component({
  selector: 'app-card-detail',
  imports: [TranslatePipe, ZoomPanDirective],
  templateUrl: './card-detail.component.html',
  styleUrl: './card-detail.component.css'
})
export class CardDetailComponent {

  private route: ActivatedRoute = inject(ActivatedRoute);
  private router: Router = inject(Router);
  private contentService: ContentService = inject(ContentService);
  private dyeService: DyeService = inject(DyeService);

  /** id nella route; se non è un numero si riapre l'ultima opera vista */
  private id: Signal<number> = toSignal(this.route.paramMap.pipe(map(params => {
    const id = Number(params.get('id'));
    return Number.isNaN(id) ? Number(localStorage.getItem(StorageKey.DETAIL_ID)) || 0 : id;
  })), { requireSync: true });

  isLoading: Signal<boolean> = computed(() => !this.contentService.loaded());
  content: Signal<Content | undefined> = computed(() => this.contentService.contents().find(c => c.id === this.id()));

  /** Versione leggera, già in cache dalla galleria: si vede subito mentre arriva quella grande */
  preview: Signal<string> = computed(() => cloudinaryResized(this.content()?.imageUrl ?? '', IMAGE_WIDTH.card));
  /** Le GIF restano originali: ridimensionarle in grande le appesantisce */
  full: Signal<string> = computed(() => {
    const c = this.content();
    return c?.isGif ? c.imageUrl! : cloudinaryResized(c?.imageUrl ?? '', IMAGE_WIDTH.full);
  });
  private loadedUrl = signal('');
  hasLoaded: Signal<boolean> = computed(() => this.loadedUrl() === this.full());

  private dye: Signal<ArtworkDye | undefined> = computed(() => this.dyeService.dyes()[this.content()?.imageUrl ?? '']);
  swatches: Signal<Swatch[]> = computed(() => this.dye()?.swatches ?? []);
  /** Larghezza/altezza: il foglio segue i bordi dell'immagine */
  private measured = signal<{ url: string; ratio: number } | null>(null);
  ratio: Signal<number> = computed(() => {
    const m = this.measured();
    return m && m.url === this.full() ? m.ratio : this.dye()?.ratio ?? 0.8;
  });

  /** Tinta scelta a mano per la parete, valida per l'opera aperta */
  private picked = signal<{ id: number; wall: string } | null>(null);
  wall: Signal<string | undefined> = computed(() => {
    const p = this.picked();
    return p && p.id === this.id() ? p.wall : this.dye()?.wall;
  });

  index: Signal<number> = computed(() => Math.max(0, this.contentService.filteredContent().findIndex(c => c.id === this.id())));
  total: Signal<number> = computed(() => this.contentService.filteredContent().length);

  private touch = { x: 0, y: 0, multi: false };

  constructor() {
    const filter = localStorage.getItem(StorageKey.FILTER);
    if (filter) this.contentService.filter.set(filter);

    effect(() => {
      localStorage.setItem(StorageKey.DETAIL_ID, JSON.stringify(this.id()));
      this.dyeService.request([this.content()?.imageUrl]);
    });

    effect(() => this.dyeService.drop(this.wall()));
  }

  loaded(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.naturalWidth && img.naturalHeight) {
      this.measured.set({ url: this.full(), ratio: img.naturalWidth / img.naturalHeight });
    }
    this.loadedUrl.set(this.full());
  }

  paint(swatch: Swatch): void {
    this.picked.set({ id: this.id(), wall: swatch.wall });
  }

  // ── Navigazione ──

  goToNext(): void {
    const c = this.content();
    if (c) this.open(this.contentService.getNextContent(c));
  }

  goToPrevious(): void {
    const c = this.content();
    if (c) this.open(this.contentService.getPrevContent(c));
  }

  private open(content: Content): void {
    if (!content || content.id === this.id()) return;
    this.router.navigate(['/detail', content.id]);
  }

  goBack(): void {
    this.router.navigate(['/gallery', this.contentService.filter() || 'all']);
  }

  onTouchStart(event: TouchEvent): void {
    const t = event.changedTouches[0];
    this.touch = { x: t.clientX, y: t.clientY, multi: event.touches.length > 1 };
  }

  onTouchEnd(event: TouchEvent): void {
    // pinch o immagine zoomata: il gesto serve allo zoom/pan, non a cambiare opera
    if (this.touch.multi || event.touches.length > 0) return;
    if ((event.target as HTMLElement).closest?.('.is-zoomed')) return;

    const dx = event.changedTouches[0].clientX - this.touch.x;
    const dy = event.changedTouches[0].clientY - this.touch.y;
    if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < SWIPE_THRESHOLD) return;
    if (dx > 0) this.goToPrevious(); else this.goToNext();
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.goToNext();
    else if (event.key === 'ArrowLeft') this.goToPrevious();
    else if (event.key === 'Escape') this.goBack();
  }
}
