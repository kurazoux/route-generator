import type { FeatureId, FeatureVector } from "./features";
import type { WeightProfile } from "./profiles";
import { clamp } from "./utils";

/** Tuning knobs for preference learning. */
export interface UpdateWeightsOptions {
  /** Step size of a single update. Defaults to `0.1`. */
  readonly learningRate?: number;
  /** Lower bound for a weight. Defaults to `-3`. */
  readonly minWeight?: number;
  /** Upper bound for a weight. Defaults to `3`. */
  readonly maxWeight?: number;
}

/** Convert a 1..5 rating into the canonical `0..1` target. */
export function normalizeRating(rating: number): number {
  return clamp((rating - 1) / 4, 0, 1);
}

/**
 * Update a profile from a single user rating.
 *
 * The update is intentionally simple and explainable:
 *
 * ```
 * w += learningRate * (target - predicted) * featureValue
 * ```
 *
 * Only features already present in the profile are updated, so the user's
 * expressed taste defines the learning space. Returns a new immutable profile.
 *
 * @param predictedScore Output of `scoreRoute`, in `-1..1`.
 */
export function updateWeights(
  profile: WeightProfile,
  features: FeatureVector,
  rating: number,
  predictedScore: number,
  options: UpdateWeightsOptions = {},
): WeightProfile {
  const learningRate = options.learningRate ?? 0.1;
  const minWeight = options.minWeight ?? -3;
  const maxWeight = options.maxWeight ?? 3;

  const target = normalizeRating(rating);
  const predicted = clamp((predictedScore + 1) / 2, 0, 1);
  const error = target - predicted;

  if (error === 0) {
    return profile;
  }

  const nextWeights: Partial<Record<FeatureId, number>> = {
    ...profile.weights,
  };

  for (const feature of Object.keys(profile.weights) as FeatureId[]) {
    const current = profile.weights[feature];
    const value = features[feature];

    if (current === undefined || value === undefined) {
      continue;
    }

    nextWeights[feature] = clamp(
      current + learningRate * error * value,
      minWeight,
      maxWeight,
    );
  }

  return { ...profile, weights: nextWeights };
}
