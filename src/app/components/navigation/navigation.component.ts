import { Component, computed, HostListener, inject, signal, Signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SafeHtml } from '@angular/platform-browser';
import { filter, map } from 'rxjs';
import { ButtonService } from '../../services/button.service';
import { IconService } from '../../services/icon.service';
import { CoverTrialService } from '../../services/cover-trial';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { LanguageButtonComponent } from '../language-button/language-button.component';
import { CustomButton } from '../../services/models/models';
import { environment } from '../../environment/environment';

/**
 * Navigazione del sito, capovolta: le voci sono linguette da rubrica sul bordo basso dello schermo,
 * una tinta per sezione. In alto restano solo firma, lingua e Instagram, che scorrono via con la pagina.
 * Sotto i 1024px le linguette diventano una sola, "Menu", che apre l'indice a tutto schermo.
 */
@Component({
  selector: 'app-navigation',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, TranslatePipe, LanguageButtonComponent],
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.css'
})
export class NavigationComponent {

  private router: Router = inject(Router);
  private iconService: IconService = inject(IconService);

  buttons: Signal<CustomButton[]> = inject(ButtonService).buttons;
  instagram = environment.user.instagram;

  menuOpen = signal(false);

  /** Prova: spunta che cambia l'aspetto delle collaborazioni in Home */
  readonly seeds = inject(CoverTrialService).seeds;

  private url: Signal<string> = toSignal(
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url },
  );

  /** In Home la firma è già il titolo della pagina */
  isHome: Signal<boolean> = computed(() => /^\/(home)?([#?]|$)/.test(this.url()));

  /** Home e Collaborazioni puntano alla stessa pagina: le distingue solo il fragment */
  readonly homeLinkActive: IsActiveMatchOptions = {
    paths: 'exact', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'exact',
  };
  readonly defaultLinkActive = { exact: false };

  @HostListener('window:keydown.escape')
  closeMenu(): void {
    this.menuOpen.set(false);
  }

  toggleMenu(): void {
    this.menuOpen.update(v => !v);
  }

  getIcon(name: string): SafeHtml {
    return this.iconService.getIcon(name);
  }
}
