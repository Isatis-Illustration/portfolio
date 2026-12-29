import { CommonModule } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, output, signal, viewChild, viewChildren } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Contact } from '../../services/models/models';
import { EmailService } from '../../services/email.service';
import { noWhitespaceValidator } from '../../validators/noWitheSpace';
import { Router } from '@angular/router';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { ContentService } from '../../services/content.service';
import { shuffledStamps } from '../../services/stamps';
import { StampDragDirective } from '../../directives/stamp-drag.directive';
import { StampComponent } from '../stamp/stamp.component';

@Component({
  selector: 'app-contacts-form',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslatePipe,
    StampComponent,
    StampDragDirective,
],
  templateUrl: './contacts-form.component.html',
  styleUrl: './contacts-form.component.css'
})
export class ContactsFormComponent {

  emailService: EmailService = inject(EmailService);
  router: Router = inject(Router);
  content: ContentService = inject(ContentService);
  private injector: Injector = inject(Injector);

  /** Messaggio partito: la cartolina è ancora com'era, si svuota subito dopo */
  sent = output<HTMLElement>();
  private postcard = viewChild.required<ElementRef<HTMLElement>>('postcard');

  isSending: boolean = false;
  failed: boolean = false;

  /** Il primo, a caso a ogni visita, è sulla lettera, gli altri accanto: scegliere vuol dire scambiarli di posto */
  stamps = signal(shuffledStamps());
  /** Il posto su cui si sta per lasciare un francobollo */
  aimed = signal<number | null>(null);
  private slots = viewChildren(StampDragDirective);

  contact: Contact = {name: '', email: '', subject: '', message: ''};  
  userForm = new FormGroup({
    name: new FormControl(''),
    email: new FormControl('', [Validators.required, Validators.email, noWhitespaceValidator()]),
    subject: new FormControl(''),
    message: new FormControl('', [Validators.required, noWhitespaceValidator()]),
  });

  onSubmit() {
    if (this.isButtonDisabled()) return;
    this.isSending = true;
    this.failed = false;
    const contact: Contact = { ...this.userForm.value, stamp: this.stamps()[0].file };

    this.emailService.sendContact(contact).subscribe({
      next: res => {
        this.sent.emit(this.postcard().nativeElement);
        this.isSending = false;
        this.userForm.reset();
      },
      error: err =>{
        this.isSending = false;
        this.failed = true;
      }
    });
  }

  /** Scambia due francobolli: ognuno vola al posto dell'altro */
  swap(a: number, b: number): void {
    const slots = [a, b].map(place => this.slots().find(slot => slot.place() === place)!);
    const from = slots.map(slot => slot.take());
    this.stamps.update(stamps => {
      const next = [...stamps];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
    afterNextRender(() => slots.forEach((slot, i) => slot.flyFrom(from[1 - i])), { injector: this.injector });
  }

  goToPolicy(): void{
    this.router.navigate(['privacy-policy'])
  }

  isButtonDisabled(): Boolean{
    return this.userForm.invalid || this.isSending;
  }

  isRequiredValid(name: string): boolean | undefined{
    return !(this.userForm.get(name)?.invalid && this.userForm.get(name)?.touched);
  }
}
