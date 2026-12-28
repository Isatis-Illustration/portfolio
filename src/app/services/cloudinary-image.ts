const UPLOAD_SEGMENT = '/image/upload/';

/** Larghezze richieste a Cloudinary: poche e fisse, così ogni versione si genera una volta sola */
export const IMAGE_WIDTH = {
  /** Figure dei libri pop-up */
  figure: 480,
  /** Schede, pannelli del leporello, copertine */
  card: 900,
  /** Opera a tutto schermo, con margine per lo zoom */
  full: 2400,
} as const;

/**
 * URL Cloudinary ridimensionato lato server: larghezza massima `width` px (c_limit: mai ingrandita,
 * proporzioni intatte), formato e qualità automatici (f_auto, q_auto).
 * Far rimpicciolire al browser un originale di migliaia di pixel, se ritagliato (object-fit: cover)
 * o ruotato, lo fa sgranare, oltre a scaricare MB inutili.
 * Gli URL non Cloudinary (es. asset locali) tornano invariati.
 */
export function cloudinaryResized(url: string, width: number): string {
  return transform(url, `c_limit,w_${width},f_auto,q_auto`);
}

/**
 * Sagoma (PNG trasparente) senza i margini vuoti attorno: così sta in piedi sulla pagina del pop-up
 * con i piedi a terra, qualunque sia lo spazio lasciato nel file.
 */
export function cloudinaryCutout(url: string, width: number): string {
  return transform(url, `e_trim/c_limit,w_${width},f_auto,q_auto`);
}

/** Miniatura JPEG da 80px (primo fotogramma per le GIF): serve solo a leggere tinte e proporzioni */
export function cloudinaryThumb(url: string): string {
  return transform(url, 'c_limit,w_80,f_jpg,q_70,pg_1');
}

function transform(url: string, params: string): string {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes(UPLOAD_SEGMENT)) return url;
  return url.replace(UPLOAD_SEGMENT, `${UPLOAD_SEGMENT}${params}/`);
}
