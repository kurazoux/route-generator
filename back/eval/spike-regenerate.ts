/**
 * One-off spike (not part of the product): how expensive is "regenerate the
 * whole remaining route on every step" really?
 *
 * The idea: after accepting a segment, re-plan the full remainder from the new
 * cursor. Three ways to do it, all measured here:
 *
 *   naive  — build a fresh plan from the cursor (new via points);
 *   pinned — keep the accepted plan's via points and re-route the remainder;
 *   cached — pinned, but legs already routed are reused.
 *
 * Questions:
 *   1. Latency per step for each strategy;
 *   2. Does the pinned tail actually stay identical (no route drift)?
 *   3. How much does a reject (a genuinely new plan) cost?
 *
 * Run: pnpm --filter @route-gen/back exec tsx eval/spike-regenerate.ts
 */
import { haversineMeters, type Coordinates } from "../src/core";
import { buildLoopPlans } from "../src/generation/plans";
import type { RouteLeg, RouteLegRequest } from "../src/generation/types";
import { createBrouterRouter } from "../src/routing/brouter/client";

const BASE_URL = process.env.BROUTER_URL ?? "http://localhost:17777/brouter";
const PROFILE = "trekking";
const router = createBrouterRouter({ baseUrl: BASE_URL, timeoutMs: 30_000 });

const start: Coordinates = { lat: 44.4952, lon: 34.1663 };
const TARGET_KM = 12;

const timings: number[] = [];

function request(
  from: Coordinates,
  via: readonly Coordinates[],
  to: Coordinates,
): RouteLegRequest {
  return {
    shape: "loop",
    from,
    via,
    to,
    profileId: PROFILE,
    targetDistanceKm: TARGET_KM,
  };
}

async function route(req: RouteLegRequest): Promise<RouteLeg> {
  const startedAt = performance.now();
  const leg = await router.route(req);
  timings.push(performance.now() - startedAt);

  return leg;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round((p / 100) * (sorted.length - 1))),
  );

  return sorted[index] ?? 0;
}

/** Route the chain leg by leg, like a step-by-step walker would. */
async function routeChain(points: readonly Coordinates[]): Promise<RouteLeg[]> {
  const legs: RouteLeg[] = [];

  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) {
      continue;
    }

    legs.push(await route(request(from, [], to)));
  }

  return legs;
}

/** Largest distance between the endpoints of two chains, metres. */
function endpointDrift(a: readonly RouteLeg[], b: readonly RouteLeg[]): number {
  let worst = 0;

  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const left = a[index]?.geometry.at(-1);
    const right = b[index]?.geometry.at(-1);
    if (!left || !right) {
      continue;
    }

    worst = Math.max(
      worst,
      haversineMeters(
        { lat: left[1], lon: left[0] },
        { lat: right[1], lon: right[0] },
      ),
    );
  }

  return worst;
}

async function main(): Promise<void> {
  const plan = buildLoopPlans(start, TARGET_KM, 3)[0];
  if (!plan) {
    throw new Error("no plan");
  }

  const points = [plan.request.from, ...plan.request.via, plan.request.to];
  console.log(`план ${plan.id}: ${points.length - 1} участков, ${plan.request.via.length} via`);

  // 0. Whole plan in one multi-via request, as the batch mode does it today.
  const wholeStartedAt = performance.now();
  const whole = await route(plan.request);
  const wholeMs = performance.now() - wholeStartedAt;
  console.log(
    `\nвесь план одним запросом: ${whole.stats.distanceKm.toFixed(2)} км, ${Math.round(wholeMs)} мс`,
  );

  // 1. The same plan as a chain, to know the per-leg floor.
  const chainStartedAt = performance.now();
  const chain = await routeChain(points);
  const chainMs = performance.now() - chainStartedAt;
  const legMs = chain.map((leg) => leg.stats.distanceKm);
  console.log(
    `цепочка по одному участку: ${chainMs.toFixed(0)} мс, участки ${legMs.map((km) => km.toFixed(1)).join(" / ")} км`,
  );

  // 2. Step 1: the user accepts the first segment.
  const first = chain[0];
  if (!first) {
    throw new Error("no first leg");
  }
  const cursorPoint = first.geometry.at(-1);
  if (!cursorPoint) {
    throw new Error("empty geometry");
  }
  const cursor: Coordinates = { lat: cursorPoint[1], lon: cursorPoint[0] };

  // 3. naive: a fresh plan from the cursor, new vias.
  const remainingKm = TARGET_KM - first.stats.distanceKm;
  const fresh = buildLoopPlans(cursor, remainingKm, 1)[0];
  if (!fresh) {
    throw new Error("no fresh plan");
  }
  const naiveStartedAt = performance.now();
  const naive = await route(fresh.request);
  const naiveMs = performance.now() - naiveStartedAt;
  console.log(
    `\nnaive (новый план от курсора): ${naive.stats.distanceKm.toFixed(2)} км, ${Math.round(naiveMs)} мс, via=${fresh.request.via.map((point) => `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`).join(" | ")}`,
  );

  // 4. pinned: same absolute vias, remainder only.
  const restPoints = [cursor, ...points.slice(2)];
  const pinnedStartedAt = performance.now();
  const pinned = await routeChain(restPoints);
  const pinnedMs = performance.now() - pinnedStartedAt;
  const drift = endpointDrift(chain.slice(1), pinned);
  console.log(
    `pinned (те же via): ${pinned.length} участков, ${Math.round(pinnedMs)} мс, дрейф хвоста ${drift.toFixed(2)} м`,
  );

  // 5. cached: only the leg from the real cursor to the next via is new.
  const cacheStartedAt = performance.now();
  const bridge = await route(request(cursor, [], points[2] ?? cursor));
  const cacheMs = performance.now() - cacheStartedAt;
  console.log(
    `cached (пересчёт только стыка): ${Math.round(cacheMs)} мс, стык ${bridge.stats.distanceKm.toFixed(3)} км`,
  );

  console.log("\n=== Время одного участка ===");
  console.log(
    `запросов: ${timings.length}, медиана ${Math.round(median(timings))} мс, p95 ${Math.round(percentile(timings, 95))} мс`,
  );
}

void main();
