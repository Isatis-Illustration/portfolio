import { inject, Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { cloudinaryThumb } from './cloudinary-image';
import { ThemeService } from './theme.service';

/** Una tinta presa da un'opera: il colore vero e lo stesso schiarito a pastello, per lo sfondo */
export interface Swatch {
  color: string;
  wall: string;
}

export interface ArtworkDye {
  /** Larghezza/altezza dell'opera, nota prima di scaricare l'immagine grande */
  ratio: number;
  /** Pastello dello sfondo che fa risaltare l'opera */
  wall: string;
  /** Le tinte dell'opera, dalla più presente */
  swatches: Swatch[];
}

/** Macchia di colore che si allarga sullo sfondo a partire da un punto */
export interface Drop {
  id: number;
  color: string;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Colore del sito: è lo sfondo di tutte le pagine tranne dettaglio e viewer (vedi @theme in styles.css) */
export const SITE_GROUND = 'var(--color-sfondo)';

/** Ampiezza (gradi) di un settore dell'istogramma delle tinte */
const HUE_BIN = 10;
const BINS = 360 / HUE_BIN;
/** Sotto questa saturazione un pixel conta come grigio: niente tinta */
const MIN_CHROMA = 0.035;
/** Distanza minima (gradi) tra lo sfondo e la tinta dominante perché l'opera risalti */
const CONTRAST_HUE = 55;
/** Peso minimo della tinta secondaria rispetto alla dominante per diventare sfondo */
const MIN_SHARE = 0.04;
const MAX_SWATCHES = 5;
/** Peso minimo rispetto alla dominante perché una tinta compaia nell'elenco */
const MIN_SWATCH = 0.015;
/** Un clic più vecchio di così non è l'origine della macchia (ms) */
const POINTER_MEMORY = 1500;

/**
 * "Tintura" del sito. L'Isatis tinctoria (guado) è la pianta da cui si estrae il blu: qui è
 * l'illustrazione aperta nel dettaglio a tingere la pagina (e nel viewer il colore del progetto).
 * Le altre pagine hanno tutte SITE_GROUND, a cui si torna uscendo (vedi ShellComponent).
 *
 * - `request(urls)` legge le tinte delle opere da una miniatura di 80px; i risultati arrivano in `dyes`.
 * - `drop(color)` fa cadere una goccia: il colore si allarga sullo sfondo (vedi DyeCanvasComponent).
 *
 * Regola dello sfondo: non la tinta dominante dell'opera ma quella secondaria più lontana, schiarita
 * a pastello. Così lo sfondo appartiene all'opera e per contrasto la fa risaltare.
 */
@Injectable({ providedIn: 'root' })
export class DyeService {

  /** Colore già asciutto, sotto le macchie in movimento */
  readonly ground: WritableSignal<string> = signal(SITE_GROUND);
  readonly drops: WritableSignal<Drop[]> = signal([]);

  private readonly _dyes: WritableSignal<Record<string, ArtworkDye>> = signal({});
  readonly dyes: Signal<Record<string, ArtworkDye>> = this._dyes.asReadonly();

  private theme: ThemeService = inject(ThemeService);
  private pending = new Map<string, Promise<ArtworkDye>>();
  private target: string = SITE_GROUND;
  private nextId = 0;
  private lastPointer: (Point & { time: number }) | null = null;

  constructor() {
    // Cambiando pagina la macchia parte da dove si è cliccato
    document.addEventListener('pointerdown', e => {
      this.lastPointer = { x: e.clientX, y: e.clientY, time: performance.now() };
    }, { capture: true, passive: true });
  }

  drop(color: string | null | undefined, from?: Point): void {
    if (!color || color === this.target) return;
    this.target = color;
    const { x, y } = from ?? this.origin();
    this.drops.update(list => [...list.slice(-3), { id: this.nextId++, color, x, y }]);
  }

  /** Il colore come si vede davvero: con il tema scuro la parete è la stessa tinta, ma di notte */
  shown(color: string): string {
    return this.theme.dark() && color !== SITE_GROUND ? `oklch(from ${color} 0.31 calc(c * 1.05) h)` : color;
  }

  /** La macchia ha coperto lo schermo: diventa il fondo e quelle sotto spariscono */
  settle(drop: Drop): void {
    this.ground.set(drop.color);
    this.drops.update(list => list.filter(d => d.id > drop.id));
  }

  /** Analizza più opere e aggiorna `dyes` una volta sola, quando sono tutte pronte */
  async request(urls: (string | undefined)[]): Promise<void> {
    const missing = [...new Set(urls)].filter((u): u is string => !!u && !this._dyes()[u]);
    if (!missing.length) return;
    const found = await Promise.all(missing.map(u => this.analyse(u)));
    this._dyes.update(all => {
      const next = { ...all };
      missing.forEach((u, i) => next[u] = found[i]);
      return next;
    });
  }

  private origin(): Point {
    if (this.lastPointer && performance.now() - this.lastPointer.time < POINTER_MEMORY) {
      return this.lastPointer;
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  private analyse(url: string): Promise<ArtworkDye> {
    let job = this.pending.get(url);
    if (!job) {
      job = readPixels(cloudinaryThumb(url)).then(extract).catch(() => FALLBACK);
      this.pending.set(url, job);
    }
    return job;
  }
}

const FALLBACK: ArtworkDye = { ratio: 0.8, wall: SITE_GROUND, swatches: [] };

function readPixels(url: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = reject;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return reject();
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.src = url;
  });
}

function extract({ data, width, height }: ImageData): ArtworkDye {
  const bins = Array.from({ length: BINS }, () => ({ w: 0, l: 0, a: 0, b: 0 }));

  for (let i = 0; i < data.length; i += 4) {
    const [l, a, b] = toOklab(data[i], data[i + 1], data[i + 2]);
    const c = Math.hypot(a, b);
    if (c < MIN_CHROMA || l < 0.15 || l > 0.97) continue;
    const bin = bins[Math.floor(hueOf(a, b) / HUE_BIN) % BINS];
    // i pixel più saturi pesano di più: sono quelli che l'occhio ricorda
    bin.w += c;
    bin.l += l * c;
    bin.a += a * c;
    bin.b += b * c;
  }

  const peaks: { h: number; w: number; swatch: Swatch }[] = [];
  const weights = bins.map(b => b.w);
  while (peaks.length < MAX_SWATCHES) {
    const top = weights.indexOf(Math.max(...weights));
    if (weights[top] <= 0 || (peaks.length && weights[top] < peaks[0].w * MIN_SWATCH)) break;

    const near = [-1, 0, 1].map(d => (top + d + BINS) % BINS);
    const sum = near.reduce((s, k) => ({
      w: s.w + bins[k].w, l: s.l + bins[k].l, a: s.a + bins[k].a, b: s.b + bins[k].b,
    }), { w: 0, l: 0, a: 0, b: 0 });
    const a = sum.a / sum.w, b = sum.b / sum.w;
    const h = hueOf(a, b), c = Math.hypot(a, b);
    peaks.push({
      h,
      w: sum.w,
      swatch: { color: `oklch(${(sum.l / sum.w).toFixed(3)} ${Math.min(0.19, c * 1.15).toFixed(3)} ${h.toFixed(0)})`, wall: pastel(h) },
    });
    [-3, -2, -1, 0, 1, 2, 3].forEach(d => weights[(top + d + BINS) % BINS] = 0);
  }

  if (!peaks.length) return { ...FALLBACK, ratio: width / height };

  const main = peaks[0];
  const contrast = peaks
    .filter(p => hueDistance(p.h, main.h) >= CONTRAST_HUE && p.w >= main.w * MIN_SHARE)
    .sort((a, b) => b.w - a.w)[0];

  return {
    ratio: width / height,
    wall: (contrast ?? main).swatch.wall,
    swatches: peaks.map(p => p.swatch),
  };
}

/**
 * Pastello di una tinta: stessa luce per tutte, tranne i gialli (più chiari, o diventano ocra)
 * e gli azzurri (meno saturi, o sembrano fluorescenti).
 */
function pastel(tone: number): string {
  // tra giallo e verde il pastello diventa acido: si va al giallo o al verde più vicino
  const hue = tone > 98 && tone < 120 ? 98 : tone >= 120 && tone < 142 ? 142 : tone;
  const near = (centre: number, width: number) => Math.exp(-(((hue - centre) / width) ** 2));
  const yellow = near(98, 28), azure = near(215, 38);
  const l = 0.885 + 0.05 * yellow + 0.015 * azure;
  const c = 0.056 + 0.018 * yellow - 0.018 * azure;
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${hue.toFixed(0)})`;
}

function hueOf(a: number, b: number): number {
  return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function toOklab(r8: number, g8: number, b8: number): [number, number, number] {
  const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const r = lin(r8), g = lin(g8), b = lin(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
