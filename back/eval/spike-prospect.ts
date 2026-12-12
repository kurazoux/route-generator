/**
 * One-off spike (not part of the product): is a closure-feasibility
 * ("prospect") check cheap enough for step-by-step generation?
 *
 * Question 1: how expensive is an engine-exact check (`P -> close`)?
 * Question 2: how wrong is the free geometric estimate (`straight * 1.45`)?
 * Question 3: does the check fire in real Crimean traps (capes, bays)?
 * Question 4: does the return leg retrace the accepted prefix?
 *
 * Run: pnpm --filter @route-gen/back exec tsx eval/spike-prospect.ts
 */
import {
  bearingDegrees,
  destinationPoint,
  haversineMeters,
  toRadians,
  type Coordinates,
  type LonLat,
} from "../src/core";
import type { RouteLeg } from "../src/generation/types";
import { createBrouterRouter } from "../src/routing/brouter/client";

const BASE_URL = process.env.BROUTER_URL ?? "http://localhost:17777/brouter";
const PROFILE = "trekking";
const router = createBrouterRouter({ baseUrl: BASE_URL, timeoutMs: 30_000 });

/** Straight-line detour factor of the local road network, used by the prefilter. */
const DETOUR_FACTOR = 1.45;

const timings: number[] = [];

/** Route a plain leg and remember how long the engine took. */
async function leg(from: Coordinates, to: Coordinates): Promise<RouteLeg> {
  const startedAt = performance.now();
  const result = await router.route({
    shape: "line",
    from,
    to,
    via: [],
    profileId: PROFILE,
    targetDistanceKm: 0,
  });
  timings.push(performance.now() - startedAt);

  return result;
}

/** Cheap estimate of the return cost, no engine call. */
function estimateKm(from: Coordinates, to: Coordinates): number {
  return (haversineMeters(from, to) / 1000) * DETOUR_FACTOR;
}

/** A point on the local metre plane. */
interface Planar {
  readonly x: number;
  readonly y: number;
}

/** Project to a local metre plane around `origin`. */
function project(points: readonly LonLat[], origin: Coordinates): Planar[] {
  const metresPerLon = 111_320 * Math.cos(toRadians(origin.lat));
  const metresPerLat = 111_132;

  return points.map(([lon, lat]) => ({
    x: (lon - origin.lon) * metresPerLon,
    y: (lat - origin.lat) * metresPerLat,
  }));
}

/** Sample a polyline every `stepM` metres. */
function sample(points: readonly Planar[], stepM: number): Planar[] {
  const out: Planar[] = [];
  if (points.length === 0) {
    return out;
  }

  out.push({ x: 0, y: 0 });
  let carried = 0;

  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) {
      continue;
    }

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    let nextAt = stepM - carried;

    while (nextAt <= length) {
      const ratio = nextAt / length;
      out.push({ x: from.x + dx * ratio, y: from.y + dy * ratio });
      nextAt += stepM;
    }

    carried = (carried + length) % stepM;
  }

  return out;
}

/**
 * Share of `leg` that runs within `radiusM` of the already accepted `prefix`.
 * This is the cheap "will the closure just retrace what I walked?" signal.
 */
function overlapShare(
  prefix: readonly LonLat[],
  leg: readonly LonLat[],
  radiusM = 25,
): number {
  if (prefix.length < 2 || leg.length < 2) {
    return 0;
  }

  const origin = { lat: prefix[0]?.[1] ?? 0, lon: prefix[0]?.[0] ?? 0 };
  const prefixSamples = sample(project(prefix, origin), 10);
  const legSamples = sample(project(leg, origin), 10);

  const buckets = new Map<string, { x: number; y: number }[]>();
  const key = (x: number, y: number): string =>
    `${Math.floor(x / radiusM)}:${Math.floor(y / radiusM)}`;

  for (const point of prefixSamples) {
    const bucket = buckets.get(key(point.x, point.y));
    if (bucket) {
      bucket.push(point);
    } else {
      buckets.set(key(point.x, point.y), [point]);
    }
  }

  let hits = 0;

  for (const point of legSamples) {
    const cx = Math.floor(point.x / radiusM);
    const cy = Math.floor(point.y / radiusM);
    let hit = false;

    for (let dx = -1; dx <= 1 && !hit; dx += 1) {
      for (let dy = -1; dy <= 1 && !hit; dy += 1) {
        for (const other of buckets.get(`${cx + dx}:${cy + dy}`) ?? []) {
          if (Math.hypot(point.x - other.x, point.y - other.y) <= radiusM) {
            hit = true;
            break;
          }
        }
      }
    }

    if (hit) {
      hits += 1;
    }
  }

  return legSamples.length === 0 ? 0 : hits / legSamples.length;
}

function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round((p / 100) * (sorted.length - 1))),
  );

  return sorted[index] ?? 0;
}

interface Start {
  readonly name: string;
  readonly point: Coordinates;
}

const starts: readonly Start[] = [
  { name: "Ялта", point: { lat: 44.4952, lon: 34.1663 } },
  { name: "Аю-Даг", point: { lat: 44.556, lon: 34.333 } },
  { name: "Балаклава", point: { lat: 44.5, lon: 33.599 } },
  { name: "Севастополь", point: { lat: 44.6166, lon: 33.5254 } },
  { name: "Алушта", point: { lat: 44.667, lon: 34.397 } },
  { name: "Симферополь", point: { lat: 44.9521, lon: 34.1024 } },
  { name: "Коктебель", point: { lat: 44.96, lon: 35.24 } },
  { name: "Судак", point: { lat: 44.85, lon: 34.97 } },
];

/** Run A: how much does it cost to go 3 km straight and come back? */
async function runA(): Promise<void> {
  console.log(
    "\n=== A. Точка в 3 км по прямой: сколько реально ехать и возвращаться ===",
  );
  console.log(
    "старт         детур(out/3км)  roundTrip(km)  ratio(back/out)  ошибка оценки",
  );

  for (const start of starts) {
    const detours: number[] = [];
    const roundTrips: number[] = [];
    const ratios: number[] = [];
    const estimateErrors: number[] = [];
    let failed = 0;

    for (let bearing = 0; bearing < 360; bearing += 45) {
      const target = destinationPoint(start.point, bearing, 3000);

      try {
        const out = await leg(start.point, target);
        const back = await leg(target, start.point);
        const outKm = out.stats.distanceKm;
        const backKm = back.stats.distanceKm;
        const estimated = estimateKm(target, start.point);

        detours.push(outKm / 3);
        roundTrips.push(outKm + backKm);
        ratios.push(backKm / Math.max(outKm, 0.01));
        estimateErrors.push(estimated / Math.max(backKm, 0.01));
      } catch {
        failed += 1;
      }
    }

    console.log(
      [
        start.name.padEnd(13),
        `${median(detours).toFixed(2)} (${Math.min(...detours).toFixed(2)}–${Math.max(...detours).toFixed(2)})`.padEnd(
          16,
        ),
        `${median(roundTrips).toFixed(1)} (${Math.min(...roundTrips).toFixed(1)}–${Math.max(...roundTrips).toFixed(1)})`.padEnd(
          13,
        ),
        median(ratios).toFixed(2).padEnd(16),
        `${median(estimateErrors).toFixed(2)} (${Math.min(...estimateErrors).toFixed(2)}–${Math.max(...estimateErrors).toFixed(2)})${failed > 0 ? `, fail=${failed}` : ""}`,
      ].join(" "),
    );
  }
}

interface Scenario {
  readonly name: string;
  readonly start: Coordinates;
  readonly bearing: number;
  readonly budgetKm: number;
  readonly steps: number;
  readonly stepM: number;
}

const scenarios: readonly Scenario[] = [
  {
    name: "Ялта, на северо-восток",
    start: { lat: 44.4952, lon: 34.1663 },
    bearing: 40,
    budgetKm: 10,
    steps: 6,
    stepM: 800,
  },
  {
    name: "Аю-Даг, в мыс",
    start: { lat: 44.556, lon: 34.333 },
    bearing: 100,
    budgetKm: 8,
    steps: 6,
    stepM: 800,
  },
  {
    name: "Балаклава, вдоль бухты",
    start: { lat: 44.5, lon: 33.599 },
    bearing: 200,
    budgetKm: 8,
    steps: 6,
    stepM: 800,
  },
  {
    name: "Симферополь, в центр",
    start: { lat: 44.9521, lon: 34.1024 },
    bearing: 300,
    budgetKm: 10,
    steps: 6,
    stepM: 800,
  },
];

/** Run B: walk a draft and watch the closure budget. */
async function runB(): Promise<void> {
  console.log("\n=== B. Пошаговая прогулка: остаток бюджета на замыкание ===");

  for (const scenario of scenarios) {
    console.log(
      `\n-- ${scenario.name}, бюджет ${scenario.budgetKm} км, шаг ${scenario.stepM} м`,
    );

    let cursor: Coordinates = scenario.start;
    const prefix: LonLat[] = [];
    let spentKm = 0;

    for (let step = 1; step <= scenario.steps; step += 1) {
      const target = destinationPoint(cursor, scenario.bearing, scenario.stepM);
      let forward: RouteLeg;

      try {
        forward = await leg(cursor, target);
      } catch (error) {
        console.log(
          `  шаг ${step}: вперёд не строится (${error instanceof Error ? error.message : String(error)})`,
        );
        break;
      }

      spentKm += forward.stats.distanceKm;
      prefix.push(...forward.geometry);
      const last = forward.geometry[forward.geometry.length - 1];
      if (!last) {
        break;
      }
      cursor = { lat: last[1], lon: last[0] };

      let backKm: number;
      let backGeometry: readonly LonLat[] = [];
      const backStartedAt = performance.now();
      try {
        const back = await leg(cursor, scenario.start);
        backKm = back.stats.distanceKm;
        backGeometry = back.geometry;
      } catch {
        backKm = Number.POSITIVE_INFINITY;
      }
      const backMs = performance.now() - backStartedAt;

      const slackKm = scenario.budgetKm - (spentKm + backKm);
      const estimatedKm = estimateKm(cursor, scenario.start);
      const overlap = overlapShare(prefix, backGeometry);

      const verdict = slackKm < 0 ? "НЕ ВЛЕЗАЕТ" : slackKm < 1 ? "на грани" : "ок";
      console.log(
        `  шаг ${step}: прошли ${spentKm.toFixed(2)} км, возврат ${Number.isFinite(backKm) ? `${backKm.toFixed(2)} км` : "нет"} ` +
          `(оценка ${estimatedKm.toFixed(2)}, ошибка ${(estimatedKm / Math.max(backKm, 0.01)).toFixed(2)}x), ` +
          `остаток ${Number.isFinite(slackKm) ? slackKm.toFixed(2) : "-"} км → ${verdict}; ` +
          `повтор с префиксом ${(overlap * 100).toFixed(0)}%, проверка ${Math.round(backMs)} мс`,
      );
    }

    const closed = prefix[prefix.length - 1];
    if (closed) {
      const chord = haversineMeters(cursor, scenario.start) / 1000;
      console.log(
        `  итог: ${spentKm.toFixed(2)} км, от старта по прямой ${chord.toFixed(2)} км, направление ${Math.round(bearingDegrees(scenario.start, cursor))}°`,
      );
    }
  }
}

/** Entry point: top-level await is not available in this CommonJS package. */
async function main(): Promise<void> {
  await runA();
  await runB();

  console.log("\n=== Время одного запроса к локальному BRouter ===");
  console.log(
    `запросов: ${timings.length}, медиана ${Math.round(median(timings))} мс, p95 ${Math.round(percentile(timings, 95))} мс, max ${Math.round(Math.max(...timings))} мс`,
  );
}

void main();
