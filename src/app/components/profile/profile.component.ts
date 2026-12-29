import { Component, computed, inject, Signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SafeHtml } from '@angular/platform-browser';
import { User } from '../../services/models/models';
import { UserService } from '../../services/user.service';
import { IconService } from '../../services/icon.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContentService } from '../../services/content.service';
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
  imports: [RouterLink, TranslatePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent {

  private iconService: IconService = inject(IconService);
  private contentService: ContentService = inject(ContentService);

  user: Signal<User> = inject(UserService).user;
  /** Dal BE se impostata nell'app, altrimenti la foto locale (vedi environment) */
  photo: Signal<string> = computed(() => cloudinaryResized(this.user().imageUrl, IMAGE_WIDTH.card));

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
