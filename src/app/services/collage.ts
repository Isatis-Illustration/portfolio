/** Foto mostrate al massimo per una collaborazione (previewImages) */
export const MAX_COLLAGE_IMAGES = 6;

/** Casella di una foto nel collage, in % dell'area, con la sua inclinazione in gradi */
type Place = [x: number, y: number, w: number, h: number, tilt: number];

const PLACES: Record<number, Place[]> = {
  1: [[10, 6, 80, 88, -2]],
  2: [[0, 0, 60, 66, -5], [40, 34, 60, 66, 4]],
  3: [[0, 0, 56, 54, -5], [46, 18, 54, 54, 4], [8, 48, 58, 52, -2]],
  4: [[0, 0, 52, 52, -6], [48, 4, 52, 50, 5], [2, 49, 50, 51, 4], [49, 48, 51, 52, -4]],
  5: [[0, 0, 44, 48, -6], [54, 0, 46, 46, 5], [28, 26, 46, 48, -2], [0, 52, 44, 48, 5], [55, 52, 45, 48, -5]],
  6: [[0, 0, 40, 47, -6], [31, 5, 38, 44, 3], [62, 0, 38, 47, 6], [0, 51, 38, 49, 5], [32, 53, 37, 47, -4], [63, 50, 37, 50, -3]],
};

/**
 * Collage delle collaborazioni in Home: variabili CSS di ogni foto lette da `.piece`
 * (home.component.css). In hover ogni foto si allontana un po' dal centro (--dx/--dy)
 * e si raddrizza dall'altra parte (--tilt-to).
 */
export function collageLayout(count: number): Record<string, string>[] {
  return (PLACES[Math.min(count, MAX_COLLAGE_IMAGES)] ?? []).map(([x, y, w, h, tilt], i) => ({
    left: `${x}%`,
    top: `${y}%`,
    width: `${w}%`,
    height: `${h}%`,
    '--tilt': `${tilt}deg`,
    '--tilt-to': `${-tilt * 0.8}deg`,
    '--dx': `${((x + w / 2 - 50) * 0.14).toFixed(1)}%`,
    '--dy': `${((y + h / 2 - 50) * 0.1).toFixed(1)}%`,
    '--delay': `${i * 45}ms`,
  }));
}
