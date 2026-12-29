import { effect, Injectable, signal } from '@angular/core';

const KEY = 'prova-collaborazioni';

const COVERS = [
  { id: 'libro', label: 'Libro' },
  { id: 'semi', label: 'Semi' },
  { id: 'velina', label: 'Velina' },
  { id: 'vecchie', label: 'Vecchie' },
  { id: 'allineate', label: 'Allineate' },
] as const;

type Cover = typeof COVERS[number]['id'];

/**
 * Selettore di prova (vedi README.md in archivio/collaborazioni): come si mostrano tutte le collaborazioni in Home. Libro pop-up, bustina di semi,
 * bustina in velina, bustina di feltro del vecchio sito o la stessa allineata a questo.
 * Si cambia in alto, accanto alla lingua (navigation.component).
 */
@Injectable({ providedIn: 'root' })
export class CoverTrialService {
  readonly covers = COVERS;
  /** Resta anche ricaricando la pagina */
  readonly cover = signal<Cover>(COVERS.find(c => c.id === localStorage.getItem(KEY))?.id ?? 'allineate');

  constructor() {
    effect(() => localStorage.setItem(KEY, this.cover()));
  }
}
