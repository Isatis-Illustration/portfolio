import { Component, computed, inject, Signal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { OpenInViewDirective } from '../../directives/open-in-view.directive';
import { ContentService } from '../../services/content.service';
import { cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';

/** Formati del libro: la copertina segue le proporzioni dell'immagine, senza diventare una striscia */
const MIN_RATIO = 0.74;
const MAX_RATIO = 1.3;

export interface PersonalProject {
  key: string;
  title: string;
  badge: string;
  description: string;
  coverUrl: string;
  coverHasBg: boolean;
  /** Prima tavola: è la pagina che si vede aprendo il libro */
  firstPlate: string;
  plates: number;
  back: string;
  front: string;
  stitch: string;
  c1: string;
  c2: string;
  c3: string;
}

/**
 * Progetti personali come albi illustrati: un libro per progetto, nei colori scelti dall'app.
 * Al passaggio del mouse (o senza mouse a ogni passaggio sullo schermo) la copertina si apre sulla prima tavola.
 */
@Component({
  selector: 'app-personal-projects',
  standalone: true,
  imports: [RouterLink, TranslatePipe, OpenInViewDirective],
  templateUrl: './personal-projects.component.html',
  styleUrl: './personal-projects.component.css'
})
export class PersonalProjectsComponent {
  private contentService = inject(ContentService);

  /** true finché GET /portfolio non ha risposto */
  isLoading: Signal<boolean> = computed(() => !this.contentService.loaded());

  /** Progetti personali dal BE (GET /portfolio) */
  projects: Signal<PersonalProject[]> = computed(() =>
    this.contentService.personalProjects()
      .filter(p => this.contentService.isPublishable(p))
      .sort((a, b) => a.order - b.order)
      .map(p => {
        const slides = [...p.viewer.slides].sort((a, b) => a.order - b.order);
        return {
          key: p.id,
          title: this.contentService.resolveText(p.title),
          badge: this.contentService.resolveText(p.badge),
          description: this.contentService.resolveText(p.shortText),
          coverUrl: cloudinaryResized(p.coverUrl || '', IMAGE_WIDTH.card),
          coverHasBg: p.coverHasBg !== false,
          firstPlate: cloudinaryResized(slides[0].imageUrl, IMAGE_WIDTH.card),
          plates: slides.length,
          ...p.colors,
        };
      }));

  /** Proporzioni delle copertine caricate */
  private ratios = signal<Record<string, number>>({});

  ratio(key: string): number {
    return this.ratios()[key] ?? 1;
  }

  onCover(key: string, event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.naturalWidth || !img.naturalHeight) return;
    const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, img.naturalWidth / img.naturalHeight));
    this.ratios.update(r => ({ ...r, [key]: ratio }));
  }
}
