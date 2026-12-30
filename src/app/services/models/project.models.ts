/**
 * =====================================================================
 * MODELLI DATI PORTFOLIO ISABELLA LAURENZI (ISATIS ILLUSTRATION)
 * =====================================================================
 * Progettati per supportare personalizzazione totale da Backend / App Mobile.
 */

/**
 * Testo localizzato bilingue (IT / EN).
 * Accetta sia oggetto bilingue completo che stringa semplice come fallback.
 */
export type LocalizedText =
  | {
      it: string;
      en: string;
    }
  | string;

/**
 * Utility per estrarre la lingua desiderata da LocalizedText
 */
export function resolveLocalizedText(
  text?: LocalizedText | null,
  lang: 'it' | 'en' = 'it'
): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text.it || text.en || '';
}

/**
 * Colori della bustina di una Collaborazione (Home)
 */
export interface CollabPouchColors {
  /** Colore esadecimale del dietro della bustina e del viewer (es. '#b7c8da') */
  back: string;
  /** Colore esadecimale della tasca davanti (es. '#f2c7d0') */
  front: string;
  /** Colore esadecimale della cucitura lungo la tasca (es. '#fff9f4') */
  stitch: string;
}

/**
 * Singola opera che spunta dalla bustina in Home
 */
export interface CollabPreviewImage {
  id?: number | string;
  /** URL immagine (Cloudinary, storage cloud o CDN) */
  url: string;
  /** Didascalia facoltativa, non mostrata dal sito */
  caption?: LocalizedText;
  /**
   * true = foto su cartoncino bianco
   * false = sagoma (PNG trasparente), in piedi senza bordo
   */
  hasBg: boolean;
  /** Posizione nel ventaglio, da sinistra a destra (1, 2, 3...) */
  order: number;
}

/**
 * Tavola / Slide visualizzabile all'interno del Project Viewer
 */
export interface ViewerSlide {
  id: number | string;
  /** URL immagine ad alta risoluzione */
  imageUrl: string;
  /** Titolo o didascalia della tavola mostrata nel footer */
  title?: LocalizedText;
  /**
   * true (default) = tavola su foglio bianco con ombra
   * false = immagine libera senza foglio (es. PNG trasparente)
   */
  hasBg?: boolean;
  /** Ordine sequenziale di scorrimento verticale (1, 2, 3...) */
  order: number;
}

/**
 * Configurazione header superiore del Project Viewer
 */
export interface ViewerHeaderConfig {
  /** Titolo testuale mostrato al centro */
  title: LocalizedText;
  /**
   * URL opzionale immagine/logo: se valorizzato SOSTITUISCE il titolo testuale
   * nell'header del viewer (es. logo Slap-It). L'header mostra solo titolo o logo.
   */
  headerImageUrl?: string | null;
}

/**
 * MODELLO PROGETTO COLLABORAZIONE (Sezione Home)
 */
export interface CollaborationProject {
  /** Identificativo univoco/slug per URL route (es. 'slap-it', 'navarra') */
  id: string;
  type: 'collaboration';
  /** Titolo sulla tasca della bustina */
  title: LocalizedText;
  /** Breve descrizione sotto il titolo */
  shortText: LocalizedText;
  /** Colori esadecimali delle parti della bustina */
  colors: CollabPouchColors;
  /** Opere a ventaglio nella bustina (da 1 a 6, con/senza sfondo) */
  previewImages: CollabPreviewImage[];
  /** Configurazione e slide per il lettore a tutta pagina (Project Viewer) */
  viewer: {
    header: ViewerHeaderConfig;
    slides: ViewerSlide[];
  };
  /** Posizione tra i libri della Home */
  order: number;
  /** Flag visibilità (attivabile/disattivabile da app mobile) */
  visible: boolean;
}

/**
 * Palette colori feltro per la bustina Progetto Personale
 */
export interface PersonalPouchColors {
  /** Colore esadecimale feltro posteriore (es. '#c3d3bd') */
  back: string;
  /** Colore esadecimale feltro frontale (es. '#f4dfae') */
  front: string;
  /** Colore esadecimale cuciture tratteggiate (es. '#fffaf2') */
  stitch: string;
  /** Colore card estetica interna 1 (sinistra, es. '#f3d6dd') */
  c1: string;
  /** Colore card estetica interna 2 (centro, es. '#dce8f1') */
  c2: string;
  /** Colore card estetica interna 3 (destra, es. '#fbedd2') */
  c3: string;
}

/**
 * MODELLO PROGETTO PERSONALE (Sezione Progetti Personali)
 */
export interface PersonalProjectModel {
  /** Identificativo univoco/slug per URL route (es. 'piccolo-bosco') */
  id: string;
  type: 'personal';
  /** Titolo principale stampato sotto la bustina */
  title: LocalizedText;
  /** Breve descrizione o sottotitolo stampato sotto la bustina */
  shortText: LocalizedText;
  /** Etichetta badge sulla bustina (es. 'Serie Illustrata', 'Albo Illustrato') */
  badge: LocalizedText;
  /** URL immagine cartolina al centro della bustina */
  coverUrl: string;
  /** true (default) = cartolina con cartoncino bianco; false = immagine libera (es. PNG trasparente) */
  coverHasBg?: boolean;
  /** Colori esadecimali di tutte le parti in feltro e delle card estetiche interne */
  colors: PersonalPouchColors;
  /** Configurazione e slide per il lettore a tutta pagina (Project Viewer) */
  viewer: {
    header: ViewerHeaderConfig;
    slides: ViewerSlide[];
  };
  /** Ordine di apparizione nella pagina Progetti Personali */
  order: number;
  /** Flag visibilità */
  visible: boolean;
}

/**
 * MODELLO ITEM GALLERIA (Sezione Galleria unificata)
 */
export interface GalleryItemModel {
  id: number | string;
  imageUrl: string;
  title: LocalizedText;
  description?: LocalizedText;
  /** Categoria facoltativa per filtri futuri (es. 'illustration', 'character') */
  category?: string;
  /** Posizione ordinamento sequenziale crescente (1, 2, 3...) */
  order: number;
  isGif?: boolean;
  /** Pagina del leporello in Home (1, 2, 3...), solo per le opere scelte dall'app */
  leporello?: number;
  /** Se false l'opera non viene mostrata (oscurata dall'app). Il BE oggi esclude già le opere nascoste. */
  visible?: boolean;
}
