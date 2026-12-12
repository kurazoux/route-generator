import type { LonLat } from "./types";

/**
 * Convert a route geometry into SVG polyline points.
 *
 * Coordinates are projected into a square `0..size` box. Longitude is scaled by
 * the cosine of the mean latitude so the preview keeps a plausible shape.
 */
export function polylinePoints(geometry: readonly LonLat[], size = 100): string {
  if (geometry.length === 0) {
    return "";
  }

  const latitudes = geometry.map(([, lat]) => lat);
  const midLat = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180);

  const xs = geometry.map(([lon]) => lon * cosLat);
  const ys = geometry.map(([, lat]) => lat);

  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1e-9);

  return geometry
    .map((_, index) => {
      const x = xs[index] ?? 0;
      const y = ys[index] ?? 0;
      const px = ((x - minX) / span) * size;
      const py = (1 - (y - minY) / span) * size;
      return `${px.toFixed(2)},${py.toFixed(2)}`;
    })
    .join(" ");
}
