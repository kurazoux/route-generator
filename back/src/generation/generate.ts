import type { ScoredCandidate } from "../core";
import type { CandidatePlan } from "./plans";
import { buildGeneratedLinePlans, buildLinePlans, buildLoopPlans } from "./plans";
import { mapPool } from "./pool";
import { routePlan } from "./pipeline";
import { selectRoutes } from "./selection";
import type {
  GenerationDependencies,
  GenerationInput,
  GenerationResult,
  PlanDiagnostic,
  RejectedRoute,
} from "./types";

/** Extra directions tried beyond the requested variant count. */
const PLAN_OVERSCAN = 2;

/**
 * Maximum concurrent routing requests.
 *
 * The public BRouter server runs each routing job in a watchdog thread and
 * kills jobs when several heavy requests arrive at once, so plans are paced
 * instead of fired together.
 */
const ROUTING_CONCURRENCY = 2;

/**
 * Run the generation pipeline: plans → routing → features → constraints →
 * scoring → diversification.
 *
 * Plans are routed with bounded concurrency: with a real engine each leg is an
 * HTTP round trip, and the public BRouter server throttles bursts. Plan-level
 * failures are captured as warnings instead of aborting the whole request.
 */
export async function generateRoutes(
  input: GenerationInput,
  dependencies: GenerationDependencies,
): Promise<GenerationResult> {
  const planCount = Math.min(5, input.variants + PLAN_OVERSCAN);
  const plans: readonly CandidatePlan[] =
    input.shape === "loop"
      ? buildLoopPlans(input.start, input.targetKm, input.variants + PLAN_OVERSCAN, {
          profileId: input.routingProfileId,
          uniqueRoad: input.uniqueRoad,
          ...(input.end ? { turnaround: input.end } : {}),
        })
      : input.end
        ? buildLinePlans(input.start, input.end, planCount, input.routingProfileId)
        : buildGeneratedLinePlans(
            input.start,
            input.targetKm,
            planCount,
            input.routingProfileId,
          );

  const outcomes = await mapPool(plans, ROUTING_CONCURRENCY, (plan) =>
    routePlan(plan, input, dependencies),
  );

  const scored: ScoredCandidate[] = [];
  const rejected: RejectedRoute[] = [];
  const warnings: string[] = [];
  const planDiagnostics: PlanDiagnostic[] = [];

  for (const outcome of outcomes) {
    planDiagnostics.push(outcome.diagnostic);

    if (outcome.scored) {
      scored.push(outcome.scored);
    }
    if (outcome.rejected) {
      rejected.push(outcome.rejected);
    }
    if (outcome.warning) {
      warnings.push(outcome.warning);
    }
  }

  return {
    profile: input.profile,
    routes: selectRoutes(scored, input.variants, input.profile),
    rejected,
    warnings,
    diagnostics: {
      engine: dependencies.router.engine,
      plans: planDiagnostics,
    },
  };
}
