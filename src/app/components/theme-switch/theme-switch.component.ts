import { Component, inject } from '@angular/core';
import { ThemeService } from '../../services/theme.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { SkyDrawingComponent } from '../sky-drawing/sky-drawing.component';

/** Sole e luna della Home, in piccolo e tutti e due in vista: si sceglie il tema come si sceglie la lingua, IT o EN */
@Component({
  selector: 'app-theme-switch',
  imports: [TranslatePipe, SkyDrawingComponent],
  templateUrl: './theme-switch.component.html',
  styleUrl: './theme-switch.component.css',
})
export class ThemeSwitchComponent {
  theme: ThemeService = inject(ThemeService);

  pick(night: boolean): void {
    if (night !== this.theme.dark()) this.theme.toggle();
  }
}
