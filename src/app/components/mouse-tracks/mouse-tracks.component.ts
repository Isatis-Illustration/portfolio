import { Component, ElementRef, inject, NgZone, OnDestroy, viewChildren } from '@angular/core';

/** Distanza tra due impronte (px) e quanto restano (ms) */
const STRIDE = 24;
const FADE_MS = 1100;
/** Le zampe stanno dietro al puntatore (px) e ai lati della strada (px) */
const BEHIND = 26;
const SIDE = 5;
/** Impronte riusate a turno: più di quante se ne vedano insieme */
const POOL = 28;

/**
 * Le impronte del topo: il puntatore ha pestato la tinta di guado e lascia una scia che svanisce.
 * Solo con il mouse e mai se il visitatore ha chiesto meno movimento.
 */
@Component({
  selector: 'app-mouse-tracks',
  standalone: true,
  template: `
    @for (i of pool; track i) {
      <svg #print viewBox="-6 -6 12 12">
        <ellipse cy="2" rx="2.5" ry="2.1" />
        <ellipse cx="-3" cy="-1.1" rx="1" ry="1.5" transform="rotate(-28 -3 -1.1)" />
        <ellipse cy="-2.7" rx="1" ry="1.7" />
        <ellipse cx="3" cy="-1.1" rx="1" ry="1.5" transform="rotate(28 3 -1.1)" />
      </svg>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 80;
      overflow: hidden;
      pointer-events: none;
    }

    svg {
      position: absolute;
      top: -6px;
      left: -6px;
      width: 12px;
      height: 12px;
      fill: var(--color-inchiostro);
      opacity: 0;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class MouseTracksComponent implements OnDestroy {
  readonly pool = Array.from({ length: POOL }, (_, i) => i);
  private prints = viewChildren<ElementRef<SVGElement>>('print');
  private stop = new AbortController();

  private last: { x: number; y: number } | null = null;
  private step = 0;

  constructor() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { signal } = this.stop;
    inject(NgZone).runOutsideAngular(() => {
      window.addEventListener('pointermove', e => this.walk(e), { passive: true, signal });
      document.documentElement.addEventListener('pointerleave', () => this.last = null, { signal });
    });
  }

  ngOnDestroy(): void {
    this.stop.abort();
  }

  private walk({ clientX: x, clientY: y, pointerType }: PointerEvent): void {
    if (pointerType !== 'mouse') return;
    if (!this.last) {
      this.last = { x, y };
      return;
    }
    const dx = x - this.last.x, dy = y - this.last.y;
    const distance = Math.hypot(dx, dy);
    // un movimento veloce salta più passi: si segnano tutti, ma non oltre metà delle impronte disponibili
    const steps = Math.min(POOL / 2, Math.floor(distance / STRIDE));
    if (!steps) return;
    const angle = Math.atan2(dy, dx);
    for (let i = 1; i <= steps; i++) {
      const along = distance * i / steps - BEHIND, side = this.step % 2 ? SIDE : -SIDE;
      this.print(
        this.last.x + Math.cos(angle) * along - Math.sin(angle) * side,
        this.last.y + Math.sin(angle) * along + Math.cos(angle) * side,
        angle + Math.PI / 2,
      );
    }
    this.last = { x, y };
  }

  private print(x: number, y: number, angle: number): void {
    const el = this.prints()[this.step++ % POOL]?.nativeElement;
    if (!el) return;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(2)}rad)`;
    el.getAnimations().forEach(a => a.cancel());
    el.animate({ opacity: [0.55, 0.45, 0] }, { duration: FADE_MS, easing: 'ease-in' });
  }
}
