import { Component, computed, effect, ElementRef, inject, Signal, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, Scroll } from '@angular/router';
import { COLLABORATIONS_FRAGMENT } from '../../services/button.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContentService } from '../../services/content.service';
import { Content } from '../../services/models/models';
import { Type } from '../../services/models/enums';
import { DyeService, GROUND } from '../../services/dye.service';
import { DyeDirective } from '../../directives/dye.directive';
import { LeporelloComponent, PANEL_RATIO } from '../leporello/leporello.component';
import { PopupBookComponent, PopupFigure } from '../popup-book/popup-book.component';
import { SeedPacketComponent } from '../seed-packet/seed-packet.component';
import { MAX_FIGURES } from '../../services/popup-stage';
import { CoverTrialService } from '../../services/cover-trial';
import { cloudinaryCutout, cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';

/** Opere passate al leporello: ne usa quante ne servono per la larghezza dello schermo */
const BOOK_PAGES = 13;
/** Scarto massimo dalle proporzioni della pagina: oltre, l'opera verrebbe tagliata troppo */
const RATIO_TOLERANCE = 0.06;
/** L'opera deve restare in primo piano almeno questo tempo (ms) per tingere la pagina */
const DYE_DELAY = 150;

interface Collaboration {
  key: string;
  title: string;
  shortText: string;
  back: string;
  front: string;
  stitch: string;
  figures: PopupFigure[];
}

@Component({
  selector: 'app-home',
  imports: [CommonModule, RouterLink, TranslatePipe, LeporelloComponent, PopupBookComponent, SeedPacketComponent, DyeDirective],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent {

  private router: Router = inject(Router);
  private contentService: ContentService = inject(ContentService);
  private dye: DyeService = inject(DyeService);

  readonly ground = GROUND;

  private collabSection = viewChild<ElementRef<HTMLElement>>('collabSection');

  /** true quando la voce "Collaborazioni" del menu ha chiesto di scorrere alla sezione */
  private scrollRequested = signal(false);

  /** true finché GET /portfolio non ha risposto */
  isLoading: Signal<boolean> = computed(() => !this.contentService.loaded());

  // ── Leporello ──

  private illustrations: Signal<Content[]> = computed(() =>
    this.contentService.contents()
      .filter(c => c.type === Type.ILLUSTRATION && c.imageUrl)
      .sort((a, b) => a.position - b.position));

  /** Le prime illustrazioni con le proporzioni della pagina, così nessuna viene tagliata */
  bookWorks: Signal<Content[]> = computed(() => {
    const dyes = this.dye.dyes();
    const all = this.illustrations();
    if (!all.length || all.some(c => !dyes[c.imageUrl!])) return [];
    const fitting = all.filter(c => Math.abs(dyes[c.imageUrl!].ratio - PANEL_RATIO) <= RATIO_TOLERANCE);
    return (fitting.length >= 3 ? fitting : all).slice(0, BOOK_PAGES);
  });

  /** id e non oggetto: cambiando lingua il titolo si aggiorna */
  private focusedId = signal<number | null>(null);
  focused: Signal<Content | undefined> = computed(() => this.bookWorks().find(c => c.id === this.focusedId()));
  heroWall = signal<string | null>(null);

  // ── Collaborazioni (GET /portfolio) ──

  /** Prova: bustina di semi al posto del libro pop-up */
  readonly seeds = inject(CoverTrialService).seeds;

  /** Libro cliccato: è quello in cui si entra (view transition) */
  leaving = signal<string | null>(null);

  collaborations: Signal<Collaboration[]> = computed(() =>
    this.contentService.collaborations()
      .filter(p => this.contentService.isPublishable(p))
      .sort((a, b) => a.order - b.order)
      .map(p => ({
        key: p.id,
        title: this.contentService.resolveText(p.title),
        shortText: this.contentService.resolveText(p.shortText),
        ...p.colors,
        figures: [...p.previewImages]
          .sort((a, b) => a.order - b.order)
          .slice(0, MAX_FIGURES)
          .map(img => img.hasBg === false
            ? { src: cloudinaryCutout(img.url, IMAGE_WIDTH.figure), card: false }
            : { src: cloudinaryResized(img.url, IMAGE_WIDTH.figure), card: true }),
      })));

  /** Libri affiancati a gruppi di 3 al massimo, senza lasciarne uno solo in fondo (4 = 2+2) */
  rows: Signal<Collaboration[][]> = computed(() => {
    const list = [...this.collaborations()];
    const rows: Collaboration[][] = [];
    while (list.length) rows.push(list.splice(0, list.length === 4 ? 2 : 3));
    return rows;
  });

  constructor() {
    // Il router emette Scroll anche se si riclicca la stessa voce. position è valorizzato solo con
    // indietro/avanti del browser: lì la pagina riparte dall'alto.
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => {
      if (e instanceof Scroll) {
        this.scrollRequested.set(e.anchor === COLLABORATIONS_FRAGMENT && !e.position);
      }
    });

    // Scorre solo a dati arrivati: prima la sezione non c'è
    effect(() => {
      if (!this.scrollRequested() || this.isLoading()) return;
      this.scrollRequested.set(false);
      requestAnimationFrame(() => {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.collabSection()?.nativeElement.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      });
    });

    effect(() => {
      this.dye.request(this.illustrations().map(c => c.imageUrl));
    });

    effect(onCleanup => {
      const url = this.focused()?.imageUrl;
      const wall = url && this.dye.dyes()[url]?.wall;
      if (!wall) return;
      const timer = setTimeout(() => this.heroWall.set(wall), DYE_DELAY);
      onCleanup(() => clearTimeout(timer));
    });
  }

  onFocused(work: Content): void {
    this.focusedId.set(work.id);
  }
}
