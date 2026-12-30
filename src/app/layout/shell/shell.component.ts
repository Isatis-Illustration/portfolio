import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { DyeService, SITE_GROUND } from '../../services/dye.service';
import { NavigationComponent } from '../../components/navigation/navigation.component';
import { FooterComponent } from '../../components/footer/footer.component';
import { DyeCanvasComponent } from '../../components/dye-canvas/dye-canvas.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, NavigationComponent, FooterComponent, DyeCanvasComponent, CommonModule],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css'
})
export class ShellComponent {
  router: Router = inject(Router);
  private dye: DyeService = inject(DyeService);

  constructor() {
    // Uscendo da un'opera o da un progetto si torna al colore del sito
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => {
      if (e instanceof NavigationEnd && !this.isDetailRoute()) this.dye.drop(SITE_GROUND);
    });
  }

  isDetailRoute(): boolean {
    return this.router.url.includes('/detail/') || this.router.url.includes('/project/');
  }
}
