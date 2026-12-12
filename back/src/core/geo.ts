/** Geographic primitives used by the core and integrations. */

/** A WGS84 point. */
export interface Coordinates {
  readonly lat: number;
  readonly lon: number;
}

/** GeoJSON-style position: `[longitude, latitude]`. */
export type LonLat = readonly [lon: number, lat: number];

/** Axis-aligned bounding box in WGS84. */
export interface BoundingBox {
  readonly minLat: number;
  readonly minLon: number;
  readonly maxLat: number;
  readonly maxLon: number;
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Convert degrees to radians. */
export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance between two points using the haversine formula.
 * Returns metres.
 */
export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Convert a point to a `LonLat` tuple. */
export function toLonLat(point: Coordinates): LonLat {
  return [point.lon, point.lat];
}

/** Build a bounding box from a list of points. */
export function boundingBox(points: readonly Coordinates[]): BoundingBox {
  if (points.length === 0) {
    throw new Error("boundingBox requires at least one point");
  }

  let minLat = Number.POSITIVE_INFINITY;
  let minLon = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  let maxLon = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    minLat = Math.min(minLat, point.lat);
    minLon = Math.min(minLon, point.lon);
    maxLat = Math.max(maxLat, point.lat);
    maxLon = Math.max(maxLon, point.lon);
  }

  return { minLat, minLon, maxLat, maxLon };
}

/** Convert radians to degrees. */
export function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

/** Normalise a longitude into `-180..180`. */
export function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Destination point along a great circle.
 *
 * @param origin Start point.
 * @param bearingDeg Initial bearing in degrees, clockwise from north.
 * @param distanceM Distance in metres.
 */
export function destinationPoint(
  origin: Coordinates,
  bearingDeg: number,
  distanceM: number,
): Coordinates {
  const angular = distanceM / EARTH_RADIUS_M;
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(origin.lat);
  const lon1 = toRadians(origin.lon);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) +
      Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );

  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );

  return { lat: toDegrees(lat2), lon: normalizeLongitude(toDegrees(lon2)) };
}

/** Initial bearing from `a` to `b` in degrees, `0..360`. */
export function bearingDegrees(a: Coordinates, b: Coordinates): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLon = toRadians(b.lon - a.lon);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/** Total length of a polyline in metres. */
export function pathLengthMeters(points: readonly Coordinates[]): number {
  let total = 0;

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];

    if (!previous || !current) {
      continue;
    }

    total += haversineMeters(previous, current);
  }

  return total;
}
