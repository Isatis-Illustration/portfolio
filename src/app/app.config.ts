import { APP_INITIALIZER, ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withEnabledBlockingInitialNavigation, withHashLocation, withInMemoryScrolling, withViewTransitions, ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';
// src/app/app.config.ts
import { TranslationService } from './services/translation.service';


import { routes } from './app.routes';
import { provideHttpClient } from '@angular/common/http';
import { Language, StorageKey } from './services/models/enums';

/**
 * Factory che Angular esegue prima del bootstrap:
 * restituisce una funzione che ritorna la Promise di caricamento JSON.
 */
export function initTranslations(ts: TranslationService): () => Promise<void> {
  return () => {
    // qui puoi anche leggere navigator.language o un cookie
    const defaultLang = localStorage.getItem(StorageKey.LANGUAGE) || Language.IT;
    return ts.loadLanguage(defaultLang);
  };
}

/**
 * Niente dissolvenza tra due indirizzi della stessa pagina: Home e la sua sezione Collaborazioni,
 * un'opera e la successiva.
 */
function skipSamePage({ transition, from, to }: ViewTransitionInfo): void {
  const page = (route: ActivatedRouteSnapshot): string | undefined => {
    while (route.firstChild) route = route.firstChild;
    return route.routeConfig?.path;
  };
  if (page(from) !== page(to)) return;
  transition.ready.catch(() => {}); // saltarla la fa fallire: è voluto
  transition.skipTransition();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }), 
    provideRouter(
      routes,
      withEnabledBlockingInitialNavigation(),
      withHashLocation(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: skipSamePage }),
    ),
    provideHttpClient(),
    {
      provide: APP_INITIALIZER,
      useFactory: initTranslations,
      deps: [TranslationService],
      multi: true
    }
  ],
};
