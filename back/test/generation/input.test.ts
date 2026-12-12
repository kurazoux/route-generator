import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, PRESETS } from "../../src/core";
import {
  buildConstraints,
  fitFeatures,
  resolveProfile,
  UNIQUE_ROAD_MAX_REPEAT_RUN_M,
} from "../../src/generation/input";

describe("resolveProfile", () => {
  it("returns the default profile without preferences", () => {
    expect(resolveProfile()).toEqual(DEFAULT_PROFILE);
  });

  it("finds a built-in preset by id", () => {
    const preset = PRESETS[0];
    if (!preset) {
      throw new Error("expected at least one preset");
    }

    expect(resolveProfile({ presetId: preset.id }).id).toBe(preset.id);
  });

  it("falls back to the default profile for unknown ids", () => {
    expect(resolveProfile({ presetId: "nope" }).id).toBe(DEFAULT_PROFILE.id);
  });

  it("applies known weight overrides and ignores unknown keys", () => {
    const profile = resolveProfile({
      presetId: "quiet-green",
      weights: { "poi.density": 2.5, "not.a.feature": 100 },
    });

    expect(profile.weights["poi.density"]).toBe(2.5);
    expect(Object.keys(profile.weights)).not.toContain("not.a.feature");
  });
});

describe("buildConstraints", () => {
  it("turns the requested distance into an inclusive range", () => {
    const constraints = buildConstraints(
      { targetKm: 20, toleranceKm: 4 },
      {},
      DEFAULT_PROFILE,
    );

    expect(constraints.distanceKm).toEqual([16, 24]);
    expect(constraints.maxGradientPct).toBe(12);
  });

  it("lets request limits win over profile defaults", () => {
    const constraints = buildConstraints(
      { targetKm: 10, toleranceKm: 2 },
      {
        maxGradientPct: 6,
        maxSteps: 0,
        allowFerry: true,
        allowPrivate: true,
      },
      DEFAULT_PROFILE,
    );

    expect(constraints.maxGradientPct).toBe(6);
    expect(constraints.maxSteps).toBe(0);
    expect(constraints.allowFerry).toBe(true);
    expect(constraints.allowPrivate).toBe(true);
  });

  it("leaves distance unrestricted for point-to-point routes", () => {
    const constraints = buildConstraints({}, {}, DEFAULT_PROFILE);

    expect(constraints.distanceKm).toBeUndefined();
  });

  it("turns a unique road request into a measurable limit", () => {
    const constraints = buildConstraints(
      { targetKm: 10, toleranceKm: 2, uniqueRoad: true },
      {},
      DEFAULT_PROFILE,
    );

    expect(constraints.maxRepeatRunM).toBe(UNIQUE_ROAD_MAX_REPEAT_RUN_M);
  });
});

describe("fitFeatures", () => {
  it("scores distance fit only when a length target exists", () => {
    const loop = fitFeatures(
      { distanceKm: 10, elevationGainM: 0 },
      { targetKm: 10, toleranceKm: 5 },
    );
    const line = fitFeatures({ distanceKm: 10, elevationGainM: 0 }, {});

    expect(loop["geo.distanceFit"]).toBe(1);
    expect(line["geo.distanceFit"]).toBeUndefined();
  });
});
