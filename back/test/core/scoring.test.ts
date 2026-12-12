import { describe, expect, it } from "vitest";
import type { FeatureVector } from "../../src/core/features";
import type { WeightProfile } from "../../src/core/profiles";
import { scoreContributions, scoreRoute, topContributions } from "../../src/core/scoring";

const profile: WeightProfile = {
  id: "test",
  name: "Test",
  description: "",
  weights: {
    "poi.ruins": 1,
    "safety.busyRoadRatio": -1,
  },
};

describe("scoreRoute", () => {
  it("returns zero for an empty profile", () => {
    const empty: WeightProfile = {
      id: "empty",
      name: "Empty",
      description: "",
      weights: {},
    };

    expect(scoreRoute({ "poi.ruins": 1 }, empty)).toBe(0);
  });

  it("balances positive and negative features to zero", () => {
    const features: FeatureVector = {
      "poi.ruins": 1,
      "safety.busyRoadRatio": 1,
    };

    expect(scoreRoute(features, profile)).toBe(0);
  });

  it("rewards a high ruins value with no busy roads", () => {
    const features: FeatureVector = {
      "poi.ruins": 1,
      "safety.busyRoadRatio": 0,
    };

    expect(scoreRoute(features, profile)).toBeCloseTo(0.5);
  });

  it("uses a neutral value for unknown features", () => {
    const ruinsOnly: WeightProfile = {
      id: "ruins",
      name: "Ruins",
      description: "",
      weights: { "poi.ruins": 1 },
    };

    expect(scoreRoute({}, ruinsOnly)).toBe(0.5);
    expect(scoreRoute({}, ruinsOnly, { neutralValue: 0 })).toBe(0);
    expect(scoreRoute({}, ruinsOnly, { neutralValue: 1 })).toBe(1);
  });

  it("stays within -1..1", () => {
    const score = scoreRoute({ "poi.ruins": 1, "safety.busyRoadRatio": 0 }, profile);

    expect(score).toBeGreaterThanOrEqual(-1);
    expect(score).toBeLessThanOrEqual(1);
  });
});

describe("scoreContributions", () => {
  it("skips zero weights and reports each contribution", () => {
    const contributions = scoreContributions(
      { "poi.ruins": 0.8, "safety.busyRoadRatio": 0.2 },
      profile,
    );

    expect(contributions).toHaveLength(2);
    const ruins = contributions.find((item) => item.feature === "poi.ruins");
    expect(ruins?.contribution).toBeCloseTo(0.8);
  });

  it("returns the most impactful contributions first", () => {
    const contributions = scoreContributions(
      { "poi.ruins": 0.2, "safety.busyRoadRatio": 0.9 },
      profile,
    );

    const top = topContributions(contributions, 1);
    expect(top).toHaveLength(1);
    expect(top[0]?.feature).toBe("safety.busyRoadRatio");
  });
});
