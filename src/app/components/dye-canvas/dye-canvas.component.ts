import { Component, effect, inject } from '@angular/core';
import { Drop, DyeService } from '../../services/dye.service';
import { ThemeService } from '../../services/theme.service';

/** Sfondo del sito: il colore di fondo e le macchie che ci si allargano sopra (vedi DyeService) */
@Component({
  selector: 'app-dye-canvas',
  standalone: true,
  template: `
    @for (d of dye.drops(); track d.id) {
      <span class="drop" [style.--c]="dye.shown(d.color)" [style.left.px]="d.x" [style.top.px]="d.y"
        [style.--reach]="reach(d)" (animationend)="dye.settle(d)"></span>
    }
  `,
  styleUrl: './dye-canvas.component.css',
  host: { 'aria-hidden': 'true', '[style.background-color]': 'dye.shown(dye.ground())' },
})
export class DyeCanvasComponent {
  dye: DyeService = inject(DyeService);
  private theme: ThemeService = inject(ThemeService);

  constructor() {
    // anche lo sfondo della pagina (rimbalzo dello scroll) e la barra del browser seguono la tinta
    const meta = document.querySelector('meta[name="theme-color"]');
    effect(() => {
      document.documentElement.style.backgroundColor = this.dye.shown(this.dye.ground());
      // a tramonto finito: durante, il colore è ancora a metà
      if (this.theme.changing()) return;
      // il fondo del sito è una variabile CSS: alla barra del browser serve il colore vero
      meta?.setAttribute('content', getComputedStyle(document.documentElement).backgroundColor);
    });
  }

  /** Quanto ingrandire la macchia perché il suo centro pieno arrivi all'angolo più lontano */
  reach(d: Drop): number {
    const dx = Math.max(d.x, window.innerWidth - d.x);
    const dy = Math.max(d.y, window.innerHeight - d.y);
    // la macchia è larga 40vmax e piena fino al 58% del raggio
    const solid = 0.2 * 0.58 * Math.max(window.innerWidth, window.innerHeight);
    return Math.hypot(dx, dy) / solid;
  }
}
