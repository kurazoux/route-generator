import { describe, expect, it } from "vitest";
import type { WeightProfile } from "../../src/core/profiles";
import { normalizeRating, updateWeights } from "../../src/core/preferences";

const profile: WeightProfile = {
  id: "test",
  name: "Test",
  description: "",
  weights: {
    "poi.ruins": 1,
  },
};

describe("normalizeRating", () => {
  it("maps 1..5 into 0..1", () => {
    expect(normalizeRating(1)).toBe(0);
    expect(normalizeRating(3)).toBe(0.5);
    expect(normalizeRating(5)).toBe(1);
  });

  it("clamps out-of-range ratings", () => {
    expect(normalizeRating(-10)).toBe(0);
    expect(normalizeRating(10)).toBe(1);
  });
});

describe("updateWeights", () => {
  it("raises a positive weight after a high rating", () => {
    const updated = updateWeights(
      profile,
      { "poi.ruins": 0.8 },
      5,
      // scoreRoute output in -1..1, mapped to 0..1 internally
      0,
    );

    expect(updated.weights["poi.ruins"]).toBeGreaterThan(1);
  });

  it("lowers a positive weight after a low rating", () => {
    const updated = updateWeights(profile, { "poi.ruins": 0.8 }, 1, 0);

    expect(updated.weights["poi.ruins"]).toBeLessThan(1);
  });

  it("does not mutate the original profile", () => {
    updateWeights(profile, { "poi.ruins": 0.8 }, 5, 0);
    expect(profile.weights["poi.ruins"]).toBe(1);
  });

  it("clamps weights to the configured range", () => {
    const strong: WeightProfile = {
      ...profile,
      weights: { "poi.ruins": 3 },
    };

    const updated = updateWeights(strong, { "poi.ruins": 1 }, 5, 0, { maxWeight: 3 });

    expect(updated.weights["poi.ruins"]).toBe(3);
  });

  it("ignores features that are not part of the profile", () => {
    const updated = updateWeights(profile, { "poi.ruins": 0.8, "poi.bridges": 1 }, 5, 0);

    expect(updated.weights["poi.bridges"]).toBeUndefined();
  });

  it("returns the same profile when there is no error", () => {
    // predicted 0.5 -> rating 3 -> zero error
    const updated = updateWeights(profile, { "poi.ruins": 0.8 }, 3, 0);
    expect(updated).toBe(profile);
  });
});
