import { Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SafeHtml } from '@angular/platform-browser';
import { User } from '../../services/models/models';
import { UserService } from '../../services/user.service';
import { IconService } from '../../services/icon.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContentService } from '../../services/content.service';
import { PoofComponent } from '../poof/poof.component';
import { cloudinaryResized, IMAGE_WIDTH } from '../../services/cloudinary-image';

interface CvCollaboration {
  id: string;
  title: string;
  shortText: string;
  /** Prima tavola del viewer, per la miniatura al passaggio del mouse */
  thumbUrl: string | null;
}

@Component({
  selector: 'app-profile',
  imports: [RouterLink, TranslatePipe, PoofComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent {

  private iconService: IconService = inject(IconService);
  private contentService: ContentService = inject(ContentService);

  user: Signal<User> = inject(UserService).user;
  /** Dal BE se impostata nell'app, altrimenti la foto locale (vedi environment) */
  photo: Signal<string> = computed(() => cloudinaryResized(this.user().imageUrl, IMAGE_WIDTH.card));

  /** Foto in fondo alla pagina, accanto all'invito a scrivere: qui il percorso quando ci sarà. Senza, il testo sta al centro */
  ctaPhoto: string | null = null;

  /** Foto pronte: finché non lo sono il testo accanto sta al centro, poi si sposta e la foto appare in una nuvola */
  photoReady = signal(false);
  ctaReady = signal(false);

  /** Foto scaricata: la nuvola scoppia quando la si ha davanti, non prima */
  onPhotoLoad(event: Event, ready: WritableSignal<boolean>): void {
    if (ready()) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      ready.set(true);
    }, { threshold: 0.3 });
    observer.observe((event.target as HTMLElement).parentElement!);
  }

  /** CV · Collaborazioni: le stesse pubblicate in Home (dal BE), ognuna apre il suo progetto */
  collaborations: Signal<CvCollaboration[]> = computed(() =>
    this.contentService.collaborations()
      .filter(p => this.contentService.isPublishable(p))
      .sort((a, b) => a.order - b.order)
      .map(p => ({
        id: p.id,
        title: this.contentService.resolveText(p.title),
        shortText: this.contentService.resolveText(p.shortText),
        thumbUrl: cloudinaryResized([...p.viewer.slides].sort((a, b) => a.order - b.order)[0]?.imageUrl ?? '', IMAGE_WIDTH.card) || null,
      }))
  );

  getIcon(name: string): SafeHtml {
    return this.iconService.getIcon(name);
  }
}
