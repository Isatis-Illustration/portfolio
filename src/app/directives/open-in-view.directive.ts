import { Directive, ElementRef, inject, OnDestroy, signal } from '@angular/core';

/** L'elemento si apre quando arriva a questa altezza dello schermo (0 = in alto, 1 = in basso) */
const OPENS = 0.7;

/**
 * Senza mouse fa le veci di :hover: mette la classe `open` quando l'elemento è per metà nella parte alta dello schermo
 * e la toglie quando ne è uscito del tutto, così il movimento si rifà a ogni passaggio. Con il mouse non fa niente.
 */
@Directive({
  selector: '[appOpenInView]',
  host: { '[class.open]': 'open()' },
})
export class OpenInViewDirective implements OnDestroy {
  open = signal(false);

  private observer = new IntersectionObserver(entries => {
    const { isIntersecting, intersectionRatio } = entries[entries.length - 1];
    // Tra le due soglie resta com'è: fermandosi sul bordo non continua ad aprirsi e chiudersi
    if (intersectionRatio >= 0.5) this.open.set(true);
    else if (!isIntersecting) this.open.set(false);
  }, { rootMargin: `0px 0px ${(OPENS - 1) * 100}% 0px`, threshold: [0, 0.5] });

  constructor() {
    if (!matchMedia('(hover: hover)').matches) {
      this.observer.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    }
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }
}
