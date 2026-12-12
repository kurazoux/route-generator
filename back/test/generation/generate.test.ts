import { describe, expect, it } from "vitest";
import { getProfileById, haversineMeters } from "../../src/core";
import { generateRoutes } from "../../src/generation/generate";
import { createDemoEvaluator, createDemoRouter } from "../../src/routing/demo";
import { end, input, lineInput, start } from "./fixtures";

describe("generateRoutes", () => {
  const dependencies = {
    router: createDemoRouter(),
    evaluator: createDemoEvaluator(),
  };

  it("returns ranked routes within the requested variant count", async () => {
    const result = await generateRoutes(input({ variants: 3 }), dependencies);

    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.routes.length).toBeLessThanOrEqual(3);
    expect(result.rejected).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("scores every route and explains the top features", async () => {
    const result = await generateRoutes(input(), dependencies);

    for (const route of result.routes) {
      expect(route.score).toBeGreaterThanOrEqual(-1);
      expect(route.score).toBeLessThanOrEqual(1);
      expect(route.contributions.length).toBeGreaterThan(0);
      expect(route.reasons.length).toBeGreaterThan(0);
    }
  });

  it("does not cite features the engine did not measure", async () => {
    const result = await generateRoutes(input(), dependencies);

    for (const route of result.routes) {
      for (const reason of route.reasons) {
        expect(reason).not.toContain("Плотность объектов");
        expect(reason).not.toContain("Близость воды");
        expect(reason).not.toContain("Доля зелени");
      }
    }
  });

  it("names missing data when a profile has nothing measured to explain", async () => {
    const photoWalk = getProfileById("photo-walk");
    if (!photoWalk) {
      throw new Error("expected the photo-walk preset");
    }

    const result = await generateRoutes(input({ profile: photoWalk }), dependencies);

    expect(result.routes.length).toBeGreaterThan(0);

    for (const route of result.routes) {
      expect(route.reasons[0]).toContain("Оценка условная");
    }
  });

  it("keeps geometry closed for every loop", async () => {
    const result = await generateRoutes(input(), dependencies);

    for (const route of result.routes) {
      const first = route.candidate.geometry[0];
      const last = route.candidate.geometry[route.candidate.geometry.length - 1];

      expect(first).toBeDefined();
      expect(last).toEqual(first);
    }
  });

  it("measures how much of the route repeats itself", async () => {
    const result = await generateRoutes(input(), dependencies);

    for (const route of result.routes) {
      expect(route.candidate.stats.repeatedShare).toBeDefined();
      expect(route.candidate.stats.repeatedShare).toBeGreaterThanOrEqual(0);
      expect(route.candidate.stats.repeatedShare).toBeLessThanOrEqual(1);
    }
  });

  it("keeps unique-road loops that never retrace themselves", async () => {
    const result = await generateRoutes(input({ uniqueRoad: true }), dependencies);

    expect(result.routes.length).toBeGreaterThan(0);

    for (const route of result.routes) {
      expect(route.candidate.stats.repeatedLongestM).toBeDefined();
      expect(route.candidate.stats.repeatedLongestM ?? 0).toBeLessThanOrEqual(200);
    }
  });

  it("builds a loop when a turnaround is requested", async () => {
    const result = await generateRoutes(input({ targetKm: 20, end }), dependencies);

    expect(result.routes.length).toBeGreaterThan(0);

    for (const route of result.routes) {
      const geometry = route.candidate.geometry;
      expect(geometry[0]).toEqual(geometry[geometry.length - 1]);
    }
  });

  it("rejects plans that break the distance constraint", async () => {
    const result = await generateRoutes(
      input({ targetKm: 10, toleranceKm: 0.001 }),
      dependencies,
    );

    expect(result.routes).toEqual([]);
    expect(result.rejected.length).toBeGreaterThan(0);
    expect(result.rejected[0]?.violations[0]?.code).toBe("distance");
  });

  it("builds point-to-point routes between the requested ends", async () => {
    const result = await generateRoutes(lineInput(), dependencies);

    expect(result.routes.length).toBeGreaterThan(0);

    for (const route of result.routes) {
      const geometry = route.candidate.geometry;
      const first = geometry[0];
      const last = geometry[geometry.length - 1];

      expect(first?.[0]).toBeCloseTo(start.lon, 5);
      expect(first?.[1]).toBeCloseTo(start.lat, 5);
      expect(last?.[0]).toBeCloseTo(end.lon, 5);
      expect(last?.[1]).toBeCloseTo(end.lat, 5);
    }
  });

  it("leaves distance fit unknown for point-to-point routes", async () => {
    const result = await generateRoutes(lineInput(), dependencies);

    for (const route of result.routes) {
      expect(route.candidate.features["geo.distanceFit"]).toBeUndefined();
    }
  });

  it("generates a finish when a line has no end", async () => {
    const result = await generateRoutes(
      lineInput({ end: undefined, targetKm: 10 }),
      dependencies,
    );

    expect(result.routes.length).toBeGreaterThan(0);

    for (const route of result.routes) {
      const geometry = route.candidate.geometry;
      const first = geometry[0];
      const last = geometry[geometry.length - 1];

      expect(first?.[0]).toBeCloseTo(start.lon, 5);
      expect(first?.[1]).toBeCloseTo(start.lat, 5);
      expect(last).toBeDefined();
      if (!last) {
        throw new Error("expected a finish");
      }

      const finish = { lat: last[1], lon: last[0] };
      expect(haversineMeters(start, finish)).toBeGreaterThan(8_000);
      expect(haversineMeters(start, finish)).toBeLessThan(12_000);
    }
  });
});
