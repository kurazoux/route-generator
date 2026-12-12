import type { RouteCandidate } from "../../src/core/candidate";
import type { FeatureVector } from "../../src/core/features";
import type { RouteStats } from "../../src/core/types";

/** Build valid route stats with optional overrides. */
export function makeStats(overrides: Partial<RouteStats> = {}): RouteStats {
  return {
    distanceKm: 20,
    durationMin: 60,
    elevationGainM: 100,
    elevationLossM: 100,
    maxGradientPct: 5,
    pavedRatio: 1,
    gravelRatio: 0,
    groundRatio: 0,
    unknownRatio: 0,
    busyRoadKm: 0,
    ...overrides,
  };
}

/** Build a route candidate with optional overrides. */
export function makeCandidate(
  id: string,
  features: FeatureVector,
  overrides: Partial<RouteCandidate> = {},
): RouteCandidate {
  return {
    id,
    features,
    stats: makeStats(),
    wayIds: [],
    geometry: [],
    ...overrides,
  };
}
