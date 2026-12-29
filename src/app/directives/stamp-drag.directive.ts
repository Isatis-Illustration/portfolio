import { Directive, ElementRef, inject, input, output, signal } from '@angular/core';

/** Sotto questa distanza (px) è un clic, sopra è un trascinamento */
const SLOP = 6;
const FLIGHT_MS = 460;

interface Point { x: number; y: number; }

/**
 * Un francobollo che si afferra, si sposta e si lascia, con mouse o dito.
 * I posti dove può finire sono gli elementi con `data-place`; il posto 0 è la lettera, tutto il foglio.
 * Qui c'è solo il gesto: chi lo usa scambia i francobolli e poi li fa volare con `take()` e `flyFrom()`.
 */
@Directive({
  selector: '[appStampDrag]',
  host: {
    '[attr.data-place]': 'place()',
    '[class.held]': 'held()',
    '(pointerdown)': 'grab($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'cancel()',
    '(click)': 'click($event)',
  },
})
export class StampDragDirective {
  place = input.required<number>({ alias: 'appStampDrag' });
  /** Il posto su cui sta passando, null se nessuno */
  over = output<number | null>();
  /** Lasciato su un altro posto */
  dropped = output<number>();
  /** Clic, tap o Invio, senza trascinare */
  picked = output<void>();

  held = signal(false);

  private el: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private start: Point | null = null;
  private dragged = false;
  private target: number | null = null;
  private flight?: Animation;

  grab(event: PointerEvent): void {
    if (event.button !== 0 || !event.isPrimary) return;
    this.start = { x: event.pageX, y: event.pageY };
    this.dragged = false;
    this.el.setPointerCapture(event.pointerId);
  }

  move(event: PointerEvent): void {
    if (!this.start || !event.isPrimary) return;
    const x = event.pageX - this.start.x;
    const y = event.pageY - this.start.y;
    if (!this.dragged && Math.hypot(x, y) < SLOP) return;
    if (!this.dragged) {
      this.flight?.cancel();
      this.dragged = true;
      this.held.set(true);
    }
    this.el.style.translate = `${x}px ${y}px`;
    this.aim(this.placeBelow());
  }

  release(): void {
    const target = this.target;
    this.start = null;
    if (!this.held()) return;
    this.held.set(false);
    this.aim(null);
    if (target === null) this.flyFrom(this.take());
    else this.dropped.emit(target);
  }

  cancel(): void {
    this.aim(null);
    this.release();
    this.dragged = false;
  }

  /** Dopo un trascinamento il browser manda anche un clic, da ignorare. Da tastiera detail è 0 */
  click(event: MouseEvent): void {
    if (this.dragged && event.detail) return;
    this.picked.emit();
  }

  /** Dov'è adesso il centro del francobollo; poi lo rimette al suo posto */
  take(): Point {
    const from = this.centre();
    this.flight?.cancel();
    this.el.style.translate = '';
    return from;
  }

  /** Arriva al suo posto partendo da un punto dello schermo, e si attacca */
  flyFrom(from: Point): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = this.centre();
    this.flight = this.el.animate([
      { translate: `${from.x - to.x}px ${from.y - to.y}px`, scale: 1.12, zIndex: 5 },
      { translate: '0px 0px', scale: 1.12, zIndex: 5, offset: 0.72, easing: 'ease-in' },
      { translate: '0px 0px', scale: 1, zIndex: 5 },
    ], { duration: FLIGHT_MS, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
  }

  private aim(target: number | null): void {
    if (target === this.target) return;
    this.target = target;
    this.over.emit(target);
  }

  /** Il posto sotto il centro del francobollo, escluso il suo */
  private placeBelow(): number | null {
    const { x, y } = this.centre();
    for (const el of document.elementsFromPoint(x, y)) {
      const place = el.closest<HTMLElement>('[data-place]')?.dataset['place'];
      if (place !== undefined && +place !== this.place()) return +place;
    }
    return null;
  }

  private centre(): Point {
    const box = this.el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
}
