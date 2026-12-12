import { describe, expect, it } from "vitest";
import { bearingDegrees, haversineMeters } from "../../src/core";
import {
  buildGeneratedLinePlans,
  buildLinePlans,
  buildLoopPlans,
} from "../../src/generation/plans";

const start = { lat: 44.4952, lon: 34.1663 };
const end = { lat: 44.52, lon: 34.2 };

describe("buildLoopPlans", () => {
  it("clamps the number of variants into 1..5", () => {
    expect(buildLoopPlans(start, 20, 0)).toHaveLength(1);
    expect(buildLoopPlans(start, 20, 9)).toHaveLength(5);
  });

  it("tries a wider direction/config grid when the road must be unique", () => {
    const plans = buildLoopPlans(start, 20, 9, { uniqueRoad: true });

    expect(plans).toHaveLength(16);
    expect(new Set(plans.map((plan) => plan.id)).size).toBe(16);
  });

  it("closes every loop at the start and routes through three quarter points", () => {
    for (const plan of buildLoopPlans(start, 20, 3)) {
      expect(plan.kind).toBe("loop");
      expect(plan.request.shape).toBe("loop");
      expect(plan.request.from).toEqual(start);
      expect(plan.request.to).toEqual(start);
      expect(plan.request.via).toHaveLength(3);
      expect(plan.request.targetDistanceKm).toBe(20);
      expect(plan.request.profileId).toBe("trekking");
    }
  });

  it("mixes via counts when looking for a unique loop", () => {
    const plans = buildLoopPlans(start, 20, 4, { uniqueRoad: true });
    const counts = new Set(plans.map((plan) => plan.viaCount));

    expect(counts).toEqual(new Set([3, 4]));
  });

  it("keeps the same direction ring for every unique config", () => {
    const plans = buildLoopPlans(start, 20, 4, { uniqueRoad: true });
    const firstRing = plans.slice(0, 8).map((plan) => plan.index);
    const secondRing = plans.slice(8, 12).map((plan) => plan.index);

    expect(firstRing).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(secondRing).toEqual([4, 5, 6, 7]);
  });

  it("puts the far via at roughly the loop diameter", () => {
    const plan = buildLoopPlans(start, 20, 3)[0];
    const farVia = plan?.request.via[1];

    expect(farVia).toBeDefined();
    if (!farVia) {
      throw new Error("expected a via point");
    }

    // Circle radius is target / (2π · sinuosity); the far point is 2r away.
    const expectedDiameterM = 20_000 / (Math.PI * 1.45);
    expect(haversineMeters(start, farVia)).toBeCloseTo(expectedDiameterM, -2);
  });

  it("spreads loop directions evenly", () => {
    const plans = buildLoopPlans(start, 20, 4);
    const firstVia = plans[0]?.request.via[1];
    const secondVia = plans[1]?.request.via[1];

    expect(firstVia).toBeDefined();
    expect(secondVia).toBeDefined();
    if (!firstVia || !secondVia) {
      throw new Error("expected via points");
    }

    const delta =
      (bearingDegrees(start, secondVia) - bearingDegrees(start, firstVia) + 360) % 360;

    expect(delta).toBeCloseTo(90, 0);
  });

  it("scales the loop radius with the target distance", () => {
    const short = buildLoopPlans(start, 10, 1)[0]?.request.via[1];
    const long = buildLoopPlans(start, 20, 1)[0]?.request.via[1];

    expect(short).toBeDefined();
    expect(long).toBeDefined();
    if (!short || !long) {
      throw new Error("expected via points");
    }

    expect(haversineMeters(start, long) / haversineMeters(start, short)).toBeCloseTo(
      2,
      1,
    );
  });

  it("routes every loop through the requested turnaround", () => {
    for (const plan of buildLoopPlans(start, 20, 4, { turnaround: end })) {
      expect(plan.request.via).toContainEqual(end);
    }
  });

  it("turns the loop into a balloon when the turnaround is too far", () => {
    const distance = haversineMeters(start, end);

    for (const plan of buildLoopPlans(start, 5, 2, { turnaround: end })) {
      const first = plan.request.via[0];
      const last = plan.request.via[plan.request.via.length - 1];

      expect(plan.request.via).not.toContainEqual(end);
      expect(first).toBeDefined();
      expect(last).toEqual(first);
      if (!first) {
        throw new Error("expected a balloon point");
      }
      expect(haversineMeters(end, first)).toBeLessThan(distance);
    }
  });

  it("tries four turnaround shapes for every unique config", () => {
    const plans = buildLoopPlans(start, 20, 4, {
      uniqueRoad: true,
      turnaround: end,
    });

    expect(plans).toHaveLength(12);
    expect(new Set(plans.map((plan) => plan.id)).size).toBe(12);
    expect(new Set(plans.map((plan) => `${plan.side}:${plan.travel}`)).size).toBe(4);
  });
});

describe("buildLinePlans", () => {
  it("keeps both endpoints fixed", () => {
    for (const plan of buildLinePlans(start, end, 3)) {
      expect(plan.kind).toBe("line");
      expect(plan.request.shape).toBe("line");
      expect(plan.request.from).toEqual(start);
      expect(plan.request.to).toEqual(end);
    }
  });

  it("asks the engine for a direct alternative first", () => {
    const plans = buildLinePlans(start, end, 3);

    expect(plans[0]?.request.via).toEqual([]);
    expect(plans[0]?.request.alternativeIdx).toBe(0);
    expect(plans[1]?.request.alternativeIdx).toBe(1);
  });

  it("adds a sideways detour for extra variants", () => {
    const plan = buildLinePlans(start, end, 3)[2];
    const via = plan?.request.via[0];

    expect(via).toBeDefined();
    if (!via) {
      throw new Error("expected a detour point");
    }

    expect(haversineMeters(start, via)).toBeGreaterThan(haversineMeters(start, end) / 2);
  });

  it("never creates more than five line plans", () => {
    expect(buildLinePlans(start, end, 9)).toHaveLength(5);
  });
});

describe("buildGeneratedLinePlans", () => {
  it("spreads generated finishes around the start", () => {
    const plans = buildGeneratedLinePlans(start, 10, 3);

    expect(plans).toHaveLength(3);
    expect(plans.every((plan) => plan.generatedEnd === true)).toBe(true);

    for (const plan of plans) {
      expect(plan.request.shape).toBe("line");
      expect(plan.request.via).toEqual([]);
      expect(haversineMeters(start, plan.request.to)).toBeCloseTo(10_000, -2);
      expect(plan.request.to).not.toEqual(end);
    }

    const finishes = new Set(
      plans.map((plan) => `${plan.request.to.lat},${plan.request.to.lon}`),
    );
    expect(finishes.size).toBe(3);
  });

  it("uses a ten-kilometre default and caps the variant count", () => {
    const plans = buildGeneratedLinePlans(start, undefined, 9);

    expect(plans).toHaveLength(5);

    for (const plan of plans) {
      expect(haversineMeters(start, plan.request.to)).toBeCloseTo(10_000, -2);
    }
  });
});
