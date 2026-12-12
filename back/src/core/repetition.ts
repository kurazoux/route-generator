import { toRadians, type LonLat } from "./geo";

/**
 * Options for overlap measurement.
 *
 * Defaults are tuned for BRouter geometry, where points are a few metres apart.
 * The radius is deliberately small: two traversals of the same street are
 * almost identical, while two different streets that merely touch at an
 * intersection share only a few metres.
 */
export interface RepetitionOptions {
  /** Resampling step along the route, metres. */
  readonly stepM?: number;
  /** Distance under which two samples count as the same place, metres. */
  readonly radiusM?: number;
  /** Ignore samples closer than this *along the route*, metres. */
  readonly guardM?: number;
  /** Whether the route returns to its start. Defaults to geometric closure. */
  readonly closed?: boolean;
  /**
   * Ignore this many metres at both ends of a closed route.
   *
   * A loop often shares the only access road to the start for a short distance;
   * that is not the kind of retracing the user wants to avoid.
   */
  readonly ignoreEndsM?: number;
}

/** How much of a route reuses geometry it has already covered. */
export interface RepetitionMeasurement {
  /** Length of the repeated part, metres. */
  readonly repeatedDistanceM: number;
  /** Repeated length divided by total length, `0..1`. */
  readonly reusedShare: number;
  /**
   * Longest contiguous repeated stretch, metres.
   *
   * Crossings and shared spurs produce short runs; retracing a road produces a
   * long one. This is the metric the "unique road" flag actually enforces.
   */
  readonly longestRepeatM: number;
}

const DEFAULT_STEP_M = 5;
const DEFAULT_RADIUS_M = 7;
const DEFAULT_GUARD_M = 50;
const DEFAULT_IGNORE_ENDS_M = 100;

/** A route point projected onto a local plane, with cumulative distance. */
interface PlanarPoint {
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

/** True when the first and last points are within a metre of each other. */
function isClosed(geometry: readonly LonLat[]): boolean {
  const first = geometry[0];
  const last = geometry[geometry.length - 1];

  if (!first || !last) {
    return false;
  }

  const dLon = (first[0] - last[0]) * 111_320;
  const dLat = (first[1] - last[1]) * 111_132;

  return Math.hypot(dLon, dLat) < 1;
}

/**
 * Project WGS84 coordinates onto a local metre plane.
 *
 * Routes are small compared with the Earth radius, so an equirectangular
 * projection around the start point is accurate to well under a metre.
 */
function project(
  geometry: readonly LonLat[],
  origin: LonLat,
): readonly Omit<PlanarPoint, "s">[] {
  const lat0 = toRadians(origin[1]);
  const metresPerLon = 111_320 * Math.cos(lat0);
  const metresPerLat = 111_132;

  return geometry.map(([lon, lat]) => ({
    x: (lon - origin[0]) * metresPerLon,
    y: (lat - origin[1]) * metresPerLat,
  }));
}

/** Resample a polyline at a fixed step so overlap is measured by distance. */
function resample(
  points: readonly Omit<PlanarPoint, "s">[],
  stepM: number,
): { readonly samples: readonly PlanarPoint[]; readonly totalM: number } {
  const first = points[0];
  if (!first) {
    return { samples: [], totalM: 0 };
  }

  const samples: PlanarPoint[] = [{ ...first, s: 0 }];
  let travelled = 0;
  let nextAt = stepM;

  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];

    if (!from || !to) {
      continue;
    }

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);

    if (length === 0) {
      continue;
    }

    while (nextAt <= travelled + length) {
      const ratio = (nextAt - travelled) / length;
      samples.push({
        x: from.x + dx * ratio,
        y: from.y + dy * ratio,
        s: nextAt,
      });
      nextAt += stepM;
    }

    travelled += length;
  }

  const last = points[points.length - 1];
  const lastSample = samples[samples.length - 1];

  if (last && lastSample && lastSample.s < travelled) {
    samples.push({ ...last, s: travelled });
  }

  return { samples, totalM: travelled };
}

/** Shorter of the two directions along a closed route. */
function cyclicSeparation(a: number, b: number, totalM: number): number {
  const direct = Math.abs(a - b);
  return Math.min(direct, totalM - direct);
}

/** Spatial bucket key for a sample. */
function cellKey(x: number, y: number, cellM: number): string {
  return `${Math.floor(x / cellM)}:${Math.floor(y / cellM)}`;
}

/**
 * Measure how much of a route retraces its own geometry.
 *
 * The route is resampled every few metres. A sample counts as repeated when it
 * lands within `radiusM` of a much earlier sample (or a later one, wrapping
 * around for loops). Nearby samples along the route are ignored, so a curve is
 * not mistaken for a repeat, and the closure of a loop is not counted.
 *
 * The function is pure and engine-agnostic: it uses only geometry, so the same
 * rule works for BRouter, the demo router and recorded fixtures.
 */
export function measureRepetition(
  geometry: readonly LonLat[],
  options: RepetitionOptions = {},
): RepetitionMeasurement {
  const origin = geometry[0];
  if (geometry.length < 2 || !origin) {
    return { repeatedDistanceM: 0, reusedShare: 0, longestRepeatM: 0 };
  }

  const stepM = Math.max(1, options.stepM ?? DEFAULT_STEP_M);
  const radiusM = Math.max(1, options.radiusM ?? DEFAULT_RADIUS_M);
  const closed = options.closed ?? isClosed(geometry);

  const { samples, totalM } = resample(project(geometry, origin), stepM);

  if (totalM <= 0 || samples.length < 2) {
    return { repeatedDistanceM: 0, reusedShare: 0, longestRepeatM: 0 };
  }

  const guardM = Math.min(options.guardM ?? DEFAULT_GUARD_M, totalM / 4);
  const ignoreEndsM = closed
    ? Math.min(options.ignoreEndsM ?? DEFAULT_IGNORE_ENDS_M, totalM / 3)
    : 0;
  const buckets = new Map<string, PlanarPoint[]>();
  let repeatedDistanceM = 0;
  let longestRepeatM = 0;
  let currentRunM = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    if (!sample) {
      continue;
    }

    if (sample.s < ignoreEndsM || sample.s > totalM - ignoreEndsM) {
      continue;
    }

    const cx = Math.floor(sample.x / radiusM);
    const cy = Math.floor(sample.y / radiusM);
    let repeated = false;

    for (let dx = -1; dx <= 1 && !repeated; dx += 1) {
      for (let dy = -1; dy <= 1 && !repeated; dy += 1) {
        const bucket = buckets.get(`${cx + dx}:${cy + dy}`);
        if (!bucket) {
          continue;
        }

        for (const previous of bucket) {
          const separation = closed
            ? cyclicSeparation(sample.s, previous.s, totalM)
            : Math.abs(sample.s - previous.s);

          if (separation < guardM) {
            continue;
          }

          if (Math.hypot(sample.x - previous.x, sample.y - previous.y) <= radiusM) {
            repeated = true;
            break;
          }
        }
      }
    }

    const next = samples[index + 1];
    const weight = next ? next.s - sample.s : 0;

    if (repeated) {
      repeatedDistanceM += weight;
      currentRunM += weight;
      longestRepeatM = Math.max(longestRepeatM, currentRunM);
    } else {
      currentRunM = 0;
    }

    const key = cellKey(sample.x, sample.y, radiusM);
    const bucket = buckets.get(key);

    if (bucket) {
      bucket.push(sample);
    } else {
      buckets.set(key, [sample]);
    }
  }

  return {
    repeatedDistanceM,
    reusedShare: Math.min(1, repeatedDistanceM / totalM),
    longestRepeatM,
  };
}
