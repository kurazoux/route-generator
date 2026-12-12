import { describe, expect, it } from "vitest";
import { checkConstraints, satisfiesConstraints } from "../../src/core/constraints";
import { makeStats } from "./fixtures";

describe("checkConstraints", () => {
  it("accepts a route with no constraints", () => {
    expect(checkConstraints(makeStats())).toEqual([]);
  });

  it("rejects a distance outside the range", () => {
    const violations = checkConstraints(makeStats({ distanceKm: 40 }), {
      distanceKm: [10, 30],
    });

    expect(violations.map((item) => item.code)).toContain("distance");
  });

  it("rejects a gradient above the maximum", () => {
    const violations = checkConstraints(makeStats({ maxGradientPct: 15 }), {
      maxGradientPct: 12,
    });

    expect(violations.map((item) => item.code)).toContain("gradient");
  });

  it("prefers the sustained gradient over a single steep spike", () => {
    const violations = checkConstraints(
      makeStats({ maxGradientPct: 30, sustainedGradientPct: 9 }),
      { maxGradientPct: 12 },
    );

    expect(violations).toEqual([]);
  });

  it("rejects a sustained gradient above the maximum", () => {
    const violations = checkConstraints(
      makeStats({ maxGradientPct: 30, sustainedGradientPct: 15 }),
      { maxGradientPct: 12 },
    );

    expect(violations.map((item) => item.code)).toContain("gradient");
  });

  it("rejects avoided highway classes", () => {
    const violations = checkConstraints(
      makeStats({ highwayClasses: ["primary", "track"] }),
      { avoidHighwayClasses: ["primary"] },
    );

    expect(violations.map((item) => item.code)).toContain("avoided_class");
  });

  it("rejects private access by default", () => {
    const violations = checkConstraints(makeStats({ privateKm: 0.5 }));
    expect(violations.map((item) => item.code)).toContain("private_access");
  });

  it("allows private access when explicitly enabled", () => {
    const violations = checkConstraints(makeStats({ privateKm: 0.5 }), {
      allowPrivate: true,
    });

    expect(violations).toEqual([]);
  });

  it("rejects ferries by default", () => {
    const violations = checkConstraints(makeStats({ ferryKm: 1 }));
    expect(violations.map((item) => item.code)).toContain("ferry");
  });

  it("rejects a route with a long retraced stretch", () => {
    const violations = checkConstraints(makeStats({ repeatedLongestM: 640 }), {
      maxRepeatRunM: 200,
    });

    expect(violations.map((item) => item.code)).toContain("repeated_geometry");
  });

  it("keeps short overlaps and the repetition check off by default", () => {
    expect(checkConstraints(makeStats({ repeatedLongestM: 40 }))).toEqual([]);
  });

  it("does not reject when repetition has not been measured", () => {
    expect(checkConstraints(makeStats(), { maxRepeatRunM: 200 })).toEqual([]);
  });

  it("exposes a boolean convenience wrapper", () => {
    expect(satisfiesConstraints(makeStats(), { distanceKm: [10, 30] })).toBe(true);
    expect(
      satisfiesConstraints(makeStats({ distanceKm: 40 }), { distanceKm: [10, 30] }),
    ).toBe(false);
  });
});
