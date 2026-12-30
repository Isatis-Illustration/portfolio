import {
  AfterViewInit, Component, computed, effect, ElementRef, inject, input, NgZone, OnDestroy, output, signal, untracked, viewChild,
  viewChildren,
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
/** Se lo schermo è largo meno di così (in pagine) l'apertura si stringe, o il libro non ci starebbe */
const ROOMY = 4.6;
/** Quanto si stende la pagina in primo piano: 1 = del tutto piatta */
const FLATTEN = 0.93;
/** Aria ai lati del libro (quota dello schermo): anche la prima e l'ultima pagina si vedono intere */
const SIDE = 0.022;
/** Una pagina piegata non si vede mai più stretta di così (quota della pagina), nemmeno ai lati */
const NARROW = 0.17;
/** Margine bianco della pagina (quota della larghezza, come il padding di .paper) */
const MARGIN = 0.026;
/** Distanza di chi guarda (in larghezze dello schermo). Più è vicina, più le pagine ai lati si coprono tra loro */
const DISTANCE = 2;
/** Altezza degli occhi: 0 = in cima al libro, 1 = al piano del tavolo */
const EYES = 0.08;
/** Inseguimento del puntatore a ogni fotogramma (0-1) */
const FOLLOW = 0.13;
const OPENING_MS = 1700;
/** Giro automatico: pausa su ogni pagina. Un giro solo, e si ferma alla prima interazione */
const TOUR_MS = 3200;
const DRAG_THRESHOLD = 6;
const MIN_PAGES = 7;
/** Quanto la zona dell'ombra sporge dal libro (px): lo stesso valore è in .under */
const OVERHANG = 60;

interface Fold {
  /** Posizione e profondità di ogni piega, da sinistra: una più delle pagine */
  x: number[];
  z: number[];
  /** Angolo (gradi) di ogni pagina */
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
 *
 * Ombra: una sola per tutto il libro, leggera come quella dei fogli e delle bustine. È la sagoma del libro
 * (`--book`) sfocata, e viene prima delle pagine nel template: non può finire su un disegno.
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
  /** Le opere sono state scelte una a una: si mostrano tutte, finché il libro sta nello schermo */
  whole = input(false);
  /** Opera in primo piano */
  focused = output<Content>();

  private count = signal(MIN_PAGES);
  pages = computed(() => this.works().slice(0, this.count()).map(w => ({ ...w, src: cloudinaryResized(w.imageUrl ?? '', IMAGE_WIDTH.card) })));

  /** Pagina cliccata: è quella che si trasforma nel dettaglio (view transition) */
  leaving = signal<number | null>(null);

  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private panels = viewChildren<ElementRef<HTMLElement>>('panel');

  private width = 0;
  private height = 0;
  private pageWidth = 0;
  /** Libro più largo dello schermo (telefono): la vista segue la pagina in primo piano */
  private roaming = false;
  /** Distanza di chi guarda (px) */
  private distance = 0;
  private spread = SPREAD;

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

  constructor() {
    // le pagine cambiano di numero con la larghezza dello schermo: quelle appena arrivate vanno messe al loro posto
    effect(() => {
      this.panels();
      untracked(() => this.moveTo(this.target));
    });
    // le opere possono cambiare a libro aperto (il sito riscarica i contenuti ogni tanto)
    effect(() => {
      this.works();
      this.whole();
      untracked(() => { if (this.width) this.measure(); });
    });
  }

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
    const { fold, shift, front } = this.place(this.focus, opening);
    this.castShadow(this.seen(fold, shift, front));

    this.panels().forEach(({ nativeElement: el }, i) => {
      if (i >= fold.angle.length) return;
      const angle = fold.angle[i];
      el.style.transform = `translate3d(${(fold.x[i] + shift).toFixed(2)}px, 0, ${(fold.z[i] - front).toFixed(2)}px) rotateY(${angle.toFixed(2)}deg)`;
      el.style.setProperty('--slant', Math.sin(Math.abs(angle) * Math.PI / 180).toFixed(3));
    });
  }

  /** Sagoma dell'ombra: in basso segue il piede delle pagine, in alto si ferma a metà, dove le pagine la coprono */
  private castShadow(folds: { x: number; scale: number }[]): void {
    const eyes = this.height * EYES;
    const point = (x: number, y: number) => `${(x + OVERHANG).toFixed(1)}px ${(y + OVERHANG).toFixed(1)}px`;
    const feet = folds.map(({ x, scale }) => point(x, eyes + (this.height - eyes) * scale));
    const middle = this.height / 2;
    this.stage().nativeElement.style.setProperty('--book',
      `polygon(${[point(folds[0].x, middle), ...feet, point(folds[folds.length - 1].x, middle)].join()})`);
  }

  /** Dove si vede ogni piega sullo schermo (px) e quanto la prospettiva la ingrandisce */
  private seen(fold: Fold, shift: number, front: number): { x: number; scale: number }[] {
    const middle = this.width / 2;
    return fold.x.map((x, i) => {
      const scale = this.distance / (this.distance - fold.z[i] + front);
      return { x: middle + (x + shift - middle) * scale, scale };
    });
  }

  /**
   * Il libro piegato e messo al suo posto. Da telefono la pagina in primo piano sta al centro. Da PC il libro va da
   * un lato all'altro dello schermo: la prospettiva allarga le pagine più vicine, quindi la misura si corregge
   * su come lo si vede davvero, così la prima e l'ultima non escono dai bordi.
   */
  private place(focus: number, opening = 1, n = this.pages().length): { fold: Fold; shift: number; front: number } {
    const w = this.pageWidth, closed = w * 1.04;
    if (this.roaming) {
      const fold = this.fold(focus, closed + (w * Math.min(4, n) - closed) * opening, NARROW * opening, n);
      return { fold, shift: this.width / 2 - this.centre(fold, focus), front: this.at(fold.z, focus) };
    }

    const room = this.room(), most = w * n * MAX_OPEN;
    let span = Math.min(room, most), drift = 0;
    for (let i = 0; i < 5; i++) {
      const fold = this.fold(focus, span, NARROW, n);
      const edges = this.seen(fold, (this.width - fold.span) / 2 + drift, this.at(fold.z, focus)).map(e => e.x);
      const left = Math.min(...edges), right = Math.max(...edges);
      span = Math.min(most, span * room / (right - left));
      drift += (this.width - left - right) / 2;
    }
    const fold = this.fold(focus, closed + (span - closed) * opening, NARROW * opening, n);
    return { fold, shift: (this.width - fold.span) / 2 + drift * opening, front: this.at(fold.z, focus) };
  }

  /**
   * Piega il libro: `span` è la larghezza da occupare. L'inclinazione di base si trova per bisezione.
   * Attorno al primo piano il seno dell'angolo cala con una campana larga: così le pieghe avanti e
   * indietro si compensano e il libro resta dritto invece di girare di lato.
   * Ai lati una pagina su due dà le spalle a chi guarda: si piega solo finché se ne vede ancora `narrow`.
   */
  private fold(focus: number, span: number, narrow = NARROW, n = this.pages().length): Fold {
    const w = this.pageWidth;
    const flat = Array.from({ length: n }, (_, i) => 1 - FLATTEN * Math.exp(-((i - focus) ** 2) / (2 * this.spread ** 2)));
    const sine = (slant: number, i: number, x: number) => {
      const away = (x - span / 2) / this.distance * (i % 2 ? -1 : 1);
      return Math.min(slant * flat[i], Math.sin(Math.acos(narrow / Math.hypot(1, away)) - Math.atan(away)));
    };
    const widthFor = (slant: number) => flat.reduce((x, _, i) => x + w * Math.sqrt(1 - sine(slant, i, x) ** 2), 0);

    let low = 0, high = 0.9995;
    for (let i = 0; i < 22; i++) {
      const mid = (low + high) / 2;
      if (widthFor(mid) > span) low = mid; else high = mid;
    }

    const fold: Fold = { x: [], z: [], angle: [], span: 0 };
    let x = 0, z = 0;
    flat.forEach((_, i) => {
      const sin = sine(high, i, x) * (i % 2 ? -1 : 1);
      fold.x.push(x);
      fold.z.push(z);
      fold.angle.push(Math.asin(sin) * 180 / Math.PI);
      x += w * Math.sqrt(1 - sin * sin);
      z -= w * sin;
    });
    fold.x.push(x);
    fold.z.push(z);
    fold.span = x;
    return fold;
  }

  /** Centro (px, dentro il libro) della pagina `focus`, anche a metà tra due */
  private centre(fold: Fold, focus: number): number {
    const middles = fold.angle.map((_, i) => (fold.x[i] + fold.x[i + 1]) / 2);
    return this.at(middles, focus);
  }

  private at(values: number[], index: number): number {
    const i = Math.min(values.length - 1, Math.max(0, Math.floor(index)));
    const next = values[Math.min(values.length - 1, i + 1)];
    return values[i] + (next - values[i]) * (index - i);
  }

  /** Quale pagina portare avanti perché il suo centro finisca sotto il puntatore */
  private focusAt(pointerX: number): number {
    let low = 0, high = this.pages().length - 1;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      const { fold, shift } = this.place(mid);
      if (this.centre(fold, mid) + shift < pointerX) low = mid; else high = mid;
    }
    return (low + high) / 2;
  }

  /** Posto per il libro, tra le due arie laterali */
  private room(): number {
    return this.width * (1 - 2 * SIDE);
  }

  private measure(): void {
    const el = this.stage().nativeElement;
    this.width = el.clientWidth;
    this.height = el.clientHeight;
    this.pageWidth = Math.min(el.clientHeight * PANEL_RATIO, this.width * 0.74);
    this.roaming = this.width < this.pageWidth * 2.7;
    el.style.setProperty('--w', `${this.pageWidth}px`);
    this.spread = SPREAD * (this.roaming ? 1 : Math.min(1, this.room() / this.pageWidth / ROOMY) ** 2);
    this.distance = Math.max(1500, this.width * DISTANCE);
    el.style.perspective = `${this.distance}px`;
    el.style.perspectiveOrigin = `50% ${EYES * 100}%`;
    this.count.set(this.pagesFor(this.works().length));
    this.target = Math.min(this.target, this.pages().length - 1);
    this.focus = Math.min(this.focus, this.pages().length - 1);
    this.wake();
  }

  /** Quante delle opere disponibili entrano nel libro */
  private pagesFor(available: number): number {
    const usual = this.roaming ? this.count() : Math.max(MIN_PAGES, Math.ceil(FULLNESS * this.width / this.pageWidth));
    if (!this.whole()) return usual;
    if (this.roaming) return available;
    let n = available;
    while (n > usual && !this.fits(n)) n--;
    return n;
  }

  /** true se i disegni di un libro di `n` pagine restano nello schermo, qualunque sia la pagina in primo piano */
  private fits(n: number): boolean {
    const spare = MARGIN * this.pageWidth;
    // anche a metà tra due pagine: è lì che il libro è più largo
    for (let focus = 0; focus <= n - 1; focus += 0.5) {
      const { fold, shift, front } = this.place(focus, 1, n);
      const edges = this.seen(fold, shift, front).map(e => e.x);
      if (Math.min(...edges) < -spare || Math.max(...edges) > this.width + spare) return false;
    }
    return true;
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
