import { Component, inject, Signal } from '@angular/core';
import { SafeHtml } from '@angular/platform-browser';
import { User } from '../../services/models/models';
import { UserService } from '../../services/user.service';
import { IconService } from '../../services/icon.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContactsFormComponent } from "../contacts-form/contacts-form.component";
import { PostedLetterComponent } from '../posted-letter/posted-letter.component';

@Component({
  selector: 'app-contacts',
  imports: [
    TranslatePipe,
    ContactsFormComponent,
    PostedLetterComponent,
  ],
  templateUrl: './contacts.component.html',
  styleUrl: './contacts.component.css'
})
export class ContactsComponent {

  private iconService: IconService = inject(IconService);

  user: Signal<User> = inject(UserService).user;

  getIcon(name: string): SafeHtml {
    return this.iconService.getIcon(name);
  }
}
