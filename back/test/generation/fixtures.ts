import { DEFAULT_PROFILE } from "../../src/core";
import { buildConstraints } from "../../src/generation/input";
import type {
  LineGenerationInput,
  LoopGenerationInput,
} from "../../src/generation/types";
import { routingProfileFor } from "../../src/routing/profile-map";

export const start = { lat: 44.4952, lon: 34.1663 };
export const end = { lat: 44.52, lon: 34.2 };

/** Build a valid loop input, with optional overrides. */
export function input(overrides: Partial<LoopGenerationInput> = {}): LoopGenerationInput {
  const targetKm = overrides.targetKm ?? 10;
  const toleranceKm = overrides.toleranceKm ?? 5;
  const activity = overrides.activity ?? "bike";
  const profile = overrides.profile ?? DEFAULT_PROFILE;
  const uniqueRoad = overrides.uniqueRoad ?? false;
  const constraints =
    overrides.constraints ??
    buildConstraints({ targetKm, toleranceKm, uniqueRoad }, {}, profile);

  return {
    shape: "loop",
    start,
    targetKm,
    toleranceKm,
    uniqueRoad,
    activity,
    routingProfileId: routingProfileFor(activity),
    constraints,
    profile,
    variants: 3,
    ...overrides,
  };
}

/** Build a valid point-to-point input, with optional overrides. */
export function lineInput(
  overrides: Partial<LineGenerationInput> = {},
): LineGenerationInput {
  const activity = overrides.activity ?? "bike";
  const profile = overrides.profile ?? DEFAULT_PROFILE;
  const constraints = overrides.constraints ?? buildConstraints({}, {}, profile);

  return {
    shape: "line",
    start,
    end,
    activity,
    routingProfileId: routingProfileFor(activity),
    constraints,
    profile,
    variants: 3,
    ...overrides,
  };
}
