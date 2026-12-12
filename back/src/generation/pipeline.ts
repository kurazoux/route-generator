import {
  checkConstraints,
  clamp,
  measureRepetition,
  round,
  scoreRoute,
  type FeatureVector,
  type RouteCandidate,
  type RouteStats,
  type ScoredCandidate,
} from "../core";
import { buildLoopPlan, type CandidatePlan } from "./plans";
import { fitFeatures } from "./input";
import type {
  GenerationDependencies,
  GenerationInput,
  PlanDiagnostic,
  RejectedRoute,
} from "./types";

/** Bounds for one adaptive distance correction. */
const RETRY_SCALE_MIN = 0.65;
const RETRY_SCALE_MAX = 1.55;

/** Result of routing and evaluating one plan. */
export interface PlanOutcome {
  readonly diagnostic: PlanDiagnostic;
  readonly scored?: ScoredCandidate;
  readonly rejected?: RejectedRoute;
  readonly warning?: string;
}

/** True when `candidate` is closer to the target than `current`. */
function isCloserToTarget(candidate: number, current: number, target: number): boolean {
  return Math.abs(candidate - target) < Math.abs(current - target);
}

/** Compact surface summary for the debug trace. */
function surfaceSummary(stats: RouteStats): PlanDiagnostic["surface"] {
  return {
    pavedRatio: stats.pavedRatio,
    gravelRatio: stats.gravelRatio,
    groundRatio: stats.groundRatio,
    unknownRatio: stats.unknownRatio,
  };
}

/**
 * Route one plan and evaluate it.
 *
 * The circle radius is only an estimate, so a leg that misses the hard distance
 * range is retried once with a corrected scale; the closer leg wins. The retry
 * is an optimisation, not a requirement: if it fails, the original leg is kept.
 */
export async function routePlan(
  plan: CandidatePlan,
  input: GenerationInput,
  dependencies: GenerationDependencies,
): Promise<PlanOutcome> {
  const startedAt = performance.now();
  let attempts = 0;

  try {
    attempts += 1;
    let leg = await dependencies.router.route(plan.request);

    if (input.shape === "loop" && plan.kind === "loop") {
      const distanceRange = input.constraints.distanceKm;
      if (distanceRange) {
        const [minKm, maxKm] = distanceRange;
        if (leg.stats.distanceKm < minKm || leg.stats.distanceKm > maxKm) {
          const ratio = clamp(
            input.targetKm / Math.max(leg.stats.distanceKm, 0.1),
            RETRY_SCALE_MIN,
            RETRY_SCALE_MAX,
          );
          const retryPlan = buildLoopPlan(
            input.start,
            input.targetKm,
            plan.index,
            plan.count,
            {
              profileId: plan.request.profileId,
              scale: plan.scale * ratio,
              viaCount: plan.viaCount,
              alternativeIdx: plan.request.alternativeIdx,
              turnaround: plan.turnaround,
              side: plan.side,
              travel: plan.travel,
            },
          );

          attempts += 1;
          try {
            const retryLeg = await dependencies.router.route(retryPlan.request);
            if (
              isCloserToTarget(
                retryLeg.stats.distanceKm,
                leg.stats.distanceKm,
                input.targetKm,
              )
            ) {
              leg = retryLeg;
            }
          } catch {
            // Keep the original leg; a failed correction is not fatal.
          }
        }
      }
    }

    const repetition = measureRepetition(leg.geometry, {
      closed: input.shape === "loop",
    });
    const stats: RouteStats = {
      ...leg.stats,
      repeatedKm: round(repetition.repeatedDistanceM / 1000, 3),
      repeatedShare: round(repetition.reusedShare, 4),
      repeatedLongestM: Math.round(repetition.longestRepeatM),
    };

    const evaluated = await dependencies.evaluator.evaluate({
      geometry: leg.geometry,
      stats,
      wayIds: leg.wayIds,
      segments: leg.segments,
      maxGradientPct: input.constraints.maxGradientPct,
    });

    const elapsedMs = Math.round(performance.now() - startedAt);
    const violations = checkConstraints(stats, input.constraints);
    const base = {
      planId: plan.id,
      engine: dependencies.router.engine,
      profileId: plan.request.profileId,
      viaCount: plan.request.via.length,
      attempts,
      elapsedMs,
      distanceKm: stats.distanceKm,
      surface: surfaceSummary(stats),
    } as const;

    if (violations.length > 0) {
      return {
        diagnostic: {
          ...base,
          status: "rejected",
          violationCodes: violations.map((violation) => violation.code),
        },
        rejected: { planId: plan.id, violations },
      };
    }

    const fit =
      input.shape === "loop"
        ? fitFeatures(stats, {
            targetKm: input.targetKm,
            toleranceKm: input.toleranceKm,
            targetGainM: input.targetGainM,
          })
        : {};

    const features: FeatureVector = { ...evaluated, ...fit };

    const candidate: RouteCandidate = {
      id: plan.id,
      features,
      stats,
      wayIds: leg.wayIds,
      geometry: leg.geometry,
    };

    return {
      diagnostic: { ...base, status: "routed" },
      scored: { candidate, score: scoreRoute(features, input.profile) },
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    return {
      diagnostic: {
        planId: plan.id,
        status: "failed",
        engine: dependencies.router.engine,
        profileId: plan.request.profileId,
        viaCount: plan.request.via.length,
        attempts,
        elapsedMs: Math.round(performance.now() - startedAt),
        error: reason,
      },
      warning: `Вариант ${plan.id} не построен: ${reason}`,
    };
  }
}
