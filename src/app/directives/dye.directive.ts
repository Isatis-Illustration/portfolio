import { Directive, ElementRef, inject, Input, OnChanges, OnDestroy } from '@angular/core';
import { DyeService } from '../services/dye.service';

/**
 * Tinge lo sfondo quando l'elemento passa al centro dello schermo: `[appDye]="colore"`.
 * Se il colore arriva dopo (tinte ancora da leggere) la goccia cade appena è pronto.
 */
@Directive({ selector: '[appDye]', standalone: true })
export class DyeDirective implements OnChanges, OnDestroy {
  private dye: DyeService = inject(DyeService);
  private host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  @Input() appDye: string | null | undefined;

  private centred = false;
  private observer = new IntersectionObserver(entries => {
    this.centred = entries[entries.length - 1].isIntersecting;
    this.apply();
  }, { rootMargin: '-48% 0px -48% 0px' });

  constructor() {
    this.observer.observe(this.host);
  }

  ngOnChanges(): void {
    this.apply();
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }

  private apply(): void {
    if (!this.centred || !this.appDye) return;
    const r = this.host.getBoundingClientRect();
    this.dye.drop(this.appDye, { x: r.left + r.width / 2, y: window.innerHeight / 2 });
  }
}
