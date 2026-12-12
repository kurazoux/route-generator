import { describe, expect, it } from "vitest";
import { parseRouteRequest, type RouteRequest } from "../../src/routes/dto";
import { buildGenerationInput } from "../../src/routes/mapper";
import { UNIQUE_ROAD_MAX_REPEAT_RUN_M } from "../../src/generation/input";

const start = { lat: 44.4952, lon: 34.1663 };
const end = { lat: 44.5, lon: 34.2 };

function request(overrides: Record<string, unknown> = {}): RouteRequest {
  const parsed = parseRouteRequest({
    route: { shape: "loop", start, targetKm: 20, toleranceKm: 5 },
    activity: "bike",
    ...overrides,
  });

  if (!parsed.ok) {
    throw new Error(parsed.fields.map((field) => field.path).join("; "));
  }

  return parsed.data;
}

function loopInput(overrides: Record<string, unknown> = {}) {
  const mapped = buildGenerationInput(request(overrides));

  if (!mapped.ok) {
    throw new Error("expected a successful mapping");
  }

  if (mapped.input.shape !== "loop") {
    throw new Error("expected a loop input");
  }

  return mapped.input;
}

describe("buildGenerationInput", () => {
  it("maps the loop block into engine-agnostic input", () => {
    const input = loopInput();

    expect(input.start).toEqual(start);
    expect(input.targetKm).toBe(20);
    expect(input.toleranceKm).toBe(5);
    expect(input.uniqueRoad).toBe(false);
    expect(input.activity).toBe("bike");
    expect(input.routingProfileId).toBe("trekking");
    expect(input.constraints.distanceKm).toEqual([15, 25]);
    expect(input.variants).toBe(3);
  });

  it("uses the default profile when no preset is selected", () => {
    expect(loopInput().profile.id).toBe("default");
  });

  it("merges preset weights with inline overrides", () => {
    const input = loopInput({
      preferences: {
        presetId: "quiet-green",
        weights: { "safety.quietness": 2.5 },
      },
    });

    expect(input.profile.id).toBe("quiet-green");
    expect(input.profile.weights["safety.quietness"]).toBe(2.5);
  });

  it("reports an unknown preset instead of silently falling back", () => {
    const mapped = buildGenerationInput(
      request({ preferences: { presetId: "does-not-exist" } }),
    );

    expect(mapped).toEqual({
      ok: false,
      reason: "unknown_preset",
      presetId: "does-not-exist",
    });
  });

  it("passes limits into hard constraints", () => {
    const input = loopInput({
      limits: { maxGradientPct: 7, maxSteps: 1, allowFerry: true },
    });

    expect(input.constraints.maxGradientPct).toBe(7);
    expect(input.constraints.maxSteps).toBe(1);
    expect(input.constraints.allowFerry).toBe(true);
  });

  it("turns the unique road flag into a repetition limit", () => {
    const input = loopInput({
      route: { shape: "loop", start, targetKm: 20, uniqueRoad: true },
    });

    expect(input.uniqueRoad).toBe(true);
    expect(input.constraints.maxRepeatRunM).toBe(UNIQUE_ROAD_MAX_REPEAT_RUN_M);
  });

  it("maps a line request without a distance target", () => {
    const mapped = buildGenerationInput(
      request({ route: { shape: "line", start, end } }),
    );

    expect(mapped.ok).toBe(true);
    if (!mapped.ok) {
      throw new Error("expected a successful mapping");
    }

    expect(mapped.input.shape).toBe("line");
    if (mapped.input.shape !== "line") {
      throw new Error("expected a line input");
    }

    expect(mapped.input.start).toEqual(start);
    expect(mapped.input.end).toEqual(end);
    expect(mapped.input.constraints.distanceKm).toBeUndefined();
    expect(mapped.input.constraints.maxRepeatRunM).toBeUndefined();
  });

  it("maps a loop turnaround into the generation input", () => {
    const input = loopInput({
      route: {
        shape: "loop",
        start,
        end: { lat: 44.47, lon: 34.14 },
        targetKm: 20,
      },
    });

    expect(input.end).toEqual({ lat: 44.47, lon: 34.14 });
  });

  it("maps a line without a finish and keeps its size target", () => {
    const mapped = buildGenerationInput(
      request({ route: { shape: "line", start, targetKm: 12 } }),
    );

    expect(mapped.ok).toBe(true);
    if (!mapped.ok || mapped.input.shape !== "line") {
      throw new Error("expected a line input");
    }

    expect(mapped.input.end).toBeUndefined();
    expect(mapped.input.targetKm).toBe(12);
  });
});
