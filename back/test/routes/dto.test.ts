import { describe, expect, it } from "vitest";
import { parseRouteRequest, RouteRequestSchema } from "../../src/routes/dto";

const start = { lat: 44.4952, lon: 34.1663 };

describe("RouteRequestSchema", () => {
  it("applies documented defaults", () => {
    const parsed = RouteRequestSchema.parse({
      route: { shape: "loop", start, targetKm: 20 },
      activity: "bike",
    });

    if (parsed.route.shape !== "loop") {
      throw new Error("expected a loop request");
    }

    expect(parsed.route.toleranceKm).toBe(5);
    expect(parsed.route.uniqueRoad).toBe(false);
    expect(parsed.output.variants).toBe(3);
    expect(parsed.output.diagnostics).toBe(false);
    expect(parsed.limits).toBeUndefined();
    expect(parsed.preferences).toBeUndefined();
  });

  it("rejects out-of-range coordinates", () => {
    const result = RouteRequestSchema.safeParse({
      route: { shape: "loop", start: { lat: 999, lon: 0 }, targetKm: 20 },
      activity: "walk",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a non-positive target distance", () => {
    const result = RouteRequestSchema.safeParse({
      route: { shape: "loop", start, targetKm: 0 },
      activity: "walk",
    });

    expect(result.success).toBe(false);
  });

  it("rejects unknown activities and unknown top-level keys", () => {
    const unknownActivity = RouteRequestSchema.safeParse({
      route: { shape: "loop", start, targetKm: 20 },
      activity: "swim",
    });
    const unknownKey = RouteRequestSchema.safeParse({
      route: { shape: "loop", start, targetKm: 20 },
      activity: "walk",
      avoid: ["primary"],
    });

    expect(unknownActivity.success).toBe(false);
    expect(unknownKey.success).toBe(false);
  });

  it("accepts a line request without a distance", () => {
    const result = parseRouteRequest({
      route: { shape: "line", start, end: { lat: 44.5, lon: 34.2 } },
      activity: "walk",
    });

    expect(result.ok).toBe(true);
  });

  it("accepts an optional turnaround on a loop", () => {
    const result = parseRouteRequest({
      route: {
        shape: "loop",
        start,
        end: { lat: 44.47, lon: 34.14 },
        targetKm: 20,
      },
      activity: "bike",
    });

    expect(result.ok).toBe(true);
  });

  it("accepts a line without a finish and with a generated-finish distance", () => {
    const result = parseRouteRequest({
      route: { shape: "line", start, targetKm: 10 },
      activity: "bike",
    });

    expect(result.ok).toBe(true);
  });

  it("rejects a non-positive generated-finish distance", () => {
    const result = RouteRequestSchema.safeParse({
      route: { shape: "line", start, targetKm: 0 },
      activity: "bike",
    });

    expect(result.success).toBe(false);
  });

  it("rejects loop-only fields on a line request", () => {
    const result = RouteRequestSchema.safeParse({
      route: {
        shape: "line",
        start,
        end: { lat: 44.5, lon: 34.2 },
        uniqueRoad: true,
      },
      activity: "walk",
    });

    expect(result.success).toBe(false);
  });

  it("addresses unknown weight keys by path", () => {
    const result = parseRouteRequest({
      route: { shape: "loop", start, targetKm: 20 },
      activity: "walk",
      preferences: { weights: { "poi.foo": 1 } },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fields).toEqual([
        {
          path: 'preferences.weights["poi.foo"]',
          message: "неизвестная характеристика: poi.foo",
        },
      ]);
    }
  });

  it("accepts a full request", () => {
    const result = parseRouteRequest({
      route: {
        shape: "loop",
        start,
        targetKm: 25,
        toleranceKm: 5,
      },
      activity: "bike",
      limits: {
        maxGradientPct: 10,
        maxSteps: 0,
        allowFerry: false,
        allowPrivate: false,
      },
      preferences: {
        presetId: "abandoned-bridges",
        weights: { "poi.ruins": 2.5 },
      },
      output: { variants: 4, diagnostics: true },
    });

    expect(result.ok).toBe(true);
  });
});
