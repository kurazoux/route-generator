import type { FeatureId } from "./features";
import type { RouteConstraints } from "./constraints";

/**
 * A personal weighting of route features.
 *
 * `weights` maps a feature to its importance. Positive values reward the
 * feature, negative values penalise it. Profiles are data: a new "vibe" is a
 * new profile, not new code.
 */
export interface WeightProfile {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly weights: Partial<Record<FeatureId, number>>;
  /** Optional hard constraints bundled with the profile. */
  readonly constraints?: RouteConstraints;
  /** Share of the result set reserved for "outside your taste" routes (0..1). */
  readonly exploration?: number;
}

/** Balanced fallback profile used when the user has expressed no preferences. */
export const DEFAULT_PROFILE: WeightProfile = {
  id: "default",
  name: "Сбалансированный",
  description: "Разумный старт: интересно, но без крайностей.",
  weights: {
    "geo.distanceFit": 1.5,
    "geo.elevationFit": 1.0,
    "geo.sinuosity": 0.6,
    "surface.pavedRatio": 0.5,
    "safety.busyRoadRatio": -1.2,
    "poi.density": 1.2,
    "poi.diversity": 0.8,
    "env.greenRatio": 0.6,
    "data.minConfidence": 0.5,
    "weather.rainExposure": -0.5,
  },
  exploration: 0.2,
};

/**
 * Built-in presets.
 *
 * Presets are starting points, not categories. Any of them can be overridden
 * by the user or by the AI interpreter.
 */
export const PRESETS: readonly WeightProfile[] = [
  {
    id: "abandoned-bridges",
    name: "Заброшки и мосты",
    description: "Фактурные и забытые места, минимум машин.",
    weights: {
      "poi.ruins": 2.0,
      "poi.bridges": 1.5,
      "poi.curatedHits": 1.2,
      "poi.density": 1.0,
      "safety.busyRoadRatio": -1.5,
      "surface.groundRatio": 0.5,
      "data.minConfidence": 0.5,
    },
    exploration: 0.3,
  },
  {
    id: "serpentines",
    name: "Серпантины",
    description: "Рельеф, извилистые дороги и виды.",
    weights: {
      "geo.elevationFit": 1.2,
      "geo.elevationIntensity": 1.5,
      "geo.sinuosity": 1.2,
      "poi.viewpoints": 1.0,
      "safety.busyRoadRatio": -1.2,
    },
    exploration: 0.2,
  },
  {
    id: "photo-walk",
    name: "Фотопрогулка",
    description: "Много фактуры на коротком отрезке.",
    weights: {
      "poi.density": 1.5,
      "poi.diversity": 1.2,
      "poi.viewpoints": 1.0,
      "poi.art": 1.0,
      "poi.curatedHits": 1.0,
      "weather.rainExposure": -0.8,
    },
    exploration: 0.3,
  },
  {
    id: "along-water",
    name: "Вдоль воды",
    description: "Море, реки, озёра и набережные.",
    weights: {
      "env.waterProximity": 1.8,
      "env.coastalRatio": 1.5,
      "poi.viewpoints": 0.8,
      "safety.busyRoadRatio": -1.0,
    },
    exploration: 0.2,
  },
  {
    id: "quiet-green",
    name: "Тихое зелёное",
    description: "Парки, лес и минимум людей.",
    weights: {
      "safety.quietness": 1.8,
      "env.greenRatio": 1.5,
      "safety.busyRoadRatio": -1.8,
      "poi.anti": -0.8,
      "data.minConfidence": 0.5,
    },
    exploration: 0.2,
  },
];

/** Look up a profile by id, honoring the default profile. */
export function getProfileById(id: string): WeightProfile | undefined {
  if (id === DEFAULT_PROFILE.id) {
    return DEFAULT_PROFILE;
  }
  return PRESETS.find((profile) => profile.id === id);
}
