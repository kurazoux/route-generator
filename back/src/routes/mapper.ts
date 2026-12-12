import { getProfileById } from "../core";
import { buildConstraints, resolveProfile } from "../generation/input";
import type { GenerationInput } from "../generation/types";
import { routingProfileFor } from "../routing/profile-map";
import type { RouteRequest } from "./dto";

/** Why a validated request cannot be executed. */
export interface MapFailure {
  readonly ok: false;
  readonly reason: "unknown_preset";
  readonly presetId: string;
}

/** Result of translating the public contract into pipeline input. */
export type MapRouteResult =
  { readonly ok: true; readonly input: GenerationInput } | MapFailure;

/**
 * Translate the public contract into the engine-agnostic pipeline input.
 *
 * This is the only place where contract blocks (`route`, `activity`, `limits`,
 * `preferences`) become domain values. Nothing downstream knows about preset
 * ids, BRouter profile names or request DTOs.
 */
export function buildGenerationInput(request: RouteRequest): MapRouteResult {
  const presetId = request.preferences?.presetId;
  if (presetId !== undefined && !getProfileById(presetId)) {
    return { ok: false, reason: "unknown_preset", presetId };
  }

  const profile = resolveProfile(request.preferences);
  const limits = request.limits ?? {};
  const common = {
    start: request.route.start,
    activity: request.activity,
    routingProfileId: routingProfileFor(request.activity),
    profile,
    variants: request.output.variants,
  } as const;

  if (request.route.shape === "line") {
    const { end, targetKm } = request.route;
    return {
      ok: true,
      input: {
        ...common,
        shape: "line",
        ...(end ? { end } : {}),
        ...(targetKm !== undefined ? { targetKm } : {}),
        constraints: buildConstraints({}, limits, profile),
      },
    };
  }

  const { targetKm, toleranceKm, uniqueRoad, end } = request.route;

  return {
    ok: true,
    input: {
      ...common,
      shape: "loop",
      targetKm,
      toleranceKm,
      uniqueRoad,
      ...(end ? { end } : {}),
      constraints: buildConstraints(
        { targetKm, toleranceKm, uniqueRoad },
        limits,
        profile,
      ),
    },
  };
}
