import { describe, expect, it } from "vitest";
import { FEATURE_META } from "../../src/core";
import { describeFeatures } from "../../src/features/feature-view";

describe("describeFeatures", () => {
  it("returns every registered feature exactly once", () => {
    const features = describeFeatures();

    expect(features).toHaveLength(Object.keys(FEATURE_META).length);
    expect(new Set(features.map((feature) => feature.id)).size).toBe(features.length);
  });

  it("keeps the registry sorted by id", () => {
    const ids = describeFeatures().map((feature) => feature.id);
    const sorted = [...ids].sort((a, b) => a.localeCompare(b));

    expect(ids).toEqual(sorted);
  });

  it("exposes labels, hints and groups for every feature", () => {
    for (const feature of describeFeatures()) {
      expect(feature.label.length).toBeGreaterThan(0);
      expect(feature.hint.length).toBeGreaterThan(0);
      expect(feature.group.length).toBeGreaterThan(0);
      expect(Object.keys(feature).sort()).toEqual(["group", "hint", "id", "label"]);
    }
  });
});
