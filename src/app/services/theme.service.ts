import { computed, Injectable, Signal, signal } from '@angular/core';
import { StorageKey } from './models/enums';

/** Durata del tramonto (ms): il sole attraversa il cielo e intanto i colori cambiano (vedi [data-dusk] in styles.css) */
export const DUSK_MS = 1300;

/**
 * Tema chiaro (quello di partenza) o scuro. La scelta resta nel browser: `index.html` la rimette prima ancora
 * che parta l'app, così ricaricando non si vede un lampo chiaro.
 * I colori dei due temi sono variabili CSS in `styles.css`, qui si cambia solo `data-theme` su <html>.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {

  private root = document.documentElement;
  private _dark = signal(this.root.dataset['theme'] === 'dark');
  private _changing = signal(false);
  private _touched = signal(localStorage.getItem(StorageKey.THEME) !== null);

  readonly dark: Signal<boolean> = this._dark.asReadonly();
  /** true durante il tramonto (o l'alba): i colori letti in quel momento sono a metà strada */
  readonly changing: Signal<boolean> = this._changing.asReadonly();
  /** true se il visitatore ha già cambiato tema almeno una volta, anche in una visita precedente */
  readonly touched: Signal<boolean> = this._touched.asReadonly();
  readonly label: Signal<string> = computed(() => this._dark() ? 'THEME_LIGHT' : 'THEME_DARK');

  toggle(): void {
    if (this._changing()) return;
    const dark = !this._dark();
    this.root.dataset['dusk'] = '';
    if (dark) this.root.dataset['theme'] = 'dark'; else delete this.root.dataset['theme'];
    localStorage.setItem(StorageKey.THEME, dark ? 'dark' : 'light');
    this._dark.set(dark);
    this._touched.set(true);
    this._changing.set(true);
    setTimeout(() => {
      delete this.root.dataset['dusk'];
      this._changing.set(false);
    // un paio di fotogrammi in più: la transizione parte dal disegno successivo
    }, DUSK_MS + 60);
  }
}
