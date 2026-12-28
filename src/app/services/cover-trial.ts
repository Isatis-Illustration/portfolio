import { effect, Injectable, signal } from '@angular/core';

const KEY = 'prova-bustina-semi';

/**
 * PROVA, da togliere dopo la scelta: come si mostrano tutte le collaborazioni in Home.
 * La spunta accanto alla lingua (navigation.component) passa dal libro pop-up alla bustina di semi.
 */
@Injectable({ providedIn: 'root' })
export class CoverTrialService {
  /** true = bustina di semi, false = libro pop-up. Resta anche ricaricando la pagina */
  readonly seeds = signal(localStorage.getItem(KEY) === '1');

  constructor() {
    effect(() => localStorage.setItem(KEY, this.seeds() ? '1' : '0'));
  }
}
