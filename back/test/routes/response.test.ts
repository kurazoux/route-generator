import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE, type RouteStats } from "../../src/core";
import type { GenerationResult, RankedRoute } from "../../src/generation/types";
import { parseRouteRequest } from "../../src/routes/dto";
import { buildGenerationInput } from "../../src/routes/mapper";
import { buildRouteResponse, toMatch } from "../../src/routes/response";

const start = { lat: 44.4952, lon: 34.1663 };

function mappedInput() {
  const parsed = parseRouteRequest({
    route: { shape: "loop", start, targetKm: 10, toleranceKm: 5 },
    activity: "bike",
    output: { variants: 3 },
  });

  if (!parsed.ok) {
    throw new Error("expected a valid request");
  }

  const mapped = buildGenerationInput(parsed.data);
  if (!mapped.ok) {
    throw new Error("expected a successful mapping");
  }

  return mapped.input;
}

function lineInputWithoutEnd() {
  const parsed = parseRouteRequest({
    route: { shape: "line", start, targetKm: 10 },
    activity: "bike",
    output: { variants: 3 },
  });

  if (!parsed.ok) {
    throw new Error("expected a valid request");
  }

  const mapped = buildGenerationInput(parsed.data);
  if (!mapped.ok) {
    throw new Error("expected a successful mapping");
  }

  return mapped.input;
}

function stats(overrides: Partial<RouteStats> = {}): RouteStats {
  return {
    distanceKm: 10.234,
    durationMin: 41.4,
    elevationGainM: 120.6,
    elevationLossM: 119.2,
    maxGradientPct: 8,
    pavedRatio: 0.5,
    gravelRatio: 0.25,
    groundRatio: 0.1,
    unknownRatio: 0.15,
    busyRoadKm: 0.4,
    ...overrides,
  };
}

function rankedRoute(overrides: Partial<RouteStats> = {}): RankedRoute {
  return {
    candidate: {
      id: "loop-1",
      features: { "geo.distanceFit": 0.9 },
      stats: stats(overrides),
      wayIds: [1, 2],
      geometry: [
        [34.1663, 44.4952],
        [34.17, 44.5],
      ],
    },
    score: 0.5,
    contributions: [],
    reasons: ["Соответствие дистанции: +1.35"],
  };
}

function result(overrides: Partial<GenerationResult> = {}): GenerationResult {
  return {
    profile: DEFAULT_PROFILE,
    routes: [rankedRoute()],
    rejected: [],
    warnings: [],
    diagnostics: { engine: "demo", plans: [] },
    ...overrides,
  };
}

describe("toMatch", () => {
  it("maps the raw score range onto 0..1", () => {
    expect(toMatch(-1)).toBe(0);
    expect(toMatch(0)).toBe(0.5);
    expect(toMatch(1)).toBe(1);
  });
});

describe("buildRouteResponse", () => {
  it("builds public metadata and route summaries", () => {
    const response = buildRouteResponse(result(), mappedInput(), 123, false, "req-1");

    expect(response.meta).toEqual({
      apiVersion: "1.0",
      requestId: "req-1",
      elapsedMs: 123,
      applied: {
        activity: "bike",
        presetId: DEFAULT_PROFILE.id,
        weights: DEFAULT_PROFILE.weights,
      },
    });

    expect(response.routes).toHaveLength(1);
    expect(response.routes[0]).toMatchObject({
      id: "loop-1",
      match: 0.75,
      summary: {
        distanceKm: 10.23,
        durationMin: 41,
        ascentM: 121,
        descentM: 119,
        surface: {
          pavedShare: 0.5,
          gravelShare: 0.25,
          groundShare: 0.1,
          unknownShare: 0.15,
        },
      },
    });
    expect(response.diagnostics).toBeUndefined();
  });

  it("collects notes about rejected and failed plans", () => {
    const response = buildRouteResponse(
      result({
        rejected: [
          {
            planId: "loop-2",
            violations: [{ code: "distance", message: "Дистанция вне диапазона" }],
          },
        ],
        warnings: ["Вариант loop-3 не построен: таймаут"],
      }),
      mappedInput(),
      10,
      false,
    );

    expect(response.notes).toContain("Вариант loop-3 не построен: таймаут");
    expect(response.notes).toContain("loop-2: Дистанция вне диапазона");
    expect(response.notes).toContain("Найдено 1 из 3 вариантов.");
  });

  it("warns when most of the surface is unknown", () => {
    const response = buildRouteResponse(
      result({ routes: [rankedRoute({ unknownRatio: 0.7 })] }),
      mappedInput(),
      10,
      false,
    );

    expect(response.routes[0]?.warnings).toEqual([
      "Покрытие большей части маршрута неизвестно.",
    ]);
  });

  it("notes when a line finish was generated automatically", () => {
    const response = buildRouteResponse(result(), lineInputWithoutEnd(), 10, false);

    expect(response.notes).toContain(
      "Финиш выбран автоматически: у каждого варианта своя конечная точка.",
    );
  });

  it("includes diagnostics only when requested", () => {
    const response = buildRouteResponse(result(), mappedInput(), 10, true, "req-2");

    expect(response.diagnostics).toEqual({
      engine: "demo",
      routingProfile: "trekking",
      plans: [],
      routes: [
        {
          id: "loop-1",
          score: 0.5,
          features: { "geo.distanceFit": 0.9 },
          contributions: [],
          stats: stats(),
        },
      ],
    });
  });
});
