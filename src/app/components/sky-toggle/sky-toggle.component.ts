import { Component, computed, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { DUSK_MS, ThemeService } from '../../services/theme.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { SkyDrawingComponent } from '../sky-drawing/sky-drawing.component';

/** Altezza dell'arco rispetto alla distanza da percorrere: una parabola leggera */
const ARC = 0.1;
const ARC_MIN = 34;
const ARC_MAX = 92;
/** Punti con cui si disegna la parabola */
const STEPS = 24;

/** Scritta "cliccami" (ms): quando arriva, quanto resta, dopo quanto torna */
const HINT_FIRST = 2500;
const HINT_STAY = 7000;
const HINT_AGAIN = 25000;

/**
 * Il sole accanto al nome, in Home. Cliccandolo passa dietro al nome con una parabola e arriva a destra come luna:
 * intanto il sito va al tema scuro. Ricliccando torna indietro.
 *
 * Il disegno è in `sky-drawing`. Dove sta (sinistra o destra) lo decide il CSS leggendo `data-theme`; qui si anima solo
 * il viaggio, dal posto di prima a quello nuovo. Il contenitore deve avere `position: relative` ed essere largo quanto il nome.
 *
 * Finché il visitatore non ha mai cambiato tema, il sole ogni tanto dice "cliccami". Dopo il primo clic non lo dice più:
 * lo ricorda la scelta del tema, che è già nel browser.
 */
@Component({
  selector: 'app-sky-toggle',
  standalone: true,
  imports: [TranslatePipe, SkyDrawingComponent],
  templateUrl: './sky-toggle.component.html',
  styleUrl: './sky-toggle.component.css',
})
export class SkyToggleComponent implements OnDestroy {
  theme: ThemeService = inject(ThemeService);
  private button = viewChild.required<ElementRef<HTMLElement>>('sky');

  private calling = signal(false);
  hint = computed(() => this.calling() && !this.theme.touched());
  private hintTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.scheduleHint(HINT_FIRST);
  }

  ngOnDestroy(): void {
    clearTimeout(this.hintTimer);
  }

  private scheduleHint(delay: number): void {
    if (this.theme.touched()) return;
    this.hintTimer = setTimeout(() => {
      this.calling.update(on => !on);
      this.scheduleHint(this.calling() ? HINT_STAY : HINT_AGAIN);
    }, delay);
  }

  cross(): void {
    if (this.theme.changing()) return;
    const el = this.button().nativeElement;
    const from = el.getBoundingClientRect().left;
    this.theme.toggle();
    const distance = from - el.getBoundingClientRect().left;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const height = Math.min(ARC_MAX, Math.max(ARC_MIN, Math.abs(distance) * ARC));
    el.animate(Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS;
      return { transform: `translate(${(distance * (1 - t)).toFixed(1)}px, ${(-4 * height * t * (1 - t)).toFixed(1)}px)` };
    }), { duration: DUSK_MS, easing: 'cubic-bezier(0.45, 0.05, 0.4, 1)' });
  }
}
