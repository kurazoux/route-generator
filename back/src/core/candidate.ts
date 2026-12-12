import type { LonLat } from "./geo";
import type { FeatureVector } from "./features";
import type { RouteStats } from "./types";

/**
 * A fully evaluated route candidate produced by the generator.
 *
 * Candidates are immutable: scoring and diversification never mutate them.
 */
export interface RouteCandidate {
  /** Stable identifier within a single generation run. */
  readonly id: string;
  /** Normalised `0..1` feature vector. See `FEATURES.md`. */
  readonly features: FeatureVector;
  /** Raw, non-normalised route statistics. */
  readonly stats: RouteStats;
  /** OSM way ids in traversal order, used for similarity and novelty. */
  readonly wayIds: readonly number[];
  /** Route geometry as `[lon, lat]` positions. */
  readonly geometry: readonly LonLat[];
}
