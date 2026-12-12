/**
 * Minimal structural types for the BRouter GeoJSON response.
 *
 * BRouter returns a `FeatureCollection` with one `LineString` feature. Its
 * `properties.messages` array is the interesting part: a header row followed by
 * one row per tag-homogeneous segment.
 */

/** A raw GeoJSON position as returned by BRouter: `[lon, lat, elevation?]`. */
export type BrouterPosition = readonly number[];

/** One GeoJSON feature. */
export interface BrouterFeature {
  readonly type?: string;
  readonly geometry?: {
    readonly type?: string;
    readonly coordinates?: readonly BrouterPosition[];
  };
  readonly properties?: Readonly<Record<string, unknown>>;
}

/** Top-level BRouter response. `features` is validated by the client. */
export interface BrouterFeatureCollection {
  readonly type?: string;
  readonly features: readonly BrouterFeature[];
  readonly error?: unknown;
}

/**
 * Runtime guard for an untrusted BRouter payload.
 *
 * Only the envelope is checked here; the feature itself is validated while
 * parsing, so a malformed route becomes a normal generation warning.
 */
export function isBrouterFeatureCollection(
  value: unknown,
): value is BrouterFeatureCollection {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return Array.isArray((value as { features?: unknown }).features);
}
