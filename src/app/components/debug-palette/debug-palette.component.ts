import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ThemeService } from '../../services/theme.service';

/** Variabili CSS che la palette può cambiare (vedi @theme in styles.css) */
const MAIN = [
  { token: '--color-sfondo', label: 'Sfondo' },
  { token: '--color-collab', label: 'Collaborazioni' },
  { token: '--color-motivo', label: 'Motivo' },
  { token: '--color-inchiostro', label: 'Testi e footer' },
];
const TABS = [
  { token: '--color-cielo-2', label: 'Home' },
  { token: '--color-pesca-2', label: 'Collaborazioni' },
  { token: '--color-glicine-2', label: 'Progetti personali' },
  { token: '--color-salvia-2', label: 'Galleria' },
  { token: '--color-burro-2', label: 'Profilo' },
  { token: '--color-petalo-2', label: 'Contatti' },
];
const STRENGTH = '--motivo-forza';
/** Una palette per tema: quella che si sceglie di giorno non tocca la notte */
const STORAGE_KEY = 'debug-palette';
const STORAGE_KEY_DARK = 'debug-palette-dark';

type Theme = Partial<Record<string, string>>;

interface Preset {
  name: string;
  theme: Theme;
}

/**
 * Un pastello del sito come sfondo, un altro per le collaborazioni, il motivo un tono sotto lo sfondo.
 * I nomi delle variabili vanno scritti per intero: Tailwind toglie dal CSS quelle che non trova nel codice.
 */
const pastel = (name: string, ground: string, motif: string, collab: string): Preset => ({
  name,
  theme: { '--color-sfondo': ground, '--color-motivo': motif, '--color-collab': collab, [STRENGTH]: '0.55' },
});

/** Ogni combinazione parte dai colori di styles.css e cambia solo quelli elencati */
const PRESETS: Preset[] = [
  { name: 'Crema', theme: {} },
  {
    name: 'Vecchio sito',
    theme: {
      '--color-inchiostro': '#362b2b', [STRENGTH]: '0.25',
      '--color-cielo-2': '#ccd7f3', '--color-pesca-2': '#f2b0a3', '--color-glicine-2': '#ffecb3',
      '--color-salvia-2': '#c8e6c9', '--color-burro-2': '#ffd54f', '--color-petalo-2': '#81c784',
    },
  },
  pastel('Petalo', 'var(--color-petalo)', 'oklch(0.83 0.09 5)', 'var(--color-burro)'),
  pastel('Pesca', 'var(--color-pesca)', 'oklch(0.85 0.092 58)', 'var(--color-cielo)'),
  pastel('Burro', 'var(--color-burro)', 'oklch(0.9 0.115 96)', 'var(--color-petalo)'),
  pastel('Salvia', 'var(--color-salvia)', 'oklch(0.85 0.07 150)', 'var(--color-pesca)'),
  pastel('Cielo', 'var(--color-cielo)', 'oklch(0.835 0.065 238)', 'var(--color-burro)'),
  pastel('Glicine', 'var(--color-glicine)', 'oklch(0.81 0.085 298)', 'var(--color-salvia)'),
];

/**
 * Palette di debug: cambia dal vivo tutti i colori del sito, per sceglierli guardando le pagine vere.
 * Le scelte restano in questo browser anche ricaricando. "Copia" dà le righe da incollare in styles.css.
 * Il tema chiaro e quello scuro hanno ognuno i suoi colori: si modifica quello acceso.
 * Dettaglio e viewer tengono la tinta dell'opera o del progetto.
 */
@Component({
  selector: 'app-debug-palette',
  standalone: true,
  templateUrl: './debug-palette.component.html',
  styleUrl: './debug-palette.component.css',
})
export class DebugPaletteComponent {
  private site: ThemeService = inject(ThemeService);
  /** Le combinazioni pastello valgono solo di giorno */
  readonly presets = computed<Preset[]>(() => this.site.dark() ? [{ name: 'Notte', theme: {} }] : PRESETS);
  /** Sfondo e collaborazioni di styles.css, per i pallini delle combinazioni */
  readonly base = computed(() => this.site.dark() ? ['#211f4b', '#2b2961'] : ['#fff8e1', '#fff2c8']);
  readonly main = MAIN;
  readonly tabs = TABS;
  readonly strength = STRENGTH;

  open = signal(false);
  copied = signal(false);
  /** Solo i colori cambiati rispetto a styles.css */
  theme = signal<Theme>({});
  /** Valori attuali in esadecimale, per i selettori */
  shown = signal<Theme>({});

  constructor() {
    // prima di quello qui sotto: cambiando tema si passa ai suoi colori
    effect(() => {
      const dark = this.site.dark();
      untracked(() => this.theme.set(this.restore(dark)));
    });

    effect(() => {
      const theme = this.theme();
      this.site.changing();
      const dark = untracked(() => this.site.dark());
      const root = document.documentElement;
      const tokens = [...MAIN, ...TABS].map(t => t.token);
      // senza valore la proprietà si toglie e torna quella di styles.css
      [...tokens, STRENGTH].forEach(t => root.style.setProperty(t, theme[t] ?? ''));
      localStorage.setItem(dark ? STORAGE_KEY_DARK : STORAGE_KEY, JSON.stringify(theme));

      const style = getComputedStyle(root);
      this.shown.set({
        ...Object.fromEntries(tokens.map(t => [t, toHex(style.getPropertyValue(t))])),
        [STRENGTH]: style.getPropertyValue(STRENGTH).trim(),
      });
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', style.backgroundColor);
    });
  }

  isOn(preset: Preset): boolean {
    const theme = this.theme();
    const keys = Object.keys(preset.theme);
    return keys.length === Object.keys(theme).length && keys.every(k => theme[k] === preset.theme[k]);
  }

  change(token: string, event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.theme.update(t => ({ ...t, [token]: value }));
  }

  async copy(): Promise<void> {
    await navigator.clipboard.writeText(Object.entries(this.shown()).map(([token, value]) => `${token}: ${value};`).join('\n'));
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1500);
  }

  private restore(dark: boolean): Theme {
    try {
      return JSON.parse(localStorage.getItem(dark ? STORAGE_KEY_DARK : STORAGE_KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }
}

/** I selettori di colore accettano solo #rrggbb: si dipinge un pixel e lo si rilegge */
function toHex(color: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color.trim();
  ctx.fillRect(0, 0, 1, 1);
  return '#' + [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('');
}
