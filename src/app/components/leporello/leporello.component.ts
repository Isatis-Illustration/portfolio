import {
  AfterViewInit, Component, computed, ElementRef, inject, input, NgZone, OnDestroy, output, signal, viewChild, viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { Content } from '../../services/models/models';
import { cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';
import { TranslatePipe } from '../../pipes/translate.pipe';

/** Proporzioni di una pagina del libro (4:5, come quasi tutte le illustrazioni) */
export const PANEL_RATIO = 0.8;
/** Pagine in fila / larghezza dello schermo: sotto questo rapporto il libro si vedrebbe quasi steso */
const FULLNESS = 1.75;
/** Se le opere non bastano il libro si ferma a questa apertura (1 = tutto steso) e lascia vedere i bordi */
const MAX_OPEN = 0.62;
/** Quanto si allarga l'apertura attorno alla pagina in primo piano (in pagine) */
const SPREAD = 0.85;
/** Quanto si stende la pagina in primo piano: 1 = del tutto piatta */
const FLATTEN = 0.93;
/** Inseguimento del puntatore a ogni fotogramma (0-1) */
const FOLLOW = 0.13;
const OPENING_MS = 1700;
/** Giro automatico: pausa su ogni pagina. Un giro solo, e si ferma alla prima interazione */
const TOUR_MS = 3200;
const DRAG_THRESHOLD = 6;
const MIN_PAGES = 7;

interface Fold {
  /** Posizione, profondità e angolo (gradi) di ogni pagina */
  x: number[];
  z: number[];
  angle: number[];
  /** Larghezza del libro così piegato */
  span: number;
}

/**
 * Leporello: il libro a fisarmonica degli albi per l'infanzia, in 3D.
 *
 * Le pagine sono rigide e unite dalle pieghe, come quelle vere. `focus` è la pagina in primo piano
 * (anche a metà tra due): quella si stende verso chi guarda, le altre si richiudono quanto serve
 * perché il libro resti largo come lo schermo. Mouse: segue il puntatore. Dito: si trascina.
 * Tastiera: Tab tra le pagine, Invio apre.
 */
@Component({
  selector: 'app-leporello',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './leporello.component.html',
  styleUrl: './leporello.component.css',
})
export class LeporelloComponent implements AfterViewInit, OnDestroy {
  private zone = inject(NgZone);
  private router = inject(Router);

  /** Opere disponibili: il libro ne usa quante servono a riempire lo schermo da piegato */
  works = input.required<Content[]>();
  /** Opera in primo piano */
  focused = output<Content>();

  private count = signal(MIN_PAGES);
  pages = computed(() => this.works().slice(0, this.count()).map(w => ({ ...w, src: cloudinaryResized(w.imageUrl ?? '', IMAGE_WIDTH.card) })));

  /** Pagina cliccata: è quella che si trasforma nel dettaglio (view transition) */
  leaving = signal<number | null>(null);

  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private panels = viewChildren<ElementRef<HTMLElement>>('panel');

  private width = 0;
  private pageWidth = 0;
  /** Libro più largo dello schermo (telefono): la vista segue la pagina in primo piano */
  private roaming = false;

  private focus = 0;
  private target = 0;
  private announced = -1;
  private openedAt = 0;
  private frame = 0;

  private drag: { id: number; x: number; focus: number; moved: boolean } | null = null;
  private swallowClick = false;

  private tourTimer: ReturnType<typeof setInterval> | null = null;
  private tourStops = 0;
  private visible = true;

  private resizeObserver = new ResizeObserver(() => this.measure());
  private viewObserver = new IntersectionObserver(e => this.visible = e[e.length - 1].isIntersecting, { threshold: 0.4 });

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.measure();
      this.focus = this.target = Math.floor((this.pages().length - 1) / 2);
      this.openedAt = performance.now();
      this.resizeObserver.observe(this.stage().nativeElement);
      this.viewObserver.observe(this.stage().nativeElement);
      this.startTour();
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.stopTour();
    this.resizeObserver.disconnect();
    this.viewObserver.disconnect();
  }

  // ── Gesti ──

  onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.stopTour();
      this.moveTo(this.focusAt(event.clientX - this.stage().nativeElement.getBoundingClientRect().left));
      return;
    }
    if (!this.drag || event.pointerId !== this.drag.id) return;
    const dx = event.clientX - this.drag.x;
    if (Math.abs(dx) > DRAG_THRESHOLD) this.drag.moved = true;
    this.moveTo(this.drag.focus - dx / (this.pageWidth * 0.8));
  }

  onPointerDown(event: PointerEvent): void {
    this.swallowClick = false;
    if (event.pointerType === 'mouse') return;
    this.stopTour();
    this.drag = { id: event.pointerId, x: event.clientX, focus: this.target, moved: false };
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.drag || event.pointerId !== this.drag.id) return;
    // il clic che il browser manda subito dopo un trascinamento non deve aprire l'opera
    this.swallowClick = this.drag.moved;
    setTimeout(() => this.swallowClick = false, 60);
    this.drag = null;
    this.moveTo(Math.round(this.target));
  }

  onKeyFocus(event: FocusEvent, index: number): void {
    if (!(event.target as HTMLElement).matches(':focus-visible')) return;
    this.stopTour();
    this.moveTo(index);
  }

  /** Clic: apre l'opera. Da telefono il primo tocco su una pagina piegata la porta in primo piano */
  onClick(event: MouseEvent, index: number): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    this.stopTour();
    if (this.swallowClick) return;
    if (this.roaming && index !== Math.round(this.target)) {
      this.moveTo(index);
      return;
    }
    this.leaving.set(index);
    this.router.navigate(['/detail', this.pages()[index].id]);
  }

  // ── Movimento ──

  private moveTo(focus: number): void {
    this.target = Math.min(this.pages().length - 1, Math.max(0, focus));
    this.wake();
  }

  private wake(): void {
    if (!this.frame) this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(t => this.tick(t)));
  }

  private tick(time: number): void {
    this.frame = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const opening = reduced ? 1 : Math.min(1, Math.max(0, (time - this.openedAt) / OPENING_MS));

    const gap = this.target - this.focus;
    this.focus = reduced || Math.abs(gap) < 0.002 ? this.target : this.focus + gap * FOLLOW;

    this.render(1 - (1 - opening) ** 4);

    const front = Math.round(this.focus);
    if (front !== this.announced) {
      this.announced = front;
      this.focused.emit(this.pages()[front]);
    }
    if (opening < 1 || this.focus !== this.target) this.wake();
  }

  private render(opening: number): void {
    const open = this.openWidth();
    const fold = this.fold(this.focus, this.pageWidth * 1.04 + (open - this.pageWidth * 1.04) * opening);
    const shift = this.offset(fold);
    const front = this.at(fold.z, this.focus);

    this.panels().forEach(({ nativeElement: el }, i) => {
      const angle = fold.angle[i];
      el.style.transform = `translate3d(${(fold.x[i] + shift).toFixed(2)}px, 0, ${(fold.z[i] - front).toFixed(2)}px) rotateY(${angle.toFixed(2)}deg)`;
      // la luce viene da sinistra: le pagine voltate a destra restano in ombra
      const slant = Math.sin(Math.abs(angle) * Math.PI / 180);
      el.style.setProperty('--shade', (slant * (angle > 0 ? 0.44 : 0.1)).toFixed(3));
    });
  }

  private openWidth(): number {
    return this.roaming ? this.pageWidth * Math.min(4, this.pages().length)
      : Math.min(this.width * 1.08, this.pageWidth * this.pages().length * MAX_OPEN);
  }

  /** Da telefono la pagina in primo piano sta al centro, da PC è il libro a stare al centro */
  private offset(fold: Fold): number {
    return this.roaming ? this.width / 2 - this.centre(fold, this.focus) : (this.width - fold.span) / 2;
  }

  /**
   * Piega il libro: `span` è la larghezza da occupare. L'inclinazione di base si trova per bisezione.
   * Attorno al primo piano il seno dell'angolo cala con una campana larga: così le pieghe avanti e
   * indietro si compensano e il libro resta dritto invece di girare di lato.
   */
  private fold(focus: number, span: number): Fold {
    const n = this.pages().length;
    const w = this.pageWidth;
    const flat = Array.from({ length: n }, (_, i) => 1 - FLATTEN * Math.exp(-((i - focus) ** 2) / (2 * SPREAD ** 2)));
    const widthFor = (slant: number) => flat.reduce((sum, k) => sum + w * Math.sqrt(1 - (slant * k) ** 2), 0);

    let low = 0, high = 0.9995;
    for (let i = 0; i < 22; i++) {
      const mid = (low + high) / 2;
      if (widthFor(mid) > span) low = mid; else high = mid;
    }

    const fold: Fold = { x: [], z: [], angle: [], span: 0 };
    let x = 0, z = 0;
    flat.forEach((k, i) => {
      const sin = high * k * (i % 2 ? -1 : 1);
      fold.x.push(x);
      fold.z.push(z);
      fold.angle.push(Math.asin(sin) * 180 / Math.PI);
      x += w * Math.sqrt(1 - sin * sin);
      z -= w * sin;
    });
    fold.span = x;
    return fold;
  }

  /** Centro (px, dentro il libro) della pagina `focus`, anche a metà tra due */
  private centre(fold: Fold, focus: number): number {
    const middles = fold.x.map((x, i) => x + this.pageWidth * Math.cos(fold.angle[i] * Math.PI / 180) / 2);
    return this.at(middles, focus);
  }

  private at(values: number[], index: number): number {
    const i = Math.min(values.length - 1, Math.max(0, Math.floor(index)));
    const next = values[Math.min(values.length - 1, i + 1)];
    return values[i] + (next - values[i]) * (index - i);
  }

  /** Quale pagina portare avanti perché il suo centro finisca sotto il puntatore */
  private focusAt(pointerX: number): number {
    const open = this.openWidth();
    let low = 0, high = this.pages().length - 1;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      const fold = this.fold(mid, open);
      if (this.centre(fold, mid) + (this.width - fold.span) / 2 < pointerX) low = mid; else high = mid;
    }
    return (low + high) / 2;
  }

  private measure(): void {
    const el = this.stage().nativeElement;
    this.width = el.clientWidth;
    this.pageWidth = Math.min(el.clientHeight * PANEL_RATIO, this.width * 0.74);
    this.roaming = this.width < this.pageWidth * 2.7;
    el.style.setProperty('--w', `${this.pageWidth}px`);
    if (!this.roaming) this.count.set(Math.max(MIN_PAGES, Math.ceil(FULLNESS * this.width / this.pageWidth)));
    this.target = Math.min(this.target, this.pages().length - 1);
    this.focus = Math.min(this.focus, this.pages().length - 1);
    this.wake();
  }

  // ── Giro automatico ──

  private startTour(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.tourTimer = setInterval(() => {
      if (!this.visible || document.hidden) return;
      if (this.tourStops++ >= this.pages().length) return this.stopTour();
      this.moveTo((Math.round(this.target) + 1) % this.pages().length);
    }, TOUR_MS);
  }

  private stopTour(): void {
    if (this.tourTimer) clearInterval(this.tourTimer);
    this.tourTimer = null;
  }
}
