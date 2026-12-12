import {
  pathLengthMeters,
  round,
  type Coordinates,
  type LonLat,
  type RouteStats,
} from "../../core";
import type {
  GradientWindow,
  RouteLeg,
  RouteSegment,
  SurfaceClass,
} from "../../generation/types";
import type { BrouterFeature, BrouterPosition } from "./types";

/** Surface tags treated as sealed, hard material. */
const PAVED_SURFACES = new Set([
  "asphalt",
  "chipseal",
  "concrete",
  "concrete:lanes",
  "concrete:plates",
  "paving_stones",
  "paving_stone",
  "sett",
  "cobblestone",
  "cobblestone:flattened",
  "metal",
  "wood",
  "bricks",
  "tartan",
  "rubber",
  "acrylic",
]);

/** Surface tags treated as loose aggregate. */
const GRAVEL_SURFACES = new Set([
  "gravel",
  "fine_gravel",
  "pebblestone",
  "compacted",
  "unpaved",
  "chipseal:gravel",
]);

/** Surface tags treated as bare ground or vegetation. */
const GROUND_SURFACES = new Set([
  "ground",
  "dirt",
  "earth",
  "grass",
  "grass_paver",
  "sand",
  "mud",
  "woodchips",
  "rock",
  "stone",
  "clay",
  "snow",
  "ice",
]);

/**
 * Highway classes that are paved by default when BRouter omits `surface`.
 *
 * Footways and paths are intentionally absent: without a surface tag their
 * condition is genuinely unknown, and inventing asphalt would bias scoring.
 */
const PAVED_HIGHWAY_DEFAULTS = new Set([
  "motorway",
  "motorway_link",
  "trunk",
  "trunk_link",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "service",
  "living_street",
  "pedestrian",
  "steps",
]);

/** Roads where motor traffic dominates and quietness is not expected. */
const BUSY_HIGHWAYS = new Set([
  "motorway",
  "motorway_link",
  "trunk",
  "trunk_link",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
]);

/** Distance window used to smooth out DEM spikes, metres. */
const GRADIENT_WINDOW_M = 50;

/** Step between gradient windows, metres. */
const GRADIENT_STEP_M = 25;

/** One parsed BRouter message row. */
interface BrouterMessage {
  readonly distanceM: number;
  readonly elevationM: number;
  readonly tags: string;
}

/** A cumulative point used for gradient smoothing. */
interface ElevationPoint {
  readonly distanceM: number;
  readonly elevationM: number;
}

/** Raised when a BRouter feature cannot be turned into a route. */
export class BrouterParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrouterParseError";
  }
}

/** Parse a BRouter `key=value key=value` tag string. */
export function parseWayTags(raw: string): Readonly<Record<string, string>> {
  const tags: Record<string, string> = {};

  for (const token of raw.split(/\s+/)) {
    if (token.length === 0) {
      continue;
    }

    const separator = token.indexOf("=");
    if (separator <= 0) {
      continue;
    }

    tags[token.slice(0, separator)] = token.slice(separator + 1);
  }

  return tags;
}

/**
 * Classify a surface tag into a feature bucket.
 *
 * When `surface` is missing, a few highway classes are assumed paved (motor
 * roads, residential streets, steps). Everything else stays unknown.
 */
export function classifySurface(
  surface: string | undefined,
  highway: string | undefined,
): SurfaceClass {
  if (surface !== undefined && surface.length > 0) {
    for (const part of surface.split(";")) {
      const value = part.trim().toLowerCase();
      if (PAVED_SURFACES.has(value)) {
        return "paved";
      }
      if (GRAVEL_SURFACES.has(value)) {
        return "gravel";
      }
      if (GROUND_SURFACES.has(value)) {
        return "ground";
      }
    }

    return "unknown";
  }

  if (highway === undefined) {
    return "unknown";
  }

  if (PAVED_HIGHWAY_DEFAULTS.has(highway)) {
    return "paved";
  }

  if (highway === "track") {
    return "ground";
  }

  return "unknown";
}

/** True for roads with fast motor traffic. */
export function isBusyRoad(highway: string | undefined): boolean {
  return highway !== undefined && BUSY_HIGHWAYS.has(highway);
}

/** Read a numeric property that BRouter may encode as a string. */
function readNumber(
  properties: Readonly<Record<string, unknown>>,
  key: string,
): number | undefined {
  const value = properties[key];

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

/** Convert a raw position into a validated `[lon, lat]` tuple. */
function readPosition(position: BrouterPosition): LonLat | null {
  const lon = position[0];
  const lat = position[1];

  if (typeof lon !== "number" || typeof lat !== "number") {
    return null;
  }

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return null;
  }

  return [lon, lat];
}

/** Extract valid geometry positions from a feature. */
function readGeometry(feature: BrouterFeature): readonly LonLat[] {
  const coordinates = feature.geometry?.coordinates;

  if (!Array.isArray(coordinates)) {
    throw new BrouterParseError("BRouter вернул маршрут без геометрии");
  }

  const geometry: LonLat[] = [];

  for (const position of coordinates) {
    if (!Array.isArray(position)) {
      continue;
    }

    const parsed = readPosition(position);
    if (parsed) {
      geometry.push(parsed);
    }
  }

  if (geometry.length < 2) {
    throw new BrouterParseError("BRouter вернул геометрию из менее чем двух точек");
  }

  return geometry;
}

/** Read the elevation attached to the first geometry position, if present. */
function readStartElevation(feature: BrouterFeature): number | undefined {
  const first = feature.geometry?.coordinates?.[0];
  const elevation = first?.[2];

  return typeof elevation === "number" && Number.isFinite(elevation)
    ? elevation
    : undefined;
}

/** Parse the `messages` matrix into typed rows. */
function readMessages(
  properties: Readonly<Record<string, unknown>>,
): readonly BrouterMessage[] {
  const messages = properties.messages;

  if (!Array.isArray(messages) || messages.length < 2) {
    return [];
  }

  const messageRows = messages as readonly unknown[];
  const header: unknown = messageRows[0];
  if (!Array.isArray(header)) {
    return [];
  }

  const headerCells = header as readonly unknown[];
  const index = new Map<string, number>();
  headerCells.forEach((name, position) => {
    if (typeof name === "string") {
      index.set(name, position);
    }
  });

  const distanceIndex = index.get("Distance");
  const elevationIndex = index.get("Elevation");
  const tagsIndex = index.get("WayTags");

  if (
    distanceIndex === undefined ||
    elevationIndex === undefined ||
    tagsIndex === undefined
  ) {
    return [];
  }

  const rows: BrouterMessage[] = [];

  const body: readonly unknown[] = messageRows.slice(1);

  for (const raw of body) {
    if (!Array.isArray(raw)) {
      continue;
    }

    const cells = raw as readonly unknown[];
    const distance = Number(cells[distanceIndex]);
    const elevation = Number(cells[elevationIndex]);
    const tags: unknown = cells[tagsIndex];

    if (!Number.isFinite(distance) || !Number.isFinite(elevation)) {
      continue;
    }

    rows.push({
      distanceM: Math.max(0, distance),
      elevationM: elevation,
      tags: typeof tags === "string" ? tags : "",
    });
  }

  return rows;
}

/** Build cumulative distance/elevation points from message rows. */
function buildElevationPoints(
  messages: readonly BrouterMessage[],
  startElevation: number,
): readonly ElevationPoint[] {
  const points: ElevationPoint[] = [{ distanceM: 0, elevationM: startElevation }];
  let cumulative = 0;

  for (const message of messages) {
    cumulative += message.distanceM;
    points.push({ distanceM: cumulative, elevationM: message.elevationM });
  }

  return points;
}

/** Linearly interpolate elevation at a given distance. */
function elevationAt(points: readonly ElevationPoint[], distanceM: number): number {
  const first = points[0];
  if (!first) {
    return 0;
  }

  if (distanceM <= first.distanceM) {
    return first.elevationM;
  }

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];

    if (!previous || !current) {
      continue;
    }

    if (current.distanceM >= distanceM) {
      const span = current.distanceM - previous.distanceM;
      if (span <= 0) {
        return current.elevationM;
      }

      const ratio = (distanceM - previous.distanceM) / span;
      return previous.elevationM + (current.elevationM - previous.elevationM) * ratio;
    }
  }

  const last = points[points.length - 1];
  return last?.elevationM ?? first.elevationM;
}

/** Smooth elevation into fixed-distance gradient windows. */
function computeGradientWindows(
  points: readonly ElevationPoint[],
): readonly GradientWindow[] {
  const total = points[points.length - 1]?.distanceM ?? 0;

  if (total < GRADIENT_WINDOW_M) {
    return [];
  }

  const windows: GradientWindow[] = [];

  for (let start = 0; start + GRADIENT_WINDOW_M <= total; start += GRADIENT_STEP_M) {
    const from = elevationAt(points, start);
    const to = elevationAt(points, start + GRADIENT_WINDOW_M);

    windows.push({
      distanceM: start + GRADIENT_WINDOW_M / 2,
      gradientPct: Math.abs((to - from) / GRADIENT_WINDOW_M) * 100,
    });
  }

  return windows;
}

/** Value at a percentile of an unsorted numeric list. */
function percentile(values: readonly number[], fraction: number): number | undefined {
  if (values.length === 0) {
    return undefined;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const position = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * fraction)),
  );

  return sorted[position];
}

/** Aggregate surface distances. */
function surfaceTotals(segments: readonly RouteSegment[]): Record<SurfaceClass, number> {
  const totals: Record<SurfaceClass, number> = {
    paved: 0,
    gravel: 0,
    ground: 0,
    unknown: 0,
  };

  for (const segment of segments) {
    totals[segment.surface] += segment.distanceM;
  }

  return totals;
}

/** Convert metres into a safe ratio. */
function ratio(part: number, whole: number): number {
  return whole > 0 ? round(part / whole, 4) : 0;
}

/**
 * Parse one BRouter feature into a routed leg.
 *
 * The function is pure and network-free, so it can be tested against recorded
 * BRouter responses.
 */
export function parseBrouterFeature(feature: BrouterFeature): RouteLeg {
  const geometry = readGeometry(feature);
  const properties = feature.properties ?? {};
  const messages = readMessages(properties);
  const startElevation = readStartElevation(feature) ?? messages[0]?.elevationM ?? 0;

  const segments: RouteSegment[] = [];
  let previousElevation = startElevation;

  for (const message of messages) {
    const tags = parseWayTags(message.tags);
    const highway = tags.highway;
    const gradientPct =
      message.distanceM > 0
        ? ((message.elevationM - previousElevation) / message.distanceM) * 100
        : 0;

    segments.push({
      distanceM: message.distanceM,
      gradientPct,
      highway,
      surface: classifySurface(tags.surface, highway),
      busy: isBusyRoad(highway),
      steps: highway === "steps",
      privateAccess: tags.access === "private" || tags.access === "no",
      ferry: tags.route === "ferry",
    });

    previousElevation = message.elevationM;
  }

  const messagedDistanceM = segments.reduce((sum, segment) => sum + segment.distanceM, 0);
  const geometryDistanceM = pathLengthMeters(
    geometry.map(([lon, lat]): Coordinates => ({ lat, lon })),
  );
  const distanceM = messagedDistanceM > 0 ? messagedDistanceM : geometryDistanceM;
  const distanceKm = round(distanceM / 1000, 3);

  const effectiveSegments: readonly RouteSegment[] =
    segments.length > 0
      ? segments
      : distanceM > 0
        ? [
            {
              distanceM,
              gradientPct: 0,
              surface: "unknown",
              busy: false,
              steps: false,
              privateAccess: false,
              ferry: false,
            },
          ]
        : [];

  const totals = surfaceTotals(effectiveSegments);
  const elevationPoints = buildElevationPoints(messages, startElevation);
  const gradientWindows = computeGradientWindows(elevationPoints);

  const maxSegmentGradient = effectiveSegments.reduce(
    (max, segment) => Math.max(max, Math.abs(segment.gradientPct)),
    0,
  );
  const windowGradients = gradientWindows.map((window) => window.gradientPct);
  const absoluteGradient = windowGradients.reduce(
    (max, value) => Math.max(max, value),
    maxSegmentGradient,
  );
  const sustainedGradient = percentile(windowGradients, 0.85) ?? maxSegmentGradient;

  const totalTimeS = readNumber(properties, "total-time");
  const filteredAscend = readNumber(properties, "filtered ascend");

  let computedGain = 0;
  let computedLoss = 0;
  let previous = startElevation;

  for (const message of messages) {
    const delta = message.elevationM - previous;
    if (delta > 0) {
      computedGain += delta;
    } else {
      computedLoss -= delta;
    }
    previous = message.elevationM;
  }

  const elevationGainM = filteredAscend ?? computedGain;
  const highwayClasses = [
    ...new Set(
      effectiveSegments
        .map((segment) => segment.highway)
        .filter((highway): highway is string => highway !== undefined),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const stats: RouteStats = {
    distanceKm,
    durationMin: round((totalTimeS ?? (distanceKm / 15) * 3600) / 60, 1),
    elevationGainM: round(elevationGainM, 1),
    elevationLossM: round(computedLoss, 1),
    maxGradientPct: round(absoluteGradient, 1),
    sustainedGradientPct: round(sustainedGradient, 1),
    pavedRatio: ratio(totals.paved, distanceM),
    gravelRatio: ratio(totals.gravel, distanceM),
    groundRatio: ratio(totals.ground, distanceM),
    unknownRatio: ratio(totals.unknown, distanceM),
    busyRoadKm: round(
      effectiveSegments
        .filter((segment) => segment.busy)
        .reduce((sum, segment) => sum + segment.distanceM, 0) / 1000,
      3,
    ),
    stepsCount: effectiveSegments.filter((segment) => segment.steps).length,
    ferryKm: round(
      effectiveSegments
        .filter((segment) => segment.ferry)
        .reduce((sum, segment) => sum + segment.distanceM, 0) / 1000,
      3,
    ),
    privateKm: round(
      effectiveSegments
        .filter((segment) => segment.privateAccess)
        .reduce((sum, segment) => sum + segment.distanceM, 0) / 1000,
      3,
    ),
    highwayClasses,
  };

  return {
    geometry,
    stats,
    wayIds: [],
    segments: effectiveSegments,
    gradientWindows,
  };
}
