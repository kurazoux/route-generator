import {
  bearingDegrees,
  clamp01,
  destinationPoint,
  haversineMeters,
  pathLengthMeters,
  toLonLat,
  type Coordinates,
  type FeatureVector,
  type LonLat,
  type RouteStats,
} from "../core";
import type {
  RouteEvaluationInput,
  RouteEvaluator,
  RouteLeg,
  RouteLegRequest,
  Router,
} from "../generation/types";

/** Assumed average speed of the demo routes. */
const DEMO_SPEED_KMH = 15;

/** Number of points in a generated demo route. */
const DEMO_POINTS = 72;

/** Convert a `[lon, lat]` tuple back into a point. */
function toCoordinates(position: LonLat): Coordinates {
  return { lat: position[1], lon: position[0] };
}

/** Synthetic statistics derived only from the generated geometry. */
function demoStats(distanceKm: number): RouteStats {
  return {
    distanceKm,
    durationMin: (distanceKm / DEMO_SPEED_KMH) * 60,
    elevationGainM: 0,
    elevationLossM: 0,
    maxGradientPct: 0,
    pavedRatio: 0,
    gravelRatio: 0,
    groundRatio: 0,
    unknownRatio: 1,
    busyRoadKm: 0,
    highwayClasses: [],
  };
}

/**
 * Build a smooth circular loop with roughly the requested length.
 *
 * This is a stand-in until a real routing engine is connected. It exists so the
 * whole pipeline — plans, scoring, constraints, MMR, API, UI — can be exercised
 * end-to-end without OSM data.
 */
export function buildDemoLoop(request: RouteLegRequest): RouteLeg {
  const start = request.from;
  const targetM = Math.max(500, request.targetDistanceKm * 1000);
  const radiusM = targetM / (2 * Math.PI);

  const viaPoint = request.via[0];
  const bearing = viaPoint ? bearingDegrees(start, viaPoint) : 0;
  const center = destinationPoint(start, bearing, radiusM);
  const startBearing = bearingDegrees(center, start);

  const geometry: LonLat[] = [];
  for (let index = 0; index <= DEMO_POINTS; index += 1) {
    const angle = startBearing + (360 * index) / DEMO_POINTS;
    geometry.push(toLonLat(destinationPoint(center, angle, radiusM)));
  }

  // Pin the ends to the exact start so the loop is closed.
  geometry[0] = toLonLat(start);
  geometry[geometry.length - 1] = toLonLat(start);

  const distanceKm = pathLengthMeters(geometry.map(toCoordinates)) / 1000;

  return { geometry, stats: demoStats(distanceKm), wayIds: [] };
}

/**
 * Build a slightly curved point-to-point route.
 *
 * A straight line would make every variant identical and hide the MMR step;
 * a quadratic curve through the first via point (or a fixed sideways offset)
 * keeps the demo useful without pretending to know real roads.
 */
export function buildDemoLine(request: RouteLegRequest): RouteLeg {
  const start = request.from;
  const end = request.to;
  const directM = Math.max(1, haversineMeters(start, end));
  const bearing = bearingDegrees(start, end);
  const midpoint = destinationPoint(start, bearing, directM / 2);
  const control =
    request.via[0] ??
    destinationPoint(midpoint, bearing + 90, Math.max(200, directM * 0.12));

  const geometry: LonLat[] = [];
  for (let index = 0; index <= DEMO_POINTS; index += 1) {
    const t = index / DEMO_POINTS;
    const a = (1 - t) ** 2;
    const b = 2 * (1 - t) * t;
    const c = t ** 2;

    geometry.push([
      a * start.lon + b * control.lon + c * end.lon,
      a * start.lat + b * control.lat + c * end.lat,
    ]);
  }

  geometry[0] = toLonLat(start);
  geometry[geometry.length - 1] = toLonLat(end);

  const distanceKm = pathLengthMeters(geometry.map(toCoordinates)) / 1000;

  return { geometry, stats: demoStats(distanceKm), wayIds: [] };
}

/** Demo router: returns synthetic geometry instead of real roads. */
export function createDemoRouter(): Router {
  return {
    engine: "demo",
    route(request: RouteLegRequest): Promise<RouteLeg> {
      return Promise.resolve(
        request.shape === "line" ? buildDemoLine(request) : buildDemoLoop(request),
      );
    },
  };
}

/**
 * Demo feature extraction.
 *
 * Only values derivable from the generated geometry and statistics are
 * reported. Everything else stays unknown instead of being invented.
 */
export function createDemoEvaluator(): RouteEvaluator {
  return {
    engine: "demo",
    evaluate(input: RouteEvaluationInput): Promise<FeatureVector> {
      const features: FeatureVector = {};
      const { stats } = input;

      if (stats.distanceKm > 0) {
        features["safety.busyRoadRatio"] = clamp01(stats.busyRoadKm / stats.distanceKm);
      }

      const knownSurface = 1 - stats.unknownRatio;
      if (knownSurface > 0.001) {
        features["surface.pavedRatio"] = stats.pavedRatio;
        features["surface.gravelRatio"] = stats.gravelRatio;
        features["surface.groundRatio"] = stats.groundRatio;
        features["surface.unknownRatio"] = stats.unknownRatio;
      }

      return Promise.resolve(features);
    },
  };
}
