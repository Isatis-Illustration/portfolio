import {
  AfterViewInit, Component, computed, effect, ElementRef, inject, input, NgZone, OnDestroy, signal, viewChild, viewChildren,
} from '@angular/core';
import { bouquetLayout, PACKET, Point, SEAT, sprigTips } from '../../services/bouquet';

/** Figura che sboccia dalla bustina: sagoma ritagliata (PNG trasparente) o foto su cartoncino bianco */
export interface SeedFigure {
  src: string;
  card: boolean;
}

/** Stelo: curva cubica dalla radice (dentro la bustina) alla punta, con le foglie lungo la curva (0-1) */
interface Stem {
  curve: Point[];
  leaves: { at: number; side: number; size: number }[];
  /** Ritardo della crescita dopo lo strappo (secondi) */
  delay: number;
}

interface Spring {
  at: number;
  speed: number;
}

/**
 * Quando sboccia: stesse altezze dello schermo del libro pop-up (0 = in alto, 1 = in basso), così se gli sta
 * accanto partono insieme. `line` è a LINE_AT del componente. Si richiude solo uscendo del tutto dal basso.
 */
const OPENS = { line: 0.82, top: 0.4 };
const CLOSES = { line: 1, top: 0.55 };
const LINE_AT = 0.7;
/** Bustine affiancate: si aprono una dopo l'altra (ms da un bordo all'altro dello schermo) */
const STAGGER = 600;
/** Quanto si strappa solo scorrendo, dall'altezza `from`: il resto viene via di colpo */
const TEASE = { from: 1.04, tear: 0.62 };

/** Molle: rigidità e attrito. Con il mouse (PC) tutto più calmo, i fiori si fermano quasi senza rimbalzo */
const TEAR_SPRING = { k: 160, c: 24 };
const GROW_SPRING = { k: 34, c: 8.6 };
const BLOOM_SPRING = { k: 130, c: 11 };
const BLOOM_SPRING_PC = { k: 90, c: 14 };
const SPROUT_SPRING = { k: 60, c: 9 };
const LEAN_SPRING = { k: 70, c: 5 };
/** Sbocciando la figura fa dondolare lo stelo, verso il centro del mazzo: gradi per velocità di apertura */
const RECOIL = 1.2;
const RECOIL_PC = 0.5;
/** Spinta del mouse che passa: gradi al secondo per ogni px al millisecondo */
const WIND = 26;
const MAX_LEAN = 14;

/** Striscia in cima: altezza, raggio con cui si arriccia e poi il volo (velocità, gravità, giro, durata) */
const STRIP = { height: 9.5, curl: 40, vx: 84, vy: -84, gravity: 260, spin: 230, life: 0.7 };
/** Bocca aperta: quanto si abbassa il labbro davanti e quanto si alza quello dietro */
const LIPS = { front: 4.2, back: 1.8 };
/** Foglie che ricadono sul bordo della bustina: punto d'attacco, direzione (gradi), grandezza */
const FRINGE = [{ x: 28, angle: 152, size: 0.85 }, { x: 71, angle: 24, size: 0.95 }];

/** Semi: dove si fermano a terra, quanto saltano sopra la bocca, giri in volo (gradi) */
const SEEDS = [
  { x: 4, up: 20, turn: 460 }, { x: 9, up: 9, turn: -290 }, { x: 14, up: 30, turn: 380 },
  { x: 87, up: 13, turn: 280 }, { x: 93, up: 27, turn: -420 }, { x: 97.5, up: 18, turn: 250 },
];
const SEED_GRAVITY = 330;
/** Due dei semi caduti germogliano: quali, grandezza del germoglio, istante dopo l'apertura (secondi) */
const SPROUTS = [{ seed: 1, size: 0.8, delay: 1.5 }, { seed: 4, size: 1, delay: 1.75 }];

/** Fiorellini in cima a un rametto di guado: posizione attorno alla punta e grandezza */
const FLORETS = [
  [0, -8, 0.6], [-2.8, -5.4, 0.72], [2.6, -5.8, 0.68], [0.2, -3.6, 0.86], [-5, -2.4, 0.8], [4.9, -2.8, 0.82],
  [-2.1, -0.6, 0.94], [2.2, -0.5, 0.9], [-4.4, 1.8, 0.76], [4.6, 1.4, 0.74],
];

const EDGE = Array.from({ length: PACKET.right - PACKET.left + 1 }, (_, i) => PACKET.left + i);

const still = (at = 0): Spring => ({ at, speed: 0 });
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const at = ({ x, y }: Point) => `${x.toFixed(2)},${y.toFixed(2)}`;
const outline = (points: Point[]) => `M${points.map(at).join('L')}Z`;

/** Carta strappata: irregolare ma sempre uguale, da -1 a 1 */
const ragged = (x: number) => (Math.sin(x * 1.9) + Math.sin(x * 4.3 + 1) + Math.sin(x * 9.7 + 2)) / 3;
/** Bordo a zig-zag, come tagliato con le forbici dentellate */
const pinked = (x: number) => [-0.9, 0, 0.9, 0][(x - PACKET.left) % 4];
/** La bocca si apre a mandorla: 0 agli angoli, 1 al centro */
const gape = (x: number) => Math.sin(Math.PI * (x - PACKET.left) / (PACKET.right - PACKET.left)) ** 0.8;

/** Primo tratto (0..t) di una curva cubica */
function part([a, b, c, d]: Point[], t: number): Point[] {
  const ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t);
  const abc = mix(ab, bc, t), bcd = mix(bc, cd, t);
  return [a, ab, abc, mix(abc, bcd, t)];
}

/** Direzione (gradi) in cui la curva arriva alla punta: 0 = verso l'alto */
const heading = ([, , c, d]: Point[]) => Math.atan2(d.x - c.x, c.y - d.y) * 180 / Math.PI;

/**
 * Bustina di semi di una collaborazione. Il guado, Isatis tinctoria, è una pianta: scorrendo la bustina si
 * strappa, i semi saltano fuori e le figure sbocciano in cima agli steli.
 *
 * Tutto è in 2D, in un riquadro 100 x 130 (PACKET in bouquet.ts). Qui si muovono le molle e si disegnano
 * le curve; fiori e colori sono nel CSS. Una volta sbocciata sta ferma: il mouse che passa piega gli steli.
 * Colori da chi la usa: --back (bustina), --front (fiori), --stitch (cucitura).
 */
@Component({
  selector: 'app-seed-packet',
  standalone: true,
  templateUrl: './seed-packet.component.html',
  styleUrl: './seed-packet.component.css',
  host: { '[style.--seat]': 'seat' },
})
export class SeedPacketComponent implements AfterViewInit, OnDestroy {
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly seat = SEAT;
  readonly seeds = SEEDS;
  readonly sprouts = SPROUTS;
  readonly fringe = FRINGE;
  readonly florets = FLORETS.map(([x, y, size], i) => `translate(${x} ${y}) rotate(${i * 37}) scale(${size})`);
  readonly pedicels = `M0,0V-6${FLORETS.map(([x, y]) => `M0,${y + 3}L${x},${y}`).join('')}`;
  /** Foglia del guado: a lancia, con le orecchiette che abbracciano lo stelo */
  readonly leafShape = 'M0,0C-1,-.8 -1.8,-2 -1.6,-2.8C2,-3.6 7.6,-3.4 13,0C8,3.4 2,3.4 -1.4,2.4C-1.8,1.8 -1,.8 0,0Z';
  /** Fiorellino a quattro petali */
  readonly floretShape = 'M0,0C-1.5,-.5 -1.5,-2 0,-1.9C1.5,-2 1.5,-.5 0,0C.5,-1.5 2,-1.5 1.9,0C2,1.5 .5,1.5 0,0C1.5,.5 1.5,2 0,1.9C-1.5,2 -1.5,.5 0,0C-.5,1.5 -2,1.5 -1.9,0C-2,-1.5 -.5,-1.5 0,0Z';

  figures = input.required<SeedFigure[]>();
  title = input.required<string>();
  text = input('');
  cta = input('');

  /** Corpo del titolo: la parola più lunga sta su una riga, il titolo intero in due o tre */
  titleSize = computed(() => {
    const longest = Math.max(...this.title().split(/\s+/).map(word => word.length));
    return Math.min(82 / longest, 40 / Math.sqrt(this.title().length));
  });

  /** Proporzioni delle immagini, per indirizzo (0 = immagine non caricabile) */
  private ratios = signal<Record<string, number>>({});
  /** La bustina resta chiusa finché le immagini non sono tutte arrivate */
  private ready = computed(() => this.figures().every(f => this.ratios()[f.src] !== undefined));

  private layout = computed(() => bouquetLayout(this.figures().map(f => this.ratios()[f.src] || 1)));
  /** Chi sta più in basso sta davanti; le figure larghe hanno il fiore più grande */
  blooms = computed(() => this.layout().map((b, i) =>
    ({ ...this.figures()[i], ...b, z: Math.round(b.y), cup: limit(b.w / 20, 0.92, 1.22) })));

  /**
   * Prima gli steli delle figure, nello stesso ordine, poi i rametti di guado. Nascono quando le immagini ci
   * sono tutte: prima, a ogni arrivo cambierebbero numero di foglie e di rametti sotto a chi li disegna.
   */
  stems = computed<Stem[]>(() => !this.ready() ? [] : [
    ...this.layout().map((b, i) => this.stem(b, b.tilt, i, false)),
    ...sprigTips(this.layout()).map((p, i) => this.stem(p, (p.x - 50) * 0.32, i, true)),
  ]);

  private linings = viewChildren<ElementRef<SVGPathElement>>('lining');
  private fiber = viewChild.required<ElementRef<SVGPathElement>>('fiber');
  private body = viewChild.required<ElementRef<SVGPathElement>>('body');
  private strip = viewChild.required<ElementRef<SVGGElement>>('strip');
  private stemEls = viewChildren<ElementRef<SVGGElement>>('stem');
  private bloomEls = viewChildren<ElementRef<HTMLElement>>('bloom');
  private fringeEls = viewChildren<ElementRef<SVGGElement>>('fringe');
  private seedEls = viewChildren<ElementRef<SVGGElement>>('seed');
  private sproutEls = viewChildren<ElementRef<SVGGElement>>('sprout');

  private tear = still();
  private mouth = still();
  /** Per ogni stelo: crescita, apertura del fiore (0-1) e piega di lato (gradi) */
  private grown: Spring[] = [];
  private opened: Spring[] = [];
  private leans: Spring[] = [];
  private sprouted: Spring[] = SPROUTS.map(() => still());

  private pointer: { x: number; time: number } | null = null;

  /** Istante in cui la bustina ha avuto il via, e quello in cui si è aperta (0 = non ancora) */
  private cue = 0;
  private openedAt = 0;
  private frame = 0;
  private last = 0;
  private abort = new AbortController();
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private mouse = matchMedia('(hover: hover)');

  constructor() {
    // gli steli sono entrati nella pagina: da qui la bustina può aprirsi, anche se nessuno sta scorrendo
    effect(() => {
      this.stemEls();
      this.wake();
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const options = { passive: true, signal: this.abort.signal };
      window.addEventListener('scroll', () => this.wake(), options);
      window.addEventListener('resize', () => this.wake(), options);
      this.host.addEventListener('pointermove', e => this.onPointerMove(e), options);
      this.host.addEventListener('pointerleave', () => this.pointer = null, options);
    });
    this.render(0);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
  }

  onImage(src: string, event?: Event): void {
    const img = event?.target as HTMLImageElement | undefined;
    const ratio = img?.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
    this.ratios.update(all => ({ ...all, [src]: ratio }));
  }

  /** Stelo che esce dritto dalla bocca e arriva alla punta già inclinato come il fiore */
  private stem(tip: Point, tilt: number, i: number, sprig: boolean): Stem {
    const root = { x: 50 + (tip.x - 50) * 0.42, y: PACKET.mouth + 6 };
    const length = root.y - tip.y;
    const angle = tilt * Math.PI / 180;
    const side = i % 2 ? 1 : -1;
    return {
      curve: [
        root,
        { x: root.x + (tip.x - root.x) * 0.1, y: root.y - length * 0.62 },
        { x: tip.x - Math.sin(angle) * length * 0.4, y: tip.y + Math.cos(angle) * length * 0.4 },
        { x: tip.x, y: tip.y },
      ],
      leaves: sprig
        ? [{ at: 0.42, side, size: 0.7 }, { at: 0.6, side: -side, size: 0.6 }, { at: 0.76, side, size: 0.45 }]
        : length > 24 ? [{ at: 0.46, side, size: 0.95 }, { at: 0.68, side: -side, size: 0.75 }]
          : [{ at: 0.6, side: -Math.sign(tilt) || side, size: 0.7 }],
      delay: 0.1 + Math.abs(tip.x - 50) * 0.007 + (sprig ? 0.35 : 0),
    };
  }

  // ── Mouse ──

  private onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || this.calm.matches) return;
    const box = this.host.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * 100;
    if (this.pointer) {
      const speed = (event.clientX - this.pointer.x) / Math.max(8, event.timeStamp - this.pointer.time);
      this.stems().forEach(({ curve }, i) => {
        if (this.leans[i]) this.leans[i].speed += speed * WIND * Math.exp(-(((x - curve[3].x) / 14) ** 2));
      });
    }
    this.pointer = { x: event.clientX, time: event.timeStamp };
    this.wake();
  }

  // ── Movimento ──

  private wake(): void {
    if (!this.frame) this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(t => this.tick(t)));
  }

  private tick(time: number): void {
    this.frame = 0;
    const elapsed = limit((time - this.last) / 1000, 0, 0.05);
    this.last = time;

    const stems = this.stems();
    const tear = this.follow(time);
    const age = this.openedAt ? (time - this.openedAt) / 1000 : 0;

    if (this.calm.matches) {
      const goal = this.openedAt ? 1 : 0;
      this.tear = still(goal);
      this.mouth = still(goal);
      this.grown = stems.map(() => still(goal));
      this.opened = stems.map(() => still(goal));
      this.leans = stems.map(() => still());
      this.sprouted = SPROUTS.map(() => still(goal));
      this.render(goal * 60);
      return;
    }

    for (const list of [this.grown, this.opened, this.leans]) while (list.length < stems.length) list.push(still());
    // passi corti: con le molle rigide un fotogramma lungo farebbe esplodere il calcolo
    const steps = Math.ceil(elapsed / 0.008);
    for (let s = 0; s < steps; s++) this.step(stems, tear, age, elapsed / steps);
    this.render(age);

    const moving = [this.tear, this.mouth, ...this.grown, ...this.opened, ...this.sprouted].some(s => Math.abs(s.speed) > 0.004)
      || this.leans.some(s => Math.abs(s.speed) > 0.2);
    // il via è dato ma tocca prima a quella accanto, oppure i semi sono ancora in volo
    if (moving || (this.cue && !this.openedAt) || (age && age < 2.5)) this.wake();
  }

  private step(stems: Stem[], tear: number, age: number, dt: number): void {
    const pc = this.mouse.matches;
    this.pull(this.tear, tear, TEAR_SPRING, dt);
    this.pull(this.mouth, age > 0.1 ? 1 : 0, TEAR_SPRING, dt);
    SPROUTS.forEach(({ delay }, i) => this.pull(this.sprouted[i], age > delay ? 1 : 0, SPROUT_SPRING, dt));
    stems.forEach((stem, i) => {
      this.pull(this.grown[i], age > stem.delay ? 1 : 0, GROW_SPRING, dt);
      this.pull(this.opened[i], this.grown[i].at > 0.72 ? 1 : 0, pc ? BLOOM_SPRING_PC : BLOOM_SPRING, dt);
      const recoil = this.opened[i].speed * (pc ? RECOIL_PC : RECOIL) * (stem.curve[3].x < 50 ? 1 : -1);
      this.pull(this.leans[i], recoil, LEAN_SPRING, dt);
      this.leans[i].at = limit(this.leans[i].at, -MAX_LEAN, MAX_LEAN);
    });
  }

  private pull(spring: Spring, goal: number, { k, c }: { k: number; c: number }, dt: number): void {
    spring.speed += ((goal - spring.at) * k - spring.speed * c) * dt;
    spring.at += spring.speed * dt;
  }

  /** Segue lo scorrimento: decide quando la bustina si apre (openedAt) e restituisce quanto va strappata */
  private follow(time: number): number {
    if (!this.ready()) return 0;
    if (this.calm.matches) {
      this.openedAt ||= time;
      return 1;
    }
    const box = this.host.getBoundingClientRect();
    const top = box.top / innerHeight;
    const line = (box.top + box.height * LINE_AT) / innerHeight;
    if (!this.cue && (line <= OPENS.line || top <= OPENS.top)) this.cue = time;
    else if (this.cue && line > CLOSES.line && top > CLOSES.top) this.cue = this.openedAt = 0;
    if (this.cue && !this.openedAt && time - this.cue >= box.left / innerWidth * STAGGER) this.openedAt = time;
    return this.openedAt ? 1 : TEASE.tear * limit((TEASE.from - line) / (TEASE.from - OPENS.line), 0, 1);
  }

  // ── Disegno ──

  private render(age: number): void {
    this.renderPacket();
    this.renderStrip(age);
    this.renderPlants();
    this.renderSeeds(age);
  }

  private renderPacket(): void {
    const { left, right, mouth, foot } = PACKET;
    const open = Math.max(0, this.mouth.at);
    const lip = (x: number) => mouth + open * LIPS.front * gape(x) + ragged(x) * 0.6;
    const base = EDGE.map(x => ({ x, y: foot + pinked(x) })).reverse();
    this.body().nativeElement.setAttribute('d', outline([...EDGE.map(x => ({ x, y: lip(x) })), ...base]));
    this.fiber().nativeElement.setAttribute('d', outline([
      ...EDGE.map(x => ({ x, y: lip(x) - 0.7 - 0.5 * ragged(x + 40) })), { x: right - 1, y: mouth + 9 }, { x: left + 1, y: mouth + 9 },
    ]));

    const inside = outline([
      ...EDGE.map(x => ({ x, y: mouth - open * LIPS.back * gape(x) + ragged(x + 20) * 0.5 })),
      { x: right - 1, y: mouth + 4 }, { x: left + 1, y: mouth + 4 },
    ]);
    this.linings().forEach(({ nativeElement: el }) => el.setAttribute('d', inside));

    this.fringeEls().forEach(({ nativeElement: el }, i) => {
      const { x, angle, size } = FRINGE[i];
      const grown = size * limit(this.grown[0]?.at ?? 0, 0, 1);
      el.setAttribute('transform', `translate(${at({ x, y: lip(x) })}) rotate(${angle}) scale(${grown.toFixed(3)})`);
    });
  }

  private renderStrip(age: number): void {
    const { left, right, mouth } = PACKET;
    const rip = left + (right - left) * limit(this.tear.at, 0, 1);
    /** Punto della striscia, a un'altezza sopra la bocca: a sinistra dello strappo si solleva lungo un arco */
    const place = (x: number, height: number): Point => {
      if (x >= rip) return { x, y: mouth - height };
      const bend = (rip - x) / STRIP.curl;
      return { x: rip - (STRIP.curl - height) * Math.sin(bend), y: mouth - STRIP.curl + (STRIP.curl - height) * Math.cos(bend) };
    };
    const top = EDGE.map(x => place(x, STRIP.height + pinked(x))).reverse();
    // il foro per appenderla all'espositore
    const hole = `M${at(place(48.2, 5.4))}a1.8,1.8 0 1 0 3.6,0a1.8,1.8 0 1 0 -3.6,0Z`;
    const el = this.strip().nativeElement;
    const [fiber, paper] = Array.from(el.children);
    // le fibre bianche si vedono solo dove è già strappata
    fiber.setAttribute('d', outline([
      ...EDGE.map(x => place(x, -ragged(x) * 0.6 - limit((rip - x) / 3, 0, 1) * (0.7 + 0.5 * ragged(x + 60)))), ...top,
    ]) + hole);
    paper.setAttribute('d', outline([...EDGE.map(x => place(x, -ragged(x) * 0.6)), ...top]) + hole);

    // strappata del tutto: vola via girando e svanisce
    const t = limit(age - 0.12, 0, STRIP.life);
    el.setAttribute('transform', `translate(${at({ x: STRIP.vx * t, y: STRIP.vy * t + STRIP.gravity * t * t / 2 })}) rotate(${(STRIP.spin * t).toFixed(1)} 62 50)`);
    el.setAttribute('opacity', limit((STRIP.life - t) / 0.3, 0, 1).toFixed(2));
  }

  private renderPlants(): void {
    const stems = this.stems();
    this.stemEls().forEach(({ nativeElement: el }, i) => {
      if (!stems[i] || !this.grown[i]) return;
      const { curve: [root, low, high, tip], leaves } = stems[i];
      const push = this.leans[i].at * Math.PI / 180 * (root.y - tip.y);
      const curve = [root, low, { x: high.x + push * 0.5, y: high.y }, { x: tip.x + push, y: tip.y + Math.abs(push) * 0.1 }];
      const grown = Math.max(0.001, this.grown[i].at);
      const drawn = part(curve, grown);
      const [stalk, ...rest] = Array.from(el.children);
      stalk.setAttribute('d', `M${at(drawn[0])}C${drawn.slice(1).map(at).join(' ')}`);

      leaves.forEach((leaf, l) => {
        const here = part(curve, leaf.at);
        const spread = limit((grown - leaf.at) / 0.34, 0, 1);
        const size = Math.max(0.001, leaf.size * spread);
        const angle = heading(here) - 90 + leaf.side * (12 + 40 * spread);
        rest[l].setAttribute('transform', `translate(${at(here[3])}) rotate(${angle.toFixed(1)}) scale(${size.toFixed(3)} ${(size * leaf.side).toFixed(3)})`);
      });

      const open = Math.max(0, this.opened[i].at);
      const turn = heading(drawn);
      const style = this.bloomEls()[i]?.nativeElement.style;
      if (style) {
        style.setProperty('--x', drawn[3].x.toFixed(2));
        style.setProperty('--y', drawn[3].y.toFixed(2));
        style.setProperty('--turn', `${turn.toFixed(2)}deg`);
        style.setProperty('--bud', limit(grown * 1.4, 0, 1).toFixed(3));
        style.setProperty('--open', open.toFixed(3));
      } else {
        rest[leaves.length].setAttribute('transform', `translate(${at(drawn[3])}) rotate(${turn.toFixed(1)}) scale(${open.toFixed(3)})`);
      }
    });
  }

  /** I semi saltano dalla bocca, cadono a terra e fanno un ultimo saltello */
  private renderSeeds(age: number): void {
    this.seedEls().forEach(({ nativeElement: el }, i) => {
      const seed = SEEDS[i];
      const t = age - 0.12 - i * 0.03;
      const start = { x: 50 + (seed.x - 50) * 0.45, y: PACKET.mouth + 2 };
      const ground = PACKET.foot + 0.4 + (i * 2 % 3) * 0.9;
      const speed = Math.sqrt(2 * SEED_GRAVITY * (seed.up + 2));
      const landing = speed / SEED_GRAVITY + Math.sqrt(2 * (seed.up + 2 + ground - start.y) / SEED_GRAVITY);
      const flight = limit(t / landing, 0, 1);
      const hop = limit((t - landing) / 0.24, 0, 1);
      const x = start.x + (seed.x - start.x) * (flight * 0.94 + hop * 0.06);
      const y = flight < 1 ? start.y - speed * t + SEED_GRAVITY * t * t / 2 : ground - 9 * hop * (1 - hop);
      el.setAttribute('transform', `translate(${at({ x, y })}) rotate(${(seed.turn * (flight * 0.85 + hop * 0.15)).toFixed(1)})`);
      // il seme che germoglia lascia il posto al germoglio
      const sprouted = this.sprouted[SPROUTS.findIndex(sprout => sprout.seed === i)]?.at ?? 0;
      el.setAttribute('opacity', t > 0 ? limit(1 - sprouted, 0, 1).toFixed(2) : '0');
    });
    this.sproutEls().forEach(({ nativeElement: el }, i) => {
      const { seed, size } = SPROUTS[i];
      const grown = Math.max(0.001, this.sprouted[i].at);
      el.setAttribute('transform', `translate(${SEEDS[seed].x} ${PACKET.foot + 1}) scale(${(size * grown).toFixed(3)})`);
    });
  }
}
