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
const FULLNESS = 2.1;
/** Se le opere non bastano il libro si ferma a questa apertura (1 = tutto steso) e lascia vedere i bordi */
const MAX_OPEN = 0.62;
/** Aria ai lati del libro (quota dello schermo): anche la prima e l'ultima pagina si vedono intere */
const SIDE = 0.022;
/** Quanto spazio in più prendono le pagine vicine a quella in primo piano */
const SPREAD = 1.2;
/** Una pagina piegata non si vede mai più stretta di così (quota della pagina): deve restare raggiungibile */
const NARROW = 0.15;
/** La pagina si apre tenendo il puntatore almeno a questa distanza dai suoi bordi (quota della pagina) */
const INNER = 0.25;
/** Una pagina si apre quando il puntatore ci rallenta: meno di STILL_PX in DWELL_MS... */
const DWELL_MS = 80;
const STILL_PX = 20;
/** ...o se ci resta comunque sopra così a lungo (ms) */
const PATIENCE_MS = 200;
/** Distanza di chi guarda (px). Più è vicina, più le pagine ai lati si coprono tra loro */
const PERSPECTIVE = 3200;
/** Inseguimento a ogni fotogramma (0-1) */
const FOLLOW = 0.13;
const OPENING_MS = 1700;
/** Giro automatico: pausa su ogni pagina. Un giro solo, e si ferma alla prima interazione */
const TOUR_MS = 3200;
const DRAG_THRESHOLD = 6;
const MIN_PAGES = 7;

/** Pieghe del libro nello spazio, da sinistra: una più delle pagine */
interface Folds {
  x: number[];
  z: number[];
}

/** Il libro in una posizione: quanto è aperta ogni pagina (coseno dell'angolo) e dove sta quella in primo piano */
interface Pose {
  open: number[];
  front: number;
  x: number;
  z: number;
}

/**
 * Leporello: il libro a fisarmonica degli albi per l'infanzia, in 3D.
 *
 * Le pagine sono rigide e unite dalle pieghe, come quelle vere. Quella in primo piano si stende, le altre
 * si dividono lo spazio che resta ai suoi lati, tutte dentro lo schermo.
 * Mouse: si apre la pagina che si vede sotto il puntatore, e si apre lì, senza scappare di lato.
 * Dito: si trascina. Tastiera: Tab tra le pagine, Invio apre.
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

  /** Pagina in primo piano, anche a metà tra due mentre si trascina */
  private target = -1;
  private pose: Pose | null = null;
  private goal: Pose | null = null;
  /** Le pieghe come si vedono sullo schermo (px), aggiornate a ogni fotogramma */
  private seen: number[] = [];
  private announced = -1;
  private openedAt = 0;
  private frame = 0;

  private pointer = 0;
  /** Pagina sotto il puntatore, da quando c'è (ms) e da quale punto si sta contando la sosta (px) */
  private hovered = -1;
  private enteredAt = 0;
  private restingAt = 0;
  private dwellTimer: ReturnType<typeof setTimeout> | undefined;

  private drag: { id: number; x: number; focus: number; moved: boolean } | null = null;
  private swallowClick = false;

  private tourTimer: ReturnType<typeof setInterval> | null = null;
  private tourStops = 0;
  private visible = true;

  private resizeObserver = new ResizeObserver(() => this.measure());
  private viewObserver = new IntersectionObserver(e => this.visible = e[e.length - 1].isIntersecting, { threshold: 0.4 });

  constructor() {
    // le pagine cambiano di numero con le opere e con la larghezza dello schermo
    effect(() => {
      this.panels();
      untracked(() => this.refresh());
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.openedAt = performance.now();
      this.measure();
      this.resizeObserver.observe(this.stage().nativeElement);
      this.viewObserver.observe(this.stage().nativeElement);
      this.startTour();
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.dwellTimer);
    this.stopTour();
    this.resizeObserver.disconnect();
    this.viewObserver.disconnect();
  }

  // ── Gesti ──

  onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.stopTour();
      this.pointer = event.clientX - this.stage().nativeElement.getBoundingClientRect().left;
      this.hover(this.pageAt(this.pointer));
      return;
    }
    if (!this.drag || event.pointerId !== this.drag.id) return;
    const dx = event.clientX - this.drag.x;
    if (Math.abs(dx) > DRAG_THRESHOLD) this.drag.moved = true;
    this.moveTo(this.drag.focus - dx / (this.pageWidth * 0.8));
  }

  onPointerLeave(): void {
    this.hover(-1);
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

  /** Apre la pagina solo se il puntatore ci rallenta: andando verso una lontana, quelle in mezzo stanno ferme */
  private hover(page: number): void {
    const now = performance.now();
    if (page !== this.hovered) this.enteredAt = now;
    else if (Math.abs(this.pointer - this.restingAt) < STILL_PX) return;
    this.hovered = page;
    this.restingAt = this.pointer;
    clearTimeout(this.dwellTimer);
    if (page < 0 || page === this.target) return;
    this.dwellTimer = setTimeout(() => {
      this.hovered = this.pageAt(this.pointer);
      if (this.hovered !== this.target) this.moveTo(this.hovered, this.pointer);
    }, Math.max(0, Math.min(DWELL_MS, this.enteredAt + PATIENCE_MS - now)));
  }

  /** La pagina che si vede in quel punto dello schermo */
  private pageAt(x: number): number {
    if (!this.goal) return -1;
    // quella che si sta aprendo vale già per tutto il posto che occuperà
    const { front, x: left } = this.goal;
    if (front === this.target && x >= left && x <= left + this.pageWidth) return front;
    const next = this.seen.findIndex((fold, i) => i > 0 && x < fold);
    return next < 0 ? this.pages().length - 1 : next - 1;
  }

  // ── Movimento ──

  /** Porta in primo piano una pagina: al suo posto naturale o, con il mouse, sotto il puntatore */
  private moveTo(focus: number, pointer?: number): void {
    if (!this.pageWidth) return;
    if (pointer === undefined) this.hovered = -1;
    this.target = Math.min(this.pages().length - 1, Math.max(0, focus));
    const front = Math.round(this.target);
    const before = Math.floor(this.target), t = this.target - before;
    const a = this.settle(before, pointer);
    const b = t ? this.settle(before + 1) : a;
    const goal = this.goal = {
      front,
      open: a.open.map((o, i) => mix(o, b.open[i], t)),
      x: mix(a.x[front], b.x[front], t),
      z: mix(a.z[front], b.z[front], t),
    };

    if (this.pose?.open.length !== goal.open.length) {
      this.pose = { ...goal };
    } else if (this.pose.front !== front) {
      // la nuova pagina parte da dove si trova adesso
      const { x, z } = this.unfold(this.pose);
      this.pose = { ...this.pose, front, x: x[front], z: z[front] };
    }

    if (front !== this.announced) {
      this.announced = front;
      this.focused.emit(this.pages()[front]);
    }
    this.wake();
  }

  private wake(): void {
    if (!this.frame) this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(t => this.tick(t)));
  }

  private tick(time: number): void {
    this.frame = 0;
    const { pose, goal } = this;
    if (!pose || !goal) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const opening = reduced ? 1 : Math.min(1, Math.max(0, (time - this.openedAt) / OPENING_MS));

    const still = reduced || (Math.abs(goal.x - pose.x) < 0.3 && Math.abs(goal.z - pose.z) < 0.3
      && goal.open.every((o, i) => Math.abs(o - pose.open[i]) < 0.001));
    const step = still ? 1 : FOLLOW;
    this.pose = {
      front: pose.front,
      open: pose.open.map((o, i) => mix(o, goal.open[i], step)),
      x: mix(pose.x, goal.x, step),
      z: mix(pose.z, goal.z, step),
    };

    this.render(1 - (1 - opening) ** 4);
    if (opening < 1 || !still) this.wake();
    // assestandosi il libro può aver portato un'altra pagina sotto il mouse fermo
    else if (this.hovered >= 0) this.hover(this.pageAt(this.pointer));
  }

  /** `opening` da 0 (libro chiuso al centro) a 1 */
  private render(opening: number): void {
    const { front, open, x, z } = this.pose!;
    const folds = this.unfold({
      front, z,
      open: open.map((o, i) => mix(i === front ? 1 : 0.02, o, opening)),
      x: mix((this.width - this.pageWidth) / 2, x, opening),
    });
    const centre = this.width / 2;
    this.seen = folds.x.map((fx, i) => centre + (fx - centre) * PERSPECTIVE / (PERSPECTIVE - folds.z[i]));

    this.panels().forEach(({ nativeElement: el }, i) => {
      if (i >= open.length) return;
      const angle = Math.atan2(folds.z[i] - folds.z[i + 1], folds.x[i + 1] - folds.x[i]);
      el.style.transform = `translate3d(${folds.x[i].toFixed(2)}px, 0, ${folds.z[i].toFixed(2)}px) rotateY(${angle.toFixed(4)}rad)`;
      // la luce viene da sinistra: le pagine voltate a destra restano in ombra
      el.style.setProperty('--shade', (Math.abs(Math.sin(angle)) * (angle > 0 ? 0.44 : 0.1)).toFixed(3));
    });
  }

  /** Dalla posa alle pieghe, partendo dalla pagina in primo piano: le pagine vanno alternate avanti e indietro */
  private unfold({ open, front, x, z }: Pose): Folds {
    const w = this.pageWidth;
    const rise = (i: number) => w * Math.sqrt(Math.max(0, 1 - open[i] ** 2)) * (i % 2 ? 1 : -1);
    const folds: Folds = { x: [], z: [] };
    folds.x[front] = x;
    folds.z[front] = z;
    for (let i = front; i < open.length; i++) {
      folds.x[i + 1] = folds.x[i] + w * open[i];
      folds.z[i + 1] = folds.z[i] + rise(i);
    }
    for (let i = front - 1; i >= 0; i--) {
      folds.x[i] = folds.x[i + 1] - w * open[i];
      folds.z[i] = folds.z[i + 1] - rise(i);
    }
    return folds;
  }

  /**
   * Il libro fermo con la pagina `front` stesa. Prima si decide dove si devono vedere le pieghe sullo schermo,
   * poi si trovano i punti nello spazio che si vedono proprio lì: così nessuna pagina esce dai lati o sparisce
   * dietro un'altra, anche se la prospettiva sposta quelle più vicine o più lontane.
   */
  private settle(front: number, pointer?: number): Folds & { open: number[] } {
    const { left, widths } = this.arrange(front, pointer);
    const w = this.pageWidth, n = widths.length;
    const folds: Folds = { x: [], z: [] };
    folds.x[front] = left;
    folds.x[front + 1] = left + w;
    folds.z[front] = folds.z[front + 1] = 0;

    let edge = left + w;
    for (let i = front + 1; i < n; i++) this.hinge(folds, i, i + 1, edge += widths[i], i % 2 === 1);
    edge = left;
    for (let i = front - 1; i >= 0; i--) this.hinge(folds, i + 1, i, edge -= widths[i], i % 2 === 0);

    return { ...folds, open: widths.map((_, i) => (folds.x[i + 1] - folds.x[i]) / w) };
  }

  /** Mette la piega `to` a una pagina di distanza da `from`, nel punto che sullo schermo si vede a `edge` px */
  private hinge(folds: Folds, from: number, to: number, edge: number, nearer: boolean): void {
    const slope = (edge - this.width / 2) / PERSPECTIVE;
    const gap = this.width / 2 + slope * (PERSPECTIVE - folds.z[from]) - folds.x[from];
    const root = Math.sqrt(Math.max(0, this.pageWidth ** 2 * (1 + slope ** 2) - gap ** 2));
    const rise = (gap * slope + (nearer ? root : -root)) / (1 + slope ** 2);
    folds.x[to] = folds.x[from] + gap - slope * rise;
    folds.z[to] = folds.z[from] + rise;
  }

  /** Quanto si vede larga ogni pagina e dove comincia quella in primo piano */
  private arrange(front: number, pointer?: number): { left: number; widths: number[] } {
    const w = this.pageWidth, n = this.pages().length;
    const room = this.span() - w;
    const weights = Array.from({ length: n }, (_, i) => 1 + SPREAD / (i - front) ** 2);
    const natural = this.share(weights.filter((_, i) => i !== front), room);
    let before = natural.slice(0, front).reduce((a, b) => a + b, 0);
    const under = (left: number) => pointer === undefined ? left
      : clamp(left, pointer - w * (1 - INNER), pointer - w * INNER);

    // da telefono il libro è più largo dello schermo e scorre: la pagina in primo piano sta al centro
    if (this.roaming) return { left: under((this.width - w) / 2), widths: [...natural.slice(0, front), w, ...natural.slice(front)] };

    const start = (this.width - this.span()) / 2, after = n - 1 - front;
    before = clamp(under(start + before) - start,
      Math.max(front * w * NARROW, room - after * w), Math.min(front * w, room - after * w * NARROW));
    return {
      left: start + before,
      widths: [...this.share(weights.slice(0, front), before), w, ...this.share(weights.slice(front + 1), room - before)],
    };
  }

  /** Divide `room` px tra le pagine secondo i pesi, senza stringerne una sotto il minimo o oltre la sua larghezza */
  private share(weights: number[], room: number): number[] {
    const w = this.pageWidth;
    const widths = (unit: number) => weights.map(k => clamp(k * unit, w * NARROW, w));
    let low = 0, high = w;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (widths(mid).reduce((a, b) => a + b, 0) < room) low = mid; else high = mid;
    }
    return widths(high);
  }

  /** Larghezza del libro sullo schermo */
  private span(): number {
    const n = this.pages().length;
    return this.roaming ? this.pageWidth * Math.min(4, n)
      : Math.min(this.width * (1 - 2 * SIDE), this.pageWidth * Math.max(1, n * MAX_OPEN));
  }

  private measure(): void {
    const el = this.stage().nativeElement;
    // la pagina può non essere ancora impaginata: il ResizeObserver richiama quando lo è
    if (!el.clientWidth || !el.clientHeight) return;
    this.width = el.clientWidth;
    this.pageWidth = Math.min(el.clientHeight * PANEL_RATIO, this.width * 0.74);
    this.roaming = this.width < this.pageWidth * 2.7;
    el.style.setProperty('--w', `${this.pageWidth}px`);
    el.style.perspective = `${PERSPECTIVE}px`;
    if (!this.roaming) this.count.set(Math.max(MIN_PAGES, Math.ceil(FULLNESS * this.width / this.pageWidth)));
    this.refresh();
  }

  private refresh(): void {
    const n = this.pages().length;
    if (n) this.moveTo(this.target < 0 ? Math.floor((n - 1) / 2) : this.target);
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

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
