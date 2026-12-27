import { Component, inject, Signal } from '@angular/core';
import { SafeHtml } from '@angular/platform-browser';
import { User } from '../../services/models/models';
import { UserService } from '../../services/user.service';
import { IconService } from '../../services/icon.service';
import { DyeService, GROUND } from '../../services/dye.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContactsFormComponent } from "../contacts-form/contacts-form.component";

@Component({
  selector: 'app-contacts',
  imports: [
    TranslatePipe,
    ContactsFormComponent,
  ],
  templateUrl: './contacts.component.html',
  styleUrl: './contacts.component.css'
})
export class ContactsComponent {

  private iconService: IconService = inject(IconService);

  user: Signal<User> = inject(UserService).user;

  constructor() {
    inject(DyeService).drop(GROUND.petalo);
  }

  getIcon(name: string): SafeHtml {
    return this.iconService.getIcon(name);
  }
}
