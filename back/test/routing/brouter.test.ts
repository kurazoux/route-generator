import { describe, expect, it } from "vitest";
import { destinationPoint, haversineMeters, type LonLat } from "../../src/core";
import { buildBrouterUrl, createBrouterRouter } from "../../src/routing/brouter/client";
import { evaluateBrouter, geometrySinuosity } from "../../src/routing/brouter/evaluator";
import {
  classifySurface,
  parseBrouterFeature,
  parseWayTags,
} from "../../src/routing/brouter/parse";
import type { BrouterFeature } from "../../src/routing/brouter/types";
import type { RouteLegRequest } from "../../src/generation/types";

const start = { lat: 44.4952, lon: 34.1663 };
const via = { lat: 44.52, lon: 34.2 };

const loopRequest: RouteLegRequest = {
  shape: "loop",
  from: start,
  to: start,
  via: [via],
  profileId: "trekking",
  targetDistanceKm: 10,
};

/**
 * A compact BRouter response with one segment per surface class.
 *
 * Distances sum to 2 km; the elevation profile adds 20 m and loses nothing.
 */
const feature: BrouterFeature = {
  type: "Feature",
  geometry: {
    type: "LineString",
    coordinates: [
      [34, 44, 10],
      [34.001, 44, 11],
      [34.002, 44, 15],
      [34.003, 44, 15],
      [34.004, 44, 25],
      [34.005, 44, 25],
      [34.006, 44, 30],
      [34.007, 44, 30],
    ],
  },
  properties: {
    "track-length": "2000",
    "filtered ascend": "20",
    "total-time": "1200",
    messages: [
      ["Longitude", "Latitude", "Elevation", "Distance", "WayTags"],
      [34000100, 44000000, 11, 100, "highway=residential"],
      [34000200, 44000100, 15, 200, "highway=track surface=gravel"],
      [34000300, 44000200, 15, 300, "highway=steps surface=paving_stones"],
      [34000400, 44000300, 25, 150, "highway=primary surface=asphalt oneway=yes"],
      [34000500, 44000400, 25, 250, "highway=path"],
      [34000600, 44000500, 30, 400, "highway=service access=private"],
      [34000700, 44000600, 30, 600, "route=ferry surface=unknown"],
    ],
  },
};

const MAX_GRADIENT_PCT = 12;

describe("parseWayTags", () => {
  it("splits key=value tokens and ignores noise", () => {
    expect(
      parseWayTags("reversedirection=yes highway=footway surface=paving_stones broken"),
    ).toEqual({
      reversedirection: "yes",
      highway: "footway",
      surface: "paving_stones",
    });
  });
});

describe("classifySurface", () => {
  it("uses explicit surface tags first", () => {
    expect(classifySurface("asphalt", undefined)).toBe("paved");
    expect(classifySurface("fine_gravel", undefined)).toBe("gravel");
    expect(classifySurface("ground", undefined)).toBe("ground");
    expect(classifySurface("asphalt;concrete", undefined)).toBe("paved");
  });

  it("falls back to highway defaults only where it is safe", () => {
    expect(classifySurface(undefined, "residential")).toBe("paved");
    expect(classifySurface(undefined, "track")).toBe("ground");
    expect(classifySurface(undefined, "path")).toBe("unknown");
    expect(classifySurface(undefined, undefined)).toBe("unknown");
  });
});

describe("parseBrouterFeature", () => {
  const leg = parseBrouterFeature(feature);

  it("keeps geometry and derives total statistics", () => {
    expect(leg.geometry).toHaveLength(8);
    expect(leg.stats.distanceKm).toBe(2);
    expect(leg.stats.durationMin).toBe(20);
    expect(leg.stats.elevationGainM).toBe(20);
    expect(leg.stats.elevationLossM).toBe(0);
    expect(leg.stats.maxGradientPct).toBeGreaterThan(0);
    expect(leg.stats.maxGradientPct).toBeLessThan(10);
    expect(leg.stats.sustainedGradientPct).toBeLessThanOrEqual(leg.stats.maxGradientPct);
  });

  it("aggregates surface ratios per tag segment", () => {
    expect(leg.stats.pavedRatio).toBeCloseTo(0.475, 4);
    expect(leg.stats.gravelRatio).toBeCloseTo(0.1, 4);
    expect(leg.stats.groundRatio).toBe(0);
    expect(leg.stats.unknownRatio).toBeCloseTo(0.425, 4);
  });

  it("reports busy roads, stairs, private access and ferries", () => {
    expect(leg.stats.busyRoadKm).toBeCloseTo(0.15, 4);
    expect(leg.stats.stepsCount).toBe(1);
    expect(leg.stats.privateKm).toBeCloseTo(0.4, 4);
    expect(leg.stats.ferryKm).toBeCloseTo(0.6, 4);
    expect(leg.stats.highwayClasses).toEqual([
      "path",
      "primary",
      "residential",
      "service",
      "steps",
      "track",
    ]);
  });

  it("keeps the parsed segments and gradient windows", () => {
    expect(leg.segments).toHaveLength(7);
    expect(leg.gradientWindows?.length).toBeGreaterThan(0);
    expect(leg.segments?.[1]?.surface).toBe("gravel");
    expect(leg.segments?.[3]?.busy).toBe(true);
  });
});

describe("buildBrouterUrl", () => {
  it("encodes points, profile and GeoJSON format", () => {
    const url = new URL(buildBrouterUrl("https://brouter.de/brouter", loopRequest));

    expect(url.searchParams.get("lonlats")).toBe(
      "34.166300,44.495200|34.200000,44.520000|34.166300,44.495200",
    );
    expect(url.searchParams.get("profile")).toBe("trekking");
    expect(url.searchParams.get("format")).toBe("geojson");
    expect(url.searchParams.get("alternativeidx")).toBe("0");
    expect(url.searchParams.get("profile:allow_ferries")).toBe("0");
    // BRouter does not decode parameter names, so the colon must stay literal.
    expect(url.search).toContain("&profile:allow_ferries=0");
  });

  it("passes the requested engine alternative", () => {
    const url = new URL(
      buildBrouterUrl("https://brouter.de/brouter", {
        ...loopRequest,
        alternativeIdx: 2,
      }),
    );

    expect(url.searchParams.get("alternativeidx")).toBe("2");
  });
});

describe("createBrouterRouter", () => {
  it("parses a successful response", async () => {
    const fetchImpl: typeof fetch = () =>
      Promise.resolve(new Response(JSON.stringify({ features: [feature] })));
    const leg = await createBrouterRouter({ fetchImpl }).route(loopRequest);

    expect(leg.stats.distanceKm).toBe(2);
    expect(leg.segments?.length).toBeGreaterThan(0);
  });

  it("surfaces HTTP errors as readable messages", async () => {
    const fetchImpl: typeof fetch = () =>
      Promise.resolve(new Response("profile not found", { status: 400 }));

    await expect(createBrouterRouter({ fetchImpl }).route(loopRequest)).rejects.toThrow(
      "400",
    );
  });

  it("retries a transient watchdog failure", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = () => {
      calls += 1;

      if (calls === 1) {
        return Promise.resolve(
          new Response("operation killed by thread-priority-watchdog after 1 seconds", {
            status: 400,
          }),
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ features: [feature] })));
    };

    const delays: number[] = [];
    const leg = await createBrouterRouter({
      fetchImpl,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    }).route(loopRequest);

    expect(calls).toBe(2);
    expect(delays).toEqual([750]);
    expect(leg.stats.distanceKm).toBe(2);
  });

  it("does not retry a permanent client error", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = () => {
      calls += 1;
      return Promise.resolve(new Response("profile not found", { status: 404 }));
    };

    await expect(createBrouterRouter({ fetchImpl }).route(loopRequest)).rejects.toThrow(
      "404",
    );
    expect(calls).toBe(1);
  });

  it("retries the busy-server 403 that BRouter uses for load shedding", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = () => {
      calls += 1;

      if (calls < 3) {
        return Promise.resolve(new Response("Please, retry later!", { status: 403 }));
      }

      return Promise.resolve(new Response(JSON.stringify({ features: [feature] })));
    };

    const delays: number[] = [];
    const leg = await createBrouterRouter({
      fetchImpl,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    }).route(loopRequest);

    expect(calls).toBe(3);
    expect(delays).toEqual([750, 1500]);
    expect(leg.stats.distanceKm).toBe(2);
  });

  it("does not retry a plain 403 without a load-shedding message", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = () => {
      calls += 1;
      return Promise.resolve(new Response("Forbidden", { status: 403 }));
    };

    await expect(createBrouterRouter({ fetchImpl }).route(loopRequest)).rejects.toThrow(
      "403",
    );
    expect(calls).toBe(1);
  });

  it("reports how many attempts a transient failure consumed", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = () => {
      calls += 1;
      return Promise.resolve(new Response("service unavailable", { status: 503 }));
    };

    await expect(
      createBrouterRouter({
        fetchImpl,
        sleep: () => Promise.resolve(),
      }).route(loopRequest),
    ).rejects.toThrow("попыток: 3");
    expect(calls).toBe(3);
  });

  it("rejects an empty feature collection", async () => {
    const fetchImpl: typeof fetch = () =>
      Promise.resolve(new Response(JSON.stringify({ features: [] })));

    await expect(createBrouterRouter({ fetchImpl }).route(loopRequest)).rejects.toThrow(
      "ни одного",
    );
  });
});

describe("geometrySinuosity", () => {
  it("scores a straight out-and-back as zero", () => {
    const origin = { lat: 44, lon: 34 };
    const far = { lat: 44, lon: 34.01 };
    const spanKm = haversineMeters(origin, far) / 1000;
    const geometry: readonly LonLat[] = [
      [34, 44],
      [34.01, 44],
      [34, 44],
    ];

    expect(geometrySinuosity(geometry, spanKm * 2)).toBe(0);
  });

  it("rewards a circular loop", () => {
    const geometry: LonLat[] = Array.from({ length: 73 }, (_, index) => {
      const point = destinationPoint(start, (360 * index) / 72, 1000);
      return [point.lon, point.lat] as const;
    });

    const value = geometrySinuosity(geometry, 6.283);
    expect(value).toBeGreaterThan(0.3);
    expect(value).toBeLessThanOrEqual(1);
  });
});

describe("evaluateBrouter", () => {
  const leg = parseBrouterFeature(feature);
  const features = evaluateBrouter({
    geometry: leg.geometry,
    stats: leg.stats,
    wayIds: leg.wayIds,
    segments: leg.segments,
    maxGradientPct: MAX_GRADIENT_PCT,
  });

  it("maps surface and safety statistics to features", () => {
    expect(features["surface.pavedRatio"]).toBeCloseTo(0.475, 4);
    expect(features["surface.unknownRatio"]).toBeCloseTo(0.425, 4);
    expect(features["safety.busyRoadRatio"]).toBeCloseTo(0.075, 4);
    expect(features["safety.quietness"]).toBeCloseTo(0.925, 4);
  });

  it("derives geometry and access features", () => {
    expect(features["geo.elevationIntensity"]).toBeCloseTo(0.2, 4);
    expect(features["geo.steepFraction"]).toBe(0);
    expect(features["access.steps"]).toBeCloseTo(1 / 6, 4);
  });

  it("leaves features without a data source unknown", () => {
    expect(features["poi.density"]).toBeUndefined();
    expect(features["env.greenRatio"]).toBeUndefined();
    expect(features["weather.rainExposure"]).toBeUndefined();
  });
});
