import type { FeatureId, FeatureVector } from "./features";
import { FEATURE_META } from "./features";
import type { WeightProfile } from "./profiles";
import { clamp } from "./utils";

/** Options for scoring. */
export interface ScoreOptions {
  /**
   * Value used for features with no known value.
   *
   * `unknown` must not be treated as zero: a missing surface does not mean
   * "no asphalt". A neutral `0.5` avoids biasing the score in either direction.
   */
  readonly neutralValue?: number;
}

/** Per-feature contribution to the final score, used by the "why this route" UI. */
export interface ScoreContribution {
  readonly feature: FeatureId;
  readonly label: string;
  readonly weight: number;
  readonly value: number;
  /** `weight * value`. */
  readonly contribution: number;
}

/**
 * Compute the weighted contribution of every feature in a profile.
 *
 * Unknown features fall back to `neutralValue`. Zero weights are skipped.
 */
export function scoreContributions(
  features: FeatureVector,
  profile: WeightProfile,
  options: ScoreOptions = {},
): readonly ScoreContribution[] {
  const neutral = clamp(options.neutralValue ?? 0.5, 0, 1);
  const contributions: ScoreContribution[] = [];

  for (const feature of Object.keys(profile.weights) as FeatureId[]) {
    const weight = profile.weights[feature];
    if (weight === undefined || weight === 0) {
      continue;
    }

    const value = features[feature] ?? neutral;

    contributions.push({
      feature,
      label: FEATURE_META[feature].label,
      weight,
      value,
      contribution: weight * value,
    });
  }

  return contributions;
}

/**
 * Score a route against a profile.
 *
 * Returns a normalised value in `-1..1`. Normalisation by the sum of absolute
 * weights keeps scores comparable across profiles with different magnitudes.
 */
export function scoreRoute(
  features: FeatureVector,
  profile: WeightProfile,
  options: ScoreOptions = {},
): number {
  const contributions = scoreContributions(features, profile, options);

  let weightedSum = 0;
  let absoluteWeight = 0;

  for (const item of contributions) {
    weightedSum += item.contribution;
    absoluteWeight += Math.abs(item.weight);
  }

  if (absoluteWeight === 0) {
    return 0;
  }

  return clamp(weightedSum / absoluteWeight, -1, 1);
}

/**
 * Return the most influential contributions, largest absolute impact first.
 * Used to generate a human-readable explanation of a recommendation.
 */
export function topContributions(
  contributions: readonly ScoreContribution[],
  limit = 3,
): readonly ScoreContribution[] {
  return [...contributions]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, Math.max(0, limit));
}
