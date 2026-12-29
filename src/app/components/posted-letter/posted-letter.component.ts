import { ChangeDetectorRef, Component, DestroyRef, ElementRef, HostListener, inject, input, NgZone, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '../../pipes/translate.pipe';
import * as motion from '../../services/post-motion';

/** Sotto questa larghezza la cartolina ha una colonna sola (vedi contacts-form) e si piega in orizzontale */
const ONE_COLUMN = 760;
/** Quanto si aspetta la copertina, se non è ancora arrivata */
const COVER_WAIT_MS = 1200;
/** Larghezza della scena: innerWidth conta anche la barra di scorrimento e sposterebbe la lettera di mezza barra */
const sceneWidth = () => document.documentElement.clientWidth;
/** Al pixel intero del monitor: a metà di un pixel il browser arrotonda la copia diversamente dal modulo, e si vede uno scatto */
const snap = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio;

/** Un pezzo della lettera: posizione e misure rispetto al centro della lettera chiusa */
type Box = [x: number, y: number, width: number, height: number];

/**
 * Il messaggio è partito: la cartolina si chiude mostrando in copertina un'illustrazione, spunta una cassetta delle
 * lettere americana e la lettera ci si infila. Alla fine, bandierina alzata e conferma prendono il posto del modulo.
 *
 * `play(form)` copia la cartolina com'è in quel momento, quindi il modulo si può svuotare subito dopo. I movimenti stanno
 * in `post-motion.ts`: qui ogni elemento ne ha uno solo, campionato a 60 fotogrammi e dato alla Web Animations API.
 */
@Component({
  selector: 'app-posted-letter',
  imports: [TranslatePipe],
  templateUrl: './posted-letter.component.html',
  styleUrl: './posted-letter.component.css',
})
export class PostedLetterComponent {
  /** L'illustrazione in copertina: "Sogni arcobaleno". Per cambiarla basta sostituire il file (circa 900 px di larghezza) */
  readonly COVER = 'assets/contacts/copertina.webp';

  /** La parte di pagina che svanisce e lascia il posto alla scena */
  page = input.required<HTMLElement>();

  posting = signal(false);
  /** La pagina è in cima e il modulo non occupa più posto */
  settled = signal(false);
  /** Tutto fermo: resta la cassetta, la lettera non c'è più */
  arrived = signal(false);
  height = signal(0);
  size = signal(1);
  /** Il centro dello schermo, da cui partono le misure di lettera e cassetta */
  center = signal<readonly [number, number]>([0, 0]);

  private zone: NgZone = inject(NgZone);
  private changes: ChangeDetectorRef = inject(ChangeDetectorRef);

  private behind = viewChild<ElementRef<HTMLElement>>('behind');
  private front = viewChild<ElementRef<HTMLElement>>('front');
  private door = viewChild<ElementRef<HTMLElement>>('door');
  private outer = viewChild<ElementRef<SVGElement>>('outer');
  private inner = viewChild<ElementRef<SVGElement>>('inner');
  private flag = viewChild<ElementRef<HTMLElement>>('flag');
  private done = viewChild<ElementRef<HTMLElement>>('done');
  private again = viewChild<ElementRef<HTMLElement>>('again');
  private letter = viewChild<ElementRef<HTMLElement>>('letter');
  private shade = viewChild<ElementRef<HTMLElement>>('shade');
  private base = viewChild<ElementRef<HTMLElement>>('base');
  private leaf = viewChild<ElementRef<HTMLElement>>('leaf');
  private cover = viewChild<ElementRef<HTMLElement>>('cover');
  private art = viewChild<ElementRef<HTMLImageElement>>('art');
  private baseDim = viewChild<ElementRef<HTMLElement>>('baseDim');
  private leafDim = viewChild<ElementRef<HTMLElement>>('leafDim');
  private coverDim = viewChild<ElementRef<HTMLElement>>('coverDim');

  private running: Animation[] = [];
  private form?: HTMLElement;
  private width = 0;

  constructor() {
    // Così è già qui quando si preme Invia
    new Image().src = this.COVER;
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  play(form: HTMLElement): void {
    this.stop();
    this.arrived.set(false);
    this.settled.set(false);
    this.posting.set(true);
    this.measure();
    this.changes.detectChanges();

    this.form = form;
    const box = this.stageBox();
    this.stageLetter(form, box);
    this.track(this.page(), t => ({ opacity: motion.pageOpacity(t) }));
    form.style.visibility = 'hidden';

    this.zone.runOutsideAngular(() => matchMedia('(prefers-reduced-motion: reduce)').matches ? this.skip() : this.start());
  }

  /** Un'altra lettera: torna il modulo */
  reset(): void {
    this.stop();
    this.posting.set(false);
    this.settled.set(false);
    if (this.form) this.form.style.visibility = '';
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.changes.detectChanges();
    this.page().animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
  }

  /** Ruotando il telefono la cassetta si rimette al centro. L'altezza da sola non conta: cambia anche con la barra del browser */
  @HostListener('window:resize')
  rest(): void {
    if (!this.posting() || !this.arrived() || sceneWidth() === this.width) return;
    this.stop();
    this.measure();
    this.stageBox();
    this.running.forEach(a => a.finish());
  }

  // ── Regia ──

  /** Ferma sul primo istante, uguale al modulo, finché la copertina è pronta e la scena è stata disegnata */
  private start(): void {
    const mine = this.running;
    const from = scrollY;
    mine.forEach(a => a.pause());

    const ready = this.art()!.nativeElement.decode().catch(() => {});
    const late = new Promise(resolve => setTimeout(resolve, COVER_WAIT_MS));
    Promise.race([ready, late]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (mine !== this.running) return;
      mine.forEach(a => a.play());
      this.climb(mine, from);
      mine[0].onfinish = () => this.arrive();
    })));
  }

  /** La pagina scorre fino in cima sotto la lettera, poi la scena prende il posto del modulo */
  private climb(mine: Animation[], from: number): void {
    const step = () => {
      if (mine !== this.running) return;
      const t = Number(mine[0].currentTime ?? 0) / 1000;
      window.scrollTo({ top: from * (1 - motion.rise(t)), behavior: 'instant' });
      if (t < motion.RISE) requestAnimationFrame(step);
      else this.zone.run(() => this.settled.set(true));
    };
    step();
  }

  /** Con "riduci movimento" si va dritti alla fine: cassetta chiusa, bandierina alzata, conferma */
  private skip(): void {
    this.running.forEach(a => a.finish());
    window.scrollTo({ top: 0, behavior: 'instant' });
    this.zone.run(() => this.settled.set(true));
    requestAnimationFrame(() => this.arrive());
  }

  private arrive(): void {
    if (!this.posting()) return;
    this.zone.run(() => this.arrived.set(true));
    // Il pulsante Invia che aveva il fuoco non c'è più: chi usa la tastiera riparte da qui
    if (document.activeElement === document.body) this.again()?.nativeElement.focus({ preventScroll: true });
    this.rest();
  }

  private stop(): void {
    this.running.forEach(a => a.cancel());
    this.running = [];
  }

  private measure(): void {
    this.width = sceneWidth();
    this.height.set(innerHeight);
    this.center.set([snap(this.width / 2), snap(innerHeight / 2)]);
    this.size.set(motion.boxMotion(this.width, innerHeight).k);
  }

  /** Una sola animazione per elemento, su tutta la durata: niente catene da sincronizzare */
  private track(el: Element, frame: (t: number) => Keyframe): void {
    const frames = Math.round(motion.TOTAL * 60);
    const keyframes = Array.from({ length: frames + 1 }, (_, i) => frame(i / 60));
    this.running.push(el.animate(keyframes, { duration: motion.TOTAL * 1000, fill: 'both' }));
  }

  // ── Cassetta e conferma ──

  private stageBox(): ReturnType<typeof motion.boxMotion> {
    const box = motion.boxMotion(this.width, this.height());
    const { k, foot } = box;
    const [behind, front] = [this.behind()!.nativeElement, this.front()!.nativeElement];

    for (const el of [behind, front]) {
      el.style.transformOrigin = `${foot[0]}px ${foot[1]}px`;
      this.track(el, t => {
        const { x, y, turn, stretch } = box.at(t);
        return {
          transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${turn.toFixed(3)}deg) scale(${(1 / stretch).toFixed(4)}, ${stretch.toFixed(4)})`,
          zIndex: el === front && motion.boxInFront(t) ? 2 : 0,
        };
      });
    }

    // Lo sportello gira sul bordo in basso: passa di taglio e mostra l'altra faccia
    const shows = (outside: boolean) => (t: number): Keyframe =>
      ({ visibility: Math.cos(motion.door(t)) > 0 === outside ? 'visible' : 'hidden' });
    this.track(this.door()!.nativeElement, t => {
      const angle = motion.door(t);
      return { transform: `matrix(1, 0, ${(0.6 * Math.sin(angle)).toFixed(4)}, ${Math.cos(angle).toFixed(4)}, 0, 0)` };
    });
    this.track(this.outer()!.nativeElement, shows(true));
    this.track(this.inner()!.nativeElement, shows(false));

    // Bandierina su: c'è posta da ritirare
    this.track(this.flag()!.nativeElement, t =>
      ({ transform: `translate(${150 * k}px, ${-92 * k}px) rotate(${motion.flag(t).toFixed(2)}deg)` }));

    this.track(this.done()!.nativeElement, t => {
      const shown = motion.confirmation(t);
      return { opacity: shown, transform: `translateY(${18 * (1 - shown)}px)` };
    });
    return box;
  }

  // ── Lettera ──

  private stageLetter(form: HTMLElement, box: ReturnType<typeof motion.boxMotion>): void {
    const real = form.getBoundingClientRect();
    const [left, top] = [snap(real.left), snap(real.top)];
    const sheet = { width: snap(real.right) - left, height: snap(real.bottom) - top };
    const tall = innerWidth <= ONE_COLUMN;
    // Si piega sulla riga che divide messaggio e indirizzo; su telefono, che non ce l'ha, a metà
    const crease = snap(tall ? sheet.height / 2 : form.querySelector('.message')!.getBoundingClientRect().right - left);
    const length = tall ? sheet.height : sheet.width;
    const width = tall ? sheet.width : crease;
    const height = tall ? crease : sheet.height;
    // Dove comincia la metà ferma, e il centro della lettera chiusa
    const corner = tall ? [left, top + crease] : [left + crease, top];
    const middle = [snap(corner[0] + width / 2), snap(corner[1] + height / 2)];
    const [x, y] = [corner[0] - middle[0], corner[1] - middle[1]];

    const leaf = this.leaf()!.nativeElement;
    const base = this.base()!.nativeElement;
    const cover = this.cover()!.nativeElement;
    const shade = this.shade()!.nativeElement;
    const place = (el: HTMLElement, [left, top, w, h]: Box) =>
      Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });

    place(cover, [x, y, width, height]);
    place(shade, tall ? [x, y - crease, sheet.width, sheet.height] : [x - crease, y, sheet.width, sheet.height]);
    place(leaf, tall ? [x, y - crease, width, crease] : [x - crease, y, crease, height]);
    place(base, tall ? [x, y, width, sheet.height - crease] : [x, y, sheet.width - crease, height]);
    leaf.prepend(this.copy(form, real, left, top));
    base.prepend(this.copy(form, real, corner[0], corner[1]));
    leaf.style.transformOrigin = tall ? '50% 100%' : '100% 50%';
    cover.style.transformOrigin = tall ? '50% 0' : '0 50%';

    // Piega piatta: la metà si stringe fino a sparire di taglio, poi si riapre dall'altra parte. L'inclinazione solleva l'orlo
    const bent = (open: number, tilt: number) => tall
      ? `scaleY(${Math.max(0, open).toFixed(4)})`
      : `scaleX(${Math.max(0, open).toFixed(4)}) skewY(${tilt.toFixed(2)}deg)`;
    const turn = (t: number) => motion.fold(t) * Math.PI;
    this.track(leaf, t => ({ transform: bent(Math.cos(turn(t)), 5 * Math.sin(turn(t))) }));
    this.track(cover, t => ({ transform: bent(-Math.cos(turn(t)), -5 * Math.sin(turn(t))) }));

    // L'ombra segue l'orlo della metà che gira
    this.track(shade, t => {
      const edge = Math.cos(turn(t)) * crease;
      const before = Math.max(0, edge);
      const scale = (before + Math.max(length - crease, -edge)) / length;
      const moved = crease - before;
      return {
        transform: tall ? `translateY(${moved}px) scaleY(${scale})` : `translateX(${moved}px) scaleX(${scale})`,
        opacity: motion.shadeOpacity(t),
      };
    });
    this.track(this.leafDim()!.nativeElement, t => ({ opacity: 0.26 * Math.sin(Math.min(turn(t), Math.PI / 2)) }));
    this.track(this.baseDim()!.nativeElement, t => ({ opacity: 0.18 * motion.fold(t) }));
    this.track(this.coverDim()!.nativeElement, t => ({ opacity: 0.26 * Math.min(1, 2 - 2 * motion.fold(t)) }));

    // Il timbro cade sul francobollo appena prima della piega
    for (const half of [leaf, base]) {
      this.track(half.querySelector('.postmark')!, t => {
        const { opacity, scale } = motion.postmark(t);
        return { opacity, transform: `rotate(-14deg) scale(${scale})` };
      });
    }

    const start = [middle[0] - this.center()[0], middle[1] - this.center()[1]] as const;
    const pose = motion.letterMotion({ width, height, start, tall }, box, this.width, this.height());
    this.track(this.letter()!.nativeElement, t => {
      const { x, y, turn, scale } = pose(t);
      return {
        transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
        visibility: motion.letterVisible(t) ? 'visible' : 'hidden',
      };
    });
  }

  /** La cartolina com'è adesso, nello stesso punto dello schermo, dentro una metà che comincia in (left, top) */
  private copy(form: HTMLElement, real: DOMRect, left: number, top: number): HTMLElement {
    const copy = form.cloneNode(true) as HTMLElement;
    copy.inert = true;
    copy.removeAttribute('data-place');
    Object.assign(copy.style, {
      position: 'absolute', left: `${real.left - left}px`, top: `${real.top - top}px`, width: `${real.width}px`, height: `${real.height}px`, boxShadow: 'none',
    });
    // La misura dei francobolli arriva dal componente del modulo, che qui non c'è
    copy.style.setProperty('--stamp', getComputedStyle(form).getPropertyValue('--stamp'));
    // cloneNode non copia quello che è stato scritto
    const fields = (el: HTMLElement) => el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
    const copies = fields(copy);
    fields(form).forEach((field, i) => copies[i].value = field.value);
    return copy;
  }
}
