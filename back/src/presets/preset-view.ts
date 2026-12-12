import type { FeatureId, WeightProfile } from "../core";

/** One weight in a preset. Labels live in `GET /features`. */
export interface PresetParameter {
  readonly feature: FeatureId;
  /** Positive values reward the feature, negative values penalise it. */
  readonly weight: number;
}

/** A preset as exposed by `GET /presets`. */
export interface PresetView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Share of results reserved for exploration, `0..1`. */
  readonly exploration: number;
  /** Weights sorted by absolute impact, strongest first. */
  readonly parameters: readonly PresetParameter[];
}

/** Response of `GET /presets`. */
export interface PresetsResponse {
  /** Built-in named presets. */
  readonly presets: readonly PresetView[];
  /** Balanced fallback used when no preset is selected. */
  readonly default: PresetView;
}

/**
 * Convert an internal weight profile into a view model.
 *
 * The public shape intentionally keeps only `feature` and `weight`: labels and
 * hints are served by `GET /features`, so copy is not duplicated across two
 * endpoints.
 */
export function describePreset(profile: WeightProfile): PresetView {
  const parameters = (Object.entries(profile.weights) as [FeatureId, number][])
    .filter(([, weight]) => Number.isFinite(weight))
    .map(([feature, weight]) => ({ feature, weight }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

  return {
    id: profile.id,
    name: profile.name,
    description: profile.description,
    exploration: profile.exploration ?? 0,
    parameters,
  };
}
