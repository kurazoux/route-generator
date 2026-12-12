import { describe, expect, it } from "vitest";
import { evaluateRules, pickBestOutcomes } from "../../src/enrichment/engine";
import { surfaceRule } from "../../src/enrichment/surface";

const base = {
  wayId: 1,
  tags: {},
  context: {},
} as const;

describe("surfaceRule", () => {
  it("infers asphalt for a primary road", () => {
    const rule = surfaceRule;
    const prediction = rule.evaluate({
      ...base,
      tags: { highway: "primary" },
    });

    expect(prediction?.value).toBe("asphalt");
    expect(prediction?.confidence).toBeGreaterThan(0.5);
  });

  it("infers ground for a forest track", () => {
    const prediction = surfaceRule.evaluate({
      ...base,
      tags: { highway: "track" },
      context: { landuse: "forest" },
    });

    expect(prediction?.value).toBe("ground");
  });

  it("infers asphalt for grade1 tracks", () => {
    const prediction = surfaceRule.evaluate({
      ...base,
      tags: { highway: "track", tracktype: "grade1" },
    });

    expect(prediction?.value).toBe("asphalt");
  });

  it("returns null when it cannot predict", () => {
    const prediction = surfaceRule.evaluate({
      ...base,
      tags: { highway: "service" },
    });

    expect(prediction).toBeNull();
  });
});

describe("evaluateRules", () => {
  it("attaches full provenance to every outcome", () => {
    const outcomes = evaluateRules({ ...base, tags: { highway: "primary" } }, [
      surfaceRule,
    ]);

    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]).toMatchObject({
      wayId: 1,
      attribute: "surface",
      ruleId: "surface.contextual",
      ruleVersion: "2026.12.1",
    });
  });
});

describe("pickBestOutcomes", () => {
  it("keeps the most confident outcome per way and attribute", () => {
    const outcomes = evaluateRules({ ...base, tags: { highway: "primary" } }, [
      surfaceRule,
    ]);

    const best = pickBestOutcomes([
      ...outcomes,
      {
        wayId: 1,
        attribute: "surface",
        ruleId: "other",
        ruleVersion: "1",
        value: "gravel",
        confidence: 0.2,
        reason: "test",
      },
    ]);

    expect(best).toHaveLength(1);
    expect(best[0]?.value).toBe("asphalt");
  });
});
