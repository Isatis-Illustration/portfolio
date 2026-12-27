import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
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

  isDetailRoute(): boolean {
    return this.router.url.includes('/detail/') || this.router.url.includes('/project/');
  }
}
