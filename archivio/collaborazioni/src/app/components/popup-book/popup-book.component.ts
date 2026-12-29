import {
  AfterViewInit, Component, computed, ElementRef, inject, input, NgZone, OnDestroy, signal, viewChild, viewChildren,
} from '@angular/core';
import { NgStyle } from '@angular/common';
import { PAGE, stageLayout } from '../../services/popup-stage';

/** Figura del libro: sagoma ritagliata (PNG trasparente) o foto su cartoncino bianco */
export interface PopupFigure {
  src: string;
  card: boolean;
}

/** Angolo (gradi) tra le due pagine: chiuso, socchiuso (gli occhi sbirciano fuori) e aperto */
const CLOSED = 3;
const AJAR = 24;
const OPEN = 112;
/**
 * Quando scatta: basta che la piega o il bordo alto del libro salgano sopra queste altezze dello schermo
 * (0 = in alto, 1 = in basso). Si richiude solo uscendo del tutto dal basso.
 */
const OPENS = { fold: 0.82, top: 0.4 };
const CLOSES = { fold: 1, top: 0.55 };
/** Libri affiancati: si aprono uno dopo l'altro (ms da un bordo all'altro dello schermo) */
const STAGGER = 600;
/** Altezza della piega nel componente: 106 centesimi sui 151 di .scene (la prospettiva la alza rispetto al suo top) */
const FOLD_AT = 106 / 151;
/** Sotto questo angolo dentro il libro è buio */
const LIT = 80;
const DARKNESS = 0.42;

/** Molle: rigidità e attrito. La pagina quasi non rimbalza, le figure di carta oscillano un po' */
const PAGE_SPRING = { k: 28, c: 7.4 };
/** Con il mouse (PC) tutto più calmo: la pagina si ferma senza rimbalzo, le figure si muovono appena */
const PAGE_SPRING_PC = { k: 28, c: 10.6 };
const SWAY_PC = 0.2;
const FOLD_SPRING = { k: 190, c: 8 };
const LEAN_SPRING = { k: 120, c: 5 };
/** Quanto la pagina, accelerando, piega indietro le figure e le fa dondolare di lato */
const INERTIA = { fold: 0.5, lean: 0.24 };
/** Spinta del mouse che passa: gradi al secondo per ogni px al millisecondo */
const WIND = 3.5;
const MAX_LEAN = 13;
/** Fogli che danno spessore alla base: le pagine e, sotto, la copertina */
const LAYERS = { pages: 5, board: 2 };

interface Spring {
  at: number;
  speed: number;
}

const still = (at = 0): Spring => ({ at, speed: 0 });
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Libro pop-up di una collaborazione, erede della bustina di feltro: chiuso ne ha la forma e la cucitura,
 * aperto fa alzare in piedi le figure.
 *
 * La meccanica è quella vera dei pop-up a 90°: le figure restano parallele alla pagina di fondo, quindi
 * un solo angolo (--theta) muove tutto il libro. Qui si calcolano gli angoli, la geometria è nel CSS.
 * Scorrendo si socchiude, poi scatta. Una volta aperto sta fermo: al passaggio del mouse si muovono
 * appena solo le figure. Colori da chi lo usa: --back, --front, --stitch.
 */
@Component({
  selector: 'app-popup-book',
  standalone: true,
  imports: [NgStyle],
  templateUrl: './popup-book.component.html',
  styleUrl: './popup-book.component.css',
  host: { '[style.--wall]': 'page.wall', '[style.--floor]': 'page.floor' },
})
export class PopupBookComponent implements AfterViewInit, OnDestroy {
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly page = PAGE;
  readonly pages = LAYERS.pages;
  readonly layers = Array.from({ length: LAYERS.pages + LAYERS.board }, (_, i) => i + 1);
  /** Sagoma della pagina: l'apertura della vecchia bustina */
  readonly paper = 'M0,36Q0,24 11,19C64,-5 112,12 150,16C188,12 236,-5 289,19Q300,24 300,36V315H0Z';

  figures = input.required<PopupFigure[]>();
  title = input.required<string>();
  text = input('');
  cta = input('');

  /** Proporzioni delle immagini, per indirizzo (0 = immagine non caricabile) */
  private ratios = signal<Record<string, number>>({});
  /** Il libro resta chiuso finché le immagini non sono tutte arrivate */
  private ready = computed(() => this.figures().every(f => this.ratios()[f.src] !== undefined));

  cast = computed(() => {
    const places = stageLayout(this.figures().map(f => this.ratios()[f.src] || 1));
    return places.map(({ x, z, w, h }, i) => ({ ...this.figures()[i], x, w, place: { '--x': x, '--z': z, '--w': w, '--h': h } }));
  });

  private book = viewChild.required<ElementRef<HTMLElement>>('book');
  private panels = viewChildren<ElementRef<HTMLElement>>('figure');

  private angle = still(CLOSED);
  /** Oscillazione di ogni figura: avanti e indietro, di lato */
  private folds: Spring[] = [];
  private leans: Spring[] = [];

  private pointer: { x: number; time: number } | null = null;

  /** Istante in cui il libro ha avuto il via (0 = non ancora) */
  private cue = 0;
  private frame = 0;
  private last = 0;
  private abort = new AbortController();
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private mouse = matchMedia('(hover: hover)');

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const options = { passive: true, signal: this.abort.signal };
      window.addEventListener('scroll', () => this.wake(), options);
      window.addEventListener('resize', () => this.wake(), options);
      this.host.addEventListener('pointermove', e => this.onPointerMove(e), options);
      this.host.addEventListener('pointerleave', () => this.onPointerLeave(), options);
    });
    this.render();
    this.wake();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
  }

  onImage(src: string, event?: Event): void {
    const img = event?.target as HTMLImageElement | undefined;
    const ratio = img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    this.ratios.update(all => ({ ...all, [src]: ratio }));
    this.wake();
  }

  // ── Mouse ──

  private onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || this.calm.matches) return;
    const box = this.host.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    if (this.pointer) {
      const speed = (event.clientX - this.pointer.x) / Math.max(8, event.timeStamp - this.pointer.time);
      this.cast().forEach((f, i) => {
        const distance = (x * 100 - f.x) / (f.w * 0.6);
        if (this.leans[i]) this.leans[i].speed += speed * WIND * Math.exp(-(distance ** 2));
      });
    }
    this.pointer = { x: event.clientX, time: event.timeStamp };
    this.wake();
  }

  private onPointerLeave(): void {
    this.pointer = null;
  }

  // ── Movimento ──

  private wake(): void {
    if (!this.frame) this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(t => this.tick(t)));
  }

  private tick(time: number): void {
    this.frame = 0;
    const goal = this.goal(time);
    const elapsed = limit((time - this.last) / 1000, 0, 0.05);
    this.last = time;

    if (this.calm.matches) {
      this.angle = still(goal);
      this.render();
      return;
    }

    for (let i = this.folds.length; i < this.cast().length; i++) {
      this.folds.push(still());
      this.leans.push(still());
    }
    // passi corti: con le molle rigide un fotogramma lungo farebbe esplodere il calcolo
    const steps = Math.ceil(elapsed / 0.008);
    for (let s = 0; s < steps; s++) this.step(goal, elapsed / steps);

    const moving = [this.angle, ...this.folds, ...this.leans].some(s => Math.abs(s.speed) > 0.2)
      || Math.abs(this.angle.at - goal) > 0.05;
    this.render();
    // il via è dato ma tocca prima al libro accanto: si aspetta il turno
    if (moving || (this.cue && goal !== OPEN)) this.wake();
  }

  private step(goal: number, dt: number): void {
    const pc = this.mouse.matches;
    const push = this.pull(this.angle, goal, pc ? PAGE_SPRING_PC : PAGE_SPRING, dt) * (pc ? SWAY_PC : 1);
    this.folds.forEach(f => this.pull(f, 0, FOLD_SPRING, dt, -push * INERTIA.fold));
    this.leans.forEach((l, i) => {
      this.pull(l, 0, LEAN_SPRING, dt, push * INERTIA.lean * (i % 2 ? 1 : -1));
      l.at = limit(l.at, -MAX_LEAN, MAX_LEAN);
    });
  }

  /** Un passo della molla verso `goal`; restituisce l'accelerazione */
  private pull(spring: Spring, goal: number, { k, c }: { k: number; c: number }, dt: number, force = 0): number {
    const acceleration = (goal - spring.at) * k - spring.speed * c + force;
    spring.speed += acceleration * dt;
    spring.at += spring.speed * dt;
    return acceleration;
  }

  /** Angolo a cui tende il libro: salendo nello schermo si socchiude, poi scatta */
  private goal(time: number): number {
    if (!this.ready()) return CLOSED;
    if (this.calm.matches) return OPEN;
    const box = this.host.getBoundingClientRect();
    const top = box.top / innerHeight;
    const fold = (box.top + box.height * FOLD_AT) / innerHeight;
    if (!this.cue && (fold <= OPENS.fold || top <= OPENS.top)) this.cue = time;
    else if (this.cue && fold > CLOSES.fold && top > CLOSES.top) this.cue = 0;
    if (this.cue && time - this.cue >= box.left / innerWidth * STAGGER) return OPEN;
    return CLOSED + (AJAR - CLOSED) * limit((1.1 - fold) / (1.1 - OPENS.fold), 0, 1);
  }

  private render(): void {
    const { style } = this.book().nativeElement;
    const angle = Math.max(CLOSED, this.angle.at);
    style.setProperty('--theta', `${angle.toFixed(2)}deg`);
    // i tondi d'ombra si allargano mentre le figure si alzano
    style.setProperty('--rise', Math.min(1, angle / OPEN).toFixed(3));
    style.setProperty('--dark', (DARKNESS * Math.max(0, 1 - angle / LIT)).toFixed(3));
    this.panels().forEach(({ nativeElement: el }, i) => {
      el.style.setProperty('--fold', `${(this.folds[i]?.at ?? 0).toFixed(2)}deg`);
      el.style.setProperty('--lean', `${(this.leans[i]?.at ?? 0).toFixed(2)}deg`);
    });
  }
}
