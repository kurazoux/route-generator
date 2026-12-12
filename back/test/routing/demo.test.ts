import { describe, expect, it } from "vitest";
import { haversineMeters } from "../../src/core";
import {
  buildDemoLine,
  buildDemoLoop,
  createDemoEvaluator,
  createDemoRouter,
} from "../../src/routing/demo";
import type { RouteLegRequest } from "../../src/generation/types";

const start = { lat: 44.4952, lon: 34.1663 };
const end = { lat: 44.52, lon: 34.2 };

function loopRequest(targetDistanceKm: number): RouteLegRequest {
  return {
    shape: "loop",
    from: start,
    to: start,
    via: [{ lat: 44.55, lon: 34.1663 }],
    profileId: "trekking",
    targetDistanceKm,
  };
}

function lineRequest(): RouteLegRequest {
  return {
    shape: "line",
    from: start,
    to: end,
    via: [],
    profileId: "trekking",
    targetDistanceKm: haversineMeters(start, end) / 1000,
  };
}

describe("buildDemoLoop", () => {
  it("returns a closed loop at the requested start", () => {
    const leg = buildDemoLoop(loopRequest(10));
    const first = leg.geometry[0];
    const last = leg.geometry[leg.geometry.length - 1];

    expect(first).toBeDefined();
    expect(last).toBeDefined();
    expect(first?.[0]).toBeCloseTo(start.lon, 6);
    expect(first?.[1]).toBeCloseTo(start.lat, 6);
    expect(last).toEqual(first);
  });

  it("is roughly as long as requested", () => {
    const leg = buildDemoLoop(loopRequest(10));

    expect(leg.stats.distanceKm).toBeGreaterThan(9.5);
    expect(leg.stats.distanceKm).toBeLessThan(10.5);
  });

  it("derives duration from the demo speed", () => {
    const leg = buildDemoLoop(loopRequest(15));

    expect(leg.stats.durationMin).toBeCloseTo((leg.stats.distanceKm / 15) * 60, 6);
  });

  it("reports no known surface data", () => {
    const leg = buildDemoLoop(loopRequest(10));

    expect(leg.stats.unknownRatio).toBe(1);
    expect(leg.stats.pavedRatio).toBe(0);
    expect(leg.wayIds).toEqual([]);
  });
});

describe("buildDemoLine", () => {
  it("starts and ends at the requested points", () => {
    const leg = buildDemoLine(lineRequest());
    const first = leg.geometry[0];
    const last = leg.geometry[leg.geometry.length - 1];

    expect(first?.[0]).toBeCloseTo(start.lon, 6);
    expect(first?.[1]).toBeCloseTo(start.lat, 6);
    expect(last?.[0]).toBeCloseTo(end.lon, 6);
    expect(last?.[1]).toBeCloseTo(end.lat, 6);
  });

  it("is longer than the straight line between the ends", () => {
    const leg = buildDemoLine(lineRequest());
    const directKm = haversineMeters(start, end) / 1000;

    expect(leg.stats.distanceKm).toBeGreaterThan(directKm);
  });

  it("uses a provided via point as the curve control", () => {
    const request = lineRequest();
    const control = { lat: 44.6, lon: 34.3 };
    const leg = buildDemoLine({ ...request, via: [control] });
    const middle = leg.geometry[Math.floor(leg.geometry.length / 2)];

    expect(middle).toBeDefined();
    if (!middle) {
      throw new Error("expected geometry");
    }

    const directMiddle = {
      lat: (start.lat + end.lat) / 2,
      lon: (start.lon + end.lon) / 2,
    };

    expect(haversineMeters({ lat: middle[1], lon: middle[0] }, control)).toBeLessThan(
      haversineMeters(directMiddle, control),
    );
  });
});

describe("createDemoRouter", () => {
  it("routes asynchronously and preserves the start point", async () => {
    const leg = await createDemoRouter().route(loopRequest(5));
    const first = leg.geometry[0];

    expect(first).toBeDefined();
    if (!first) {
      throw new Error("expected geometry");
    }

    expect(haversineMeters({ lat: first[1], lon: first[0] }, start)).toBeLessThan(0.5);
  });

  it("dispatches point-to-point requests to the line builder", async () => {
    const leg = await createDemoRouter().route(lineRequest());
    const last = leg.geometry[leg.geometry.length - 1];

    expect(last?.[0]).toBeCloseTo(end.lon, 6);
    expect(last?.[1]).toBeCloseTo(end.lat, 6);
  });
});

describe("createDemoEvaluator", () => {
  it("reports only features derivable from statistics", async () => {
    const leg = buildDemoLoop(loopRequest(10));
    const features = await createDemoEvaluator().evaluate({
      geometry: leg.geometry,
      stats: leg.stats,
      wayIds: leg.wayIds,
    });

    expect(features["safety.busyRoadRatio"]).toBe(0);
    expect(features["surface.pavedRatio"]).toBeUndefined();
    expect(features["poi.density"]).toBeUndefined();
  });
});
