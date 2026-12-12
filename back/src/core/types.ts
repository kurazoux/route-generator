/**
 * Core type definitions shared across the backend.
 *
 * The central idea: routes are described by an objective feature vector `F`,
 * while a user's taste is a personal weight vector `P`. See `docs/PREFERENCES.md`.
 */

/** Logical group a route feature belongs to. */
export type FeatureGroup =
  | "geo"
  | "surface"
  | "safety"
  | "env"
  | "poi"
  | "novelty"
  | "weather"
  | "access"
  | "logi"
  | "data";

/** Where a feature value comes from. */
export type FeatureSource =
  "osm" | "dem" | "enriched" | "weather" | "curated" | "history" | "computed";

/** Delivery priority. P0 ships in v0.1. */
export type FeaturePriority = "P0" | "P1" | "P2";

/** Static metadata describing a single route feature. */
export interface FeatureMeta {
  /** Human-readable Russian label used by the UI. */
  readonly label: string;
  /** Logical group. */
  readonly group: FeatureGroup;
  /** Where the value comes from. */
  readonly source: FeatureSource;
  /** Whether larger values are generally desirable. */
  readonly direction: "positive" | "negative";
  /** Delivery priority. */
  readonly priority: FeaturePriority;
  /** Short explanation for the "why this route" panel. */
  readonly hint: string;
}

/** A raw, non-normalised summary of a generated route. */
export interface RouteStats {
  readonly distanceKm: number;
  readonly durationMin: number;
  readonly elevationGainM: number;
  readonly elevationLossM: number;
  /** Absolute steepest smoothed gradient found on the route. */
  readonly maxGradientPct: number;
  /**
   * Robust gradient used by hard constraints: the 85th percentile of 50 m
   * windows. Short ramps and stairs do not invalidate an otherwise walkable
   * route; a sustained climb does.
   */
  readonly sustainedGradientPct?: number;
  readonly pavedRatio: number;
  readonly gravelRatio: number;
  readonly groundRatio: number;
  readonly unknownRatio: number;
  readonly busyRoadKm: number;
  /** Distance travelled over geometry already used earlier, kilometres. */
  readonly repeatedKm?: number;
  /** Share of the route that repeats earlier geometry, `0..1`. */
  readonly repeatedShare?: number;
  /** Longest contiguous retraced stretch, metres. */
  readonly repeatedLongestM?: number;
  readonly stepsCount?: number;
  readonly ferryKm?: number;
  readonly privateKm?: number;
  /** OSM highway classes encountered on the route, e.g. `primary`, `track`. */
  readonly highwayClasses?: readonly string[];
}
