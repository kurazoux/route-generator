import {
  clamp01,
  haversineMeters,
  type Coordinates,
  type FeatureVector,
  type LonLat,
} from "../../core";
import type { RouteEvaluationInput, RouteEvaluator } from "../../generation/types";

/** Elevation gain per kilometre that maps to a feature value of `1`. */
const ELEVATION_INTENSITY_FULL = 50;

/** Share of route that must be steep to map to a feature value of `1`. */
const STEEP_FRACTION_FULL = 0.25;

/** Segments shorter than this are ignored when estimating steepness. */
const MIN_STEEP_SEGMENT_M = 20;

/** Fallback steepness threshold when the request sets no gradient limit. */
const DEFAULT_STEEP_THRESHOLD_PCT = 12;

/**
 * Path-length-to-span ratio above `1` that maps to a full sinuosity feature.
 * A circle is about `π/2 ≈ 1.57`; switchback roads go higher.
 */
const SINUOSITY_FULL_RATIO = 1;

/** Stairways per kilometre that map to a feature value of `1`. */
const STEPS_PER_KM_FULL = 3;

/**
 * Loop sinuosity from geometry.
 *
 * For a closed loop the direct start-to-finish distance is zero, so we compare
 * the path length against twice the furthest distance from the start. A circle
 * scores about `π`, a straight out-and-back about `1`.
 */
export function geometrySinuosity(
  geometry: readonly LonLat[],
  distanceKm: number,
): number | undefined {
  const start = geometry[0];

  if (!start || geometry.length < 2 || distanceKm <= 0) {
    return undefined;
  }

  const origin: Coordinates = { lat: start[1], lon: start[0] };
  let spanM = 0;

  for (const [lon, lat] of geometry) {
    spanM = Math.max(spanM, haversineMeters(origin, { lat, lon }));
  }

  if (spanM < 50) {
    return undefined;
  }

  const ratio = (distanceKm * 1000) / (2 * spanM);
  return clamp01((ratio - 1) / SINUOSITY_FULL_RATIO);
}

/**
 * Feature extraction from BRouter geometry and way tags.
 *
 * Only values the engine actually reports are produced. POI, greenery, water,
 * novelty and weather stay absent until their data sources are connected, so
 * the scorer treats them as neutral instead of guessing.
 */
export function evaluateBrouter(input: RouteEvaluationInput): FeatureVector {
  const features: FeatureVector = {};
  const { geometry, stats, maxGradientPct, segments } = input;

  if (stats.distanceKm > 0) {
    features["surface.pavedRatio"] = clamp01(stats.pavedRatio);
    features["surface.gravelRatio"] = clamp01(stats.gravelRatio);
    features["surface.groundRatio"] = clamp01(stats.groundRatio);
    features["surface.unknownRatio"] = clamp01(stats.unknownRatio);

    const busyRatio = clamp01(stats.busyRoadKm / stats.distanceKm);
    features["safety.busyRoadRatio"] = busyRatio;
    features["safety.quietness"] = clamp01(1 - busyRatio);

    const sinuosity = geometrySinuosity(geometry, stats.distanceKm);
    if (sinuosity !== undefined) {
      features["geo.sinuosity"] = sinuosity;
    }

    features["geo.elevationIntensity"] = clamp01(
      stats.elevationGainM / stats.distanceKm / ELEVATION_INTENSITY_FULL,
    );
  }

  if (segments && segments.length > 0) {
    const threshold = Math.max(maxGradientPct ?? DEFAULT_STEEP_THRESHOLD_PCT, 0.1);
    let steepM = 0;
    let totalM = 0;

    for (const segment of segments) {
      totalM += segment.distanceM;
      if (
        segment.distanceM >= MIN_STEEP_SEGMENT_M &&
        Math.abs(segment.gradientPct) > threshold
      ) {
        steepM += segment.distanceM;
      }
    }

    if (totalM > 0) {
      features["geo.steepFraction"] = clamp01(steepM / totalM / STEEP_FRACTION_FULL);
    }
  }

  if (stats.stepsCount !== undefined) {
    features["access.steps"] = clamp01(
      stats.stepsCount / Math.max(stats.distanceKm * STEPS_PER_KM_FULL, 1),
    );
  }

  return features;
}

/** Evaluator for routes produced by the BRouter adapter. */
export function createBrouterEvaluator(): RouteEvaluator {
  return {
    engine: "brouter",
    evaluate(input: RouteEvaluationInput): Promise<FeatureVector> {
      return Promise.resolve(evaluateBrouter(input));
    },
  };
}
