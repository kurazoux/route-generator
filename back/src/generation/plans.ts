import {
  bearingDegrees,
  clamp,
  destinationPoint,
  haversineMeters,
  type Coordinates,
} from "../core";
import type { RouteLegRequest } from "./types";

/** Fields shared by loop and line proposals. */
interface BaseCandidatePlan {
  readonly id: string;
  readonly request: RouteLegRequest;
}

/** One proposed loop before routing. */
export interface LoopCandidatePlan extends BaseCandidatePlan {
  readonly kind: "loop";
  /** Position of this plan in the direction ring. */
  readonly index: number;
  /** Total number of directions in the ring. */
  readonly count: number;
  /** Radius multiplier applied on top of the base loop radius. */
  readonly scale: number;
  /** Number of intermediate points on the circle. */
  readonly viaCount: number;
  /** Turnaround point the loop must reach, when one was requested. */
  readonly turnaround?: Coordinates;
  /** Side of the start–turnaround line the circle centre sits on. */
  readonly side?: 1 | -1;
  /** Direction of travel around the circle. */
  readonly travel?: 1 | -1;
}

/** One proposed point-to-point route before routing. */
export interface LineCandidatePlan extends BaseCandidatePlan {
  readonly kind: "line";
  /** True when the finish was generated rather than supplied by the user. */
  readonly generatedEnd?: boolean;
}

/** A plan of either shape. */
export type CandidatePlan = LoopCandidatePlan | LineCandidatePlan;

/** Options for a single loop proposal. */
export interface LoopPlanOptions {
  /** Routing profile passed to the engine. Defaults to `trekking`. */
  readonly profileId?: string;
  /** Radius multiplier, used by adaptive distance correction. */
  readonly scale?: number;
  /** Intermediate points on the circle, `2..6`. */
  readonly viaCount?: number;
  /** Engine alternative index. */
  readonly alternativeIdx?: number;
  /** Explicit plan id, used when several configs share one direction ring. */
  readonly id?: string;
  /** Point the loop must reach before returning to the start. */
  readonly turnaround?: Coordinates;
  /** Side of the start–turnaround line the circle centre sits on. */
  readonly side?: 1 | -1;
  /** Direction of travel around the circle. */
  readonly travel?: 1 | -1;
}

/** Options for a set of loop proposals. */
export interface LoopPlansOptions {
  readonly profileId?: string;
  /**
   * Try more directions, radius scales and via counts to find a loop that does
   * not retrace itself.
   */
  readonly uniqueRoad?: boolean;
  /** Point the loop must reach before returning to the start. */
  readonly turnaround?: Coordinates;
}

/** Quarter points of a circle, relative to the start point on that circle. */
const DEFAULT_VIA_COUNT = 3;

/** Slight radius variation so one bad direction does not kill every variant. */
const RADIUS_SCALES = [1, 1.15, 0.9, 1.05, 0.95] as const;

/**
 * Grid used when the loop must not retrace itself.
 *
 * Every direction is tried with two radius/via configurations. Repeats are an
 * accident of how via points snap to the road network, so the second pass is
 * what usually finds a clean loop.
 */
const UNIQUE_DIRECTIONS = 8;
const UNIQUE_PLAN_CONFIGS = [
  { scale: 1, viaCount: 3 },
  { scale: 1.2, viaCount: 4 },
  { scale: 0.9, viaCount: 4 },
] as const;

/** Directions used for the extra unique configurations. */
const UNIQUE_EXTRA_CONFIG_DIRECTIONS = 4;

/**
 * Sides and travel directions tried when a loop must reach a turnaround.
 *
 * A circle through the start and the turnaround exists twice (one centre on
 * each side of the line) and can be walked two ways, which gives four genuinely
 * different loops before any radius variation.
 */
const TURNAROUND_COMBOS = [
  { side: 1, travel: 1 },
  { side: -1, travel: -1 },
  { side: 1, travel: -1 },
  { side: -1, travel: 1 },
] as const;

/**
 * Roads are longer than the straight circle they approximate. This factor
 * biases plans towards the requested distance; the hard distance constraint
 * and `geo.distanceFit` still do the final adjustment.
 */
const ROAD_SINUOSITY = 1.45;

/** Smallest sensible loop radius, metres. */
const MIN_RADIUS_M = 150;

/** Default straight-line size of an automatically generated finish, kilometres. */
const DEFAULT_LINE_TARGET_KM = 10;

/** Ignore a turnaround that is effectively the start point, metres. */
const MIN_TURNAROUND_M = 1;

/** Bearings sampled when the finish of a line has to be generated. */
const GENERATED_END_DIRECTIONS = 8;

/** Normalise an angle to `[0, 360)`. */
function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Largest detour for a point-to-point alternative, metres. */
const MAX_LINE_OFFSET_M = 5_000;

/** Smallest detour for a point-to-point alternative, metres. */
const MIN_LINE_OFFSET_M = 300;

/** Plan-level fields shared by every loop branch. */
function loopPlanBase(
  start: Coordinates,
  targetKm: number,
  index: number,
  count: number,
  scale: number,
  viaCount: number,
  via: readonly Coordinates[],
  options: LoopPlanOptions,
): LoopCandidatePlan {
  return {
    kind: "loop",
    id: options.id ?? `loop-${index + 1}`,
    index,
    count,
    scale,
    viaCount,
    ...(options.turnaround ? { turnaround: options.turnaround } : {}),
    ...(options.side ? { side: options.side } : {}),
    ...(options.travel ? { travel: options.travel } : {}),
    request: {
      shape: "loop",
      from: start,
      to: start,
      via,
      profileId: options.profileId ?? "trekking",
      targetDistanceKm: targetKm,
      alternativeIdx: options.alternativeIdx,
    },
  };
}

/**
 * Build a loop that must pass through a turnaround point.
 *
 * When the requested length is long enough for a circle through both points,
 * the route follows that circle and does not retrace itself. Otherwise it
 * becomes a "balloon": an access leg to the turnaround and a loop around it,
 * which necessarily walks the access leg twice. The latter is still the honest
 * answer to "reach this point and come back" when the distance is short.
 */
function buildTurnaroundLoopPlan(
  start: Coordinates,
  turnaround: Coordinates,
  targetKm: number,
  index: number,
  count: number,
  radiusM: number,
  viaCount: number,
  options: LoopPlanOptions,
): LoopCandidatePlan {
  const targetM = Math.max(500, targetKm * 1000);
  const distanceM = haversineMeters(start, turnaround);
  const bearing = bearingDegrees(start, turnaround);
  const side = options.side ?? 1;
  const travel = options.travel ?? 1;
  const halfwayM = distanceM / 2;

  if (radiusM >= halfwayM) {
    // A circle through both points: no retracing, length close to the target.
    const midpoint = destinationPoint(start, bearing, halfwayM);
    const heightM = Math.sqrt(Math.max(0, radiusM * radiusM - halfwayM * halfwayM));
    const center = destinationPoint(midpoint, bearing + side * 90, heightM);
    const startAngle = bearingDegrees(center, start);
    const endAngle = bearingDegrees(center, turnaround);
    const toEnd =
      travel === 1
        ? normalizeDegrees(endAngle - startAngle)
        : normalizeDegrees(startAngle - endAngle);
    const toStart = 360 - toEnd;
    const before = Math.max(0, Math.floor((viaCount - 1) / 2));
    const after = Math.max(0, viaCount - 1 - before);

    const via: Coordinates[] = [
      ...Array.from({ length: before }, (_, position) =>
        destinationPoint(
          center,
          startAngle + (travel * toEnd * (position + 1)) / (before + 1),
          radiusM,
        ),
      ),
      turnaround,
      ...Array.from({ length: after }, (_, position) =>
        destinationPoint(
          center,
          endAngle + (travel * toStart * (position + 1)) / (after + 1),
          radiusM,
        ),
      ),
    ];

    return loopPlanBase(
      start,
      targetKm,
      index,
      count,
      options.scale ?? 1,
      viaCount,
      via,
      { ...options, turnaround, side, travel },
    );
  }

  // Target is too short for a circle through both points. Put a balloon around
  // the turnaround: the access leg is walked twice, so `uniqueRoad` will
  // reject this shape, which is correct — a unique loop cannot reach farther
  // than its own diameter.
  const balloonRadiusM = Math.max(
    MIN_RADIUS_M,
    (targetM - 2 * distanceM) / (2 * Math.PI * ROAD_SINUOSITY - 2),
  );
  const entryBearing = bearingDegrees(turnaround, start);
  const points = Math.max(2, viaCount);
  const ring = Array.from({ length: points }, (_, position) =>
    destinationPoint(
      turnaround,
      entryBearing + (travel * 360 * position) / points,
      balloonRadiusM,
    ),
  );
  const first = ring[0];
  const via = first ? [...ring, first] : ring;

  return loopPlanBase(start, targetKm, index, count, options.scale ?? 1, viaCount, via, {
    ...options,
    turnaround,
    side,
    travel,
  });
}

/**
 * Build one loop proposal.
 *
 * The start lies on a circle; the route goes through evenly spaced points and
 * returns to the start. With a real router that yields a closed loop of roughly
 * the requested length. When a turnaround is supplied, the loop is built
 * around it instead of around the start alone.
 *
 * @param start Start and finish point.
 * @param targetKm Desired loop length in kilometres.
 * @param index Direction index in the ring.
 * @param count Number of directions in the ring.
 * @param options Profile, radius scale, via count and optional turnaround.
 */
export function buildLoopPlan(
  start: Coordinates,
  targetKm: number,
  index: number,
  count: number,
  options: LoopPlanOptions = {},
): LoopCandidatePlan {
  const safeCount = Math.max(1, Math.round(count));
  const safeIndex = ((index % safeCount) + safeCount) % safeCount;
  const targetM = Math.max(500, targetKm * 1000);
  const baseRadiusM = targetM / (2 * Math.PI * ROAD_SINUOSITY);
  const scale = options.scale ?? 1;
  const radiusM = Math.max(MIN_RADIUS_M, baseRadiusM * scale);
  const viaCount = Math.round(clamp(options.viaCount ?? DEFAULT_VIA_COUNT, 2, 6));

  if (
    options.turnaround &&
    haversineMeters(start, options.turnaround) > MIN_TURNAROUND_M
  ) {
    return buildTurnaroundLoopPlan(
      start,
      options.turnaround,
      targetKm,
      safeIndex,
      safeCount,
      radiusM,
      viaCount,
      { ...options, scale },
    );
  }

  const bearing = (360 / safeCount) * safeIndex;
  const center = destinationPoint(start, bearing, radiusM);
  const startBearing = bearingDegrees(center, start);
  const angleStep = 360 / (viaCount + 1);
  const via = Array.from({ length: viaCount }, (_, position) =>
    destinationPoint(center, startBearing + angleStep * (position + 1), radiusM),
  );

  return loopPlanBase(
    start,
    targetKm,
    safeIndex,
    safeCount,
    scale,
    viaCount,
    via,
    options,
  );
}

/**
 * Build loop proposals around a start point.
 *
 * @param start Start and finish point.
 * @param targetKm Desired loop length in kilometres.
 * @param variants Requested number of plans; unique loops allow more attempts.
 * @param options Profile, uniqueness intent and optional turnaround.
 */
export function buildLoopPlans(
  start: Coordinates,
  targetKm: number,
  variants: number,
  options: LoopPlansOptions = {},
): readonly LoopCandidatePlan[] {
  const count = Math.round(clamp(variants, 1, 5));

  if (options.turnaround) {
    if (options.uniqueRoad) {
      return UNIQUE_PLAN_CONFIGS.flatMap((config, configIndex) =>
        TURNAROUND_COMBOS.map((combo, comboIndex) =>
          buildLoopPlan(start, targetKm, comboIndex, TURNAROUND_COMBOS.length, {
            profileId: options.profileId,
            scale: config.scale,
            viaCount: config.viaCount,
            turnaround: options.turnaround,
            side: combo.side,
            travel: combo.travel,
            id: `loop-${comboIndex + 1}-${String.fromCharCode(97 + configIndex)}`,
          }),
        ),
      );
    }

    return Array.from({ length: count }, (_, index) => {
      const combo = TURNAROUND_COMBOS[index % TURNAROUND_COMBOS.length];
      return buildLoopPlan(start, targetKm, index, count, {
        profileId: options.profileId,
        scale: RADIUS_SCALES[index % RADIUS_SCALES.length] ?? 1,
        turnaround: options.turnaround,
        side: combo?.side,
        travel: combo?.travel,
      });
    });
  }

  if (options.uniqueRoad) {
    const [base, ...extras] = UNIQUE_PLAN_CONFIGS;

    const basePlans = Array.from({ length: UNIQUE_DIRECTIONS }, (_, index) =>
      buildLoopPlan(start, targetKm, index, UNIQUE_DIRECTIONS, {
        profileId: options.profileId,
        scale: base.scale,
        viaCount: base.viaCount,
        id: `loop-${index + 1}-a`,
      }),
    );

    const extraPlans = extras.flatMap((config, configIndex) =>
      Array.from({ length: UNIQUE_EXTRA_CONFIG_DIRECTIONS }, (_, offset) => {
        const index = UNIQUE_DIRECTIONS - UNIQUE_EXTRA_CONFIG_DIRECTIONS + offset;
        return buildLoopPlan(start, targetKm, index, UNIQUE_DIRECTIONS, {
          profileId: options.profileId,
          scale: config.scale,
          viaCount: config.viaCount,
          id: `loop-${index + 1}-${String.fromCharCode(98 + configIndex)}`,
        });
      }),
    );

    return [...basePlans, ...extraPlans];
  }

  return Array.from({ length: count }, (_, index) =>
    buildLoopPlan(start, targetKm, index, count, {
      profileId: options.profileId,
      scale: RADIUS_SCALES[index % RADIUS_SCALES.length] ?? 1,
    }),
  );
}

/** Relative detours used for point-to-point alternatives. */
const LINE_OFFSETS = [0, 0, 0.18, -0.18, 0.32] as const;

/** BRouter alternative index per line plan. */
const LINE_ALTERNATIVES = [0, 1, 0, 0, 0] as const;

/** Clamp a requested number of line plans into the supported range. */
function linePlanCount(variants: number): number {
  return Math.round(clamp(variants, 1, LINE_OFFSETS.length));
}

/**
 * Build point-to-point proposals between two fixed points.
 *
 * The first two plans ask the engine for different alternatives of the direct
 * route; the rest nudge the line sideways so the result set is not three copies
 * of the same road. There is no length target: the network decides.
 */
export function buildLinePlans(
  start: Coordinates,
  end: Coordinates,
  variants: number,
  profileId = "trekking",
): readonly LineCandidatePlan[] {
  const count = linePlanCount(variants);
  const directM = Math.max(1, haversineMeters(start, end));
  const bearing = bearingDegrees(start, end);
  const midpoint = destinationPoint(start, bearing, directM / 2);

  return Array.from({ length: count }, (_, index) => {
    const ratio = LINE_OFFSETS[index] ?? 0;
    const detourM =
      ratio === 0
        ? 0
        : Math.min(
            MAX_LINE_OFFSET_M,
            Math.max(MIN_LINE_OFFSET_M, directM * Math.abs(ratio)),
          );

    const via =
      detourM === 0
        ? []
        : [destinationPoint(midpoint, bearing + (ratio > 0 ? 90 : 270), detourM)];

    return {
      kind: "line",
      id: `line-${index + 1}`,
      request: {
        shape: "line",
        from: start,
        to: end,
        via,
        profileId,
        targetDistanceKm: directM / 1000,
        alternativeIdx: LINE_ALTERNATIVES[index] ?? 0,
      },
    };
  });
}

/**
 * Build point-to-point proposals when the user did not pick a finish.
 *
 * The finish is generated on a ring around the start at `targetKm` straight-line
 * distance, and each plan takes a different bearing so at least one direction
 * leaves the settlement instead of dead-ending in water or a closed valley.
 * The network still decides the real length.
 *
 * @param start Start point.
 * @param targetKm Straight-line size of the generated finish, kilometres.
 * @param variants Number of plans to propose.
 * @param profileId Routing profile.
 */
export function buildGeneratedLinePlans(
  start: Coordinates,
  targetKm: number | undefined,
  variants: number,
  profileId = "trekking",
): readonly LineCandidatePlan[] {
  const count = linePlanCount(variants);
  const distanceKm = Math.max(0.5, targetKm ?? DEFAULT_LINE_TARGET_KM);
  const distanceM = distanceKm * 1000;
  const step = GENERATED_END_DIRECTIONS / count;

  return Array.from({ length: count }, (_, index) => {
    const ringIndex = Math.round(index * step) % GENERATED_END_DIRECTIONS;
    const bearing = (360 / GENERATED_END_DIRECTIONS) * ringIndex;
    const end = destinationPoint(start, bearing, distanceM);

    return {
      kind: "line",
      id: `line-${index + 1}`,
      generatedEnd: true,
      request: {
        shape: "line",
        from: start,
        to: end,
        via: [],
        profileId,
        targetDistanceKm: distanceKm,
        alternativeIdx: 0,
      },
    };
  });
}
