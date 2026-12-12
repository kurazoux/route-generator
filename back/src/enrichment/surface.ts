import type { EnrichmentRule, EnrichmentInput, RulePrediction } from "./types";

/**
 * Contextual surface inference.
 *
 * OSM often lacks `surface`. We infer it from highway class, track type,
 * surrounding land use and proximity to water. Every prediction carries a
 * confidence that must be calibrated against a labelled sample.
 *
 * This rule is intentionally conservative: when context is ambiguous it returns
 * `null` instead of guessing.
 */
export const surfaceRule: EnrichmentRule = {
  id: "surface.contextual",
  version: "2026.12.1",
  attribute: "surface",

  evaluate(input: EnrichmentInput): RulePrediction | null {
    const { tags, context } = input;
    const highway = tags.highway;

    if (!highway) {
      return null;
    }

    if (highway === "primary" || highway === "secondary" || highway === "tertiary") {
      return {
        value: "asphalt",
        confidence: 0.85,
        reason: "Класс дороги обычно имеет твёрдое покрытие.",
      };
    }

    if (highway === "residential") {
      const density = context.settlementDensity ?? 0;
      if (density >= 0.5) {
        return {
          value: "asphalt",
          confidence: 0.8,
          reason: "Жилая улица в плотной застройке.",
        };
      }
    }

    if (highway === "track") {
      if (tags.tracktype === "grade1") {
        return {
          value: "asphalt",
          confidence: 0.65,
          reason: "Track grade1 обычно имеет твёрдое покрытие.",
        };
      }

      if (context.landuse === "forest") {
        return {
          value: "ground",
          confidence: 0.75,
          reason: "Лесная дорога, скорее всего грунт.",
        };
      }

      if ((context.distanceToWaterM ?? Number.POSITIVE_INFINITY) < 50) {
        return {
          value: "ground",
          confidence: 0.6,
          reason: "Track рядом с водой часто размокает.",
        };
      }
    }

    if (highway === "path") {
      return {
        value: "ground",
        confidence: 0.7,
        reason: "Тропа обычно без твёрдого покрытия.",
      };
    }

    return null;
  },
};
