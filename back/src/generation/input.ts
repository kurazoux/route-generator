import {
  clamp01,
  DEFAULT_PROFILE,
  getProfileById,
  isFeatureId,
  type FeatureId,
  type FeatureVector,
  type RouteConstraints,
  type WeightProfile,
} from "../core";

/**
 * Safety default for the steepest sustained gradient.
 *
 * The public contract makes the limit optional; 12% keeps the previous
 * behaviour and still allows the client to override it up to 40%.
 */
const DEFAULT_MAX_GRADIENT_PCT = 12;

/**
 * Longest repeated stretch a "unique road" loop may contain, metres.
 *
 * Overlaps at intersections are only a few metres. Two hundred metres is long
 * enough to absorb a short access road or a crossing, and short enough that any
 * real retracing of a street is rejected.
 */
export const UNIQUE_ROAD_MAX_REPEAT_RUN_M = 200;

/** Soft preferences: a preset plus optional per-feature overrides. */
export interface PreferenceInput {
  readonly presetId?: string;
  readonly weights?: Readonly<Record<string, number>>;
}

/** Hard limits from the public contract. */
export interface LimitInput {
  readonly maxGradientPct?: number;
  readonly maxSteps?: number;
  readonly allowFerry?: boolean;
  readonly allowPrivate?: boolean;
}

/** Request targets used by constraints and "fit" features. */
export interface RequestTargets {
  /** Desired loop length; absent for point-to-point routes. */
  readonly targetKm?: number;
  /** Allowed deviation from `targetKm`; absent for point-to-point routes. */
  readonly toleranceKm?: number;
  /** Reject loops that retrace their own geometry. */
  readonly uniqueRoad?: boolean;
}

/** Request targets used by "fit" features. */
export type FitTargets = RequestTargets & {
  readonly targetGainM?: number;
};

/**
 * Resolve the weight profile for a request.
 *
 * An explicit `presetId` wins; inline `weights` override individual features.
 * Unknown feature keys are ignored here as a safety net: the HTTP boundary
 * rejects them with a 400 before this function is reached.
 */
export function resolveProfile(preferences?: PreferenceInput): WeightProfile {
  const base =
    (preferences?.presetId ? getProfileById(preferences.presetId) : undefined) ??
    DEFAULT_PROFILE;

  const known: Partial<Record<FeatureId, number>> = {};
  for (const [key, value] of Object.entries(preferences?.weights ?? {})) {
    if (isFeatureId(key)) {
      known[key] = value;
    }
  }

  if (Object.keys(known).length === 0) {
    return base;
  }

  return { ...base, weights: { ...base.weights, ...known } };
}

/**
 * Build hard constraints from the request targets and limits.
 *
 * Request limits win over constraints bundled with the profile: an explicit
 * user choice is more specific than a preset default. Point-to-point routes
 * have no distance target, so `distanceKm` stays absent and the engine decides
 * the length.
 */
export function buildConstraints(
  targets: RequestTargets,
  limits: LimitInput,
  profile: WeightProfile,
): RouteConstraints {
  const distanceKm =
    targets.targetKm !== undefined && targets.toleranceKm !== undefined
      ? ([
          Math.max(0, targets.targetKm - targets.toleranceKm),
          targets.targetKm + targets.toleranceKm,
        ] as const)
      : undefined;

  return {
    ...profile.constraints,
    ...(distanceKm ? { distanceKm } : {}),
    maxGradientPct:
      limits.maxGradientPct ??
      profile.constraints?.maxGradientPct ??
      DEFAULT_MAX_GRADIENT_PCT,
    maxSteps: limits.maxSteps ?? profile.constraints?.maxSteps,
    allowFerry: limits.allowFerry ?? profile.constraints?.allowFerry,
    allowPrivate: limits.allowPrivate ?? profile.constraints?.allowPrivate,
    ...(targets.uniqueRoad ? { maxRepeatRunM: UNIQUE_ROAD_MAX_REPEAT_RUN_M } : {}),
  };
}

/**
 * Features computed from raw statistics plus the request targets.
 *
 * These are "fit" features: they measure how well a route matches the request,
 * not an intrinsic property of the route. Keeping them here keeps the engine
 * adapters free of request-dependent logic. Without a length target (a
 * point-to-point route) distance fit stays unknown instead of becoming zero.
 */
export function fitFeatures(
  stats: { distanceKm: number; elevationGainM: number },
  targets: FitTargets,
): FeatureVector {
  const features: FeatureVector = {};

  if (targets.targetKm !== undefined && targets.toleranceKm !== undefined) {
    const tolerance = Math.max(targets.toleranceKm, 0.001);
    features["geo.distanceFit"] = clamp01(
      1 - Math.abs(stats.distanceKm - targets.targetKm) / tolerance,
    );
  }

  if (targets.targetGainM !== undefined) {
    const scale = Math.max(targets.targetGainM * 0.5, 100);
    features["geo.elevationFit"] = clamp01(
      1 - Math.abs(stats.elevationGainM - targets.targetGainM) / scale,
    );
  }

  return features;
}
