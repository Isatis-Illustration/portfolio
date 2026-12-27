import { computed, inject, Injectable, signal, Signal, WritableSignal } from '@angular/core';
import { TranslationService } from './translation.service';
import { CustomButton } from './models/models';

/** Fragment della sezione collaborazioni nella Home (#/home#collaborations) */
export const COLLABORATIONS_FRAGMENT = 'collaborations';

@Injectable({
  providedIn: 'root'
})
export class ButtonService {
  translateService: TranslationService = inject(TranslationService);
  lang: Signal<string> = computed(() => this.translateService.currentLanguage());
  isNavbarMenuOpen: WritableSignal<boolean> = signal(false);

  buttons: Signal<CustomButton[]> = computed(() => [
    {
      id: 0,
      label: 'HOME',
      color: 'var(--color-cielo-2)',
      path: 'home',
      imageUrl: '',
      imageSVG: 'home'
    },
    {
      id: 5,
      label: 'HOME_COLLAB_TITLE',
      color: 'var(--color-pesca-2)',
      path: 'home',
      fragment: COLLABORATIONS_FRAGMENT,
      imageUrl: '',
      imageSVG: 'collaborations'
    },
    {
      id: 1,
      label: 'PERSONAL_PROJECTS',
      color: 'var(--color-glicine-2)',
      path: 'personal-projects',
      imageUrl: '',
      imageSVG: 'projects'
    },
    {
      id: 2,
      label: 'GALLERY',
      color: 'var(--color-salvia-2)',
      path: 'gallery',
      imageUrl: `assets/home/illustration_${this.lang()}.png`,
      imageSVG: 'illustration'
    },
    {
      id: 3,
      label: 'PROFILE',
      color: 'var(--color-burro-2)',
      path: 'profile',
      imageUrl: `assets/home/profile_${this.lang()}.png`,
      imageSVG: 'profile',
    },
    {
      id: 4,
      label: 'CONTACTS',
      color: 'var(--color-petalo-2)',
      path: 'contacts',
      imageUrl: `assets/home/contacts_${this.lang()}.png`,
      imageSVG: 'contacts'
    }
  ]);
}