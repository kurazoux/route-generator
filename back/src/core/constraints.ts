import type { RouteStats } from "./types";
import { round } from "./utils";

/**
 * Hard constraints that are applied as filters before scoring.
 *
 * Hard constraints are never encoded as negative weights: a route that violates
 * one is not "less suitable", it is invalid.
 */
export interface RouteConstraints {
  /** Inclusive allowed distance range in kilometres. */
  readonly distanceKm?: readonly [min: number, max: number];
  /** Inclusive allowed duration range in minutes. */
  readonly durationMin?: readonly [min: number, max: number];
  /** Reject routes with a steeper segment than this. */
  readonly maxGradientPct?: number;
  /** Reject routes that touch any of these OSM highway classes. */
  readonly avoidHighwayClasses?: readonly string[];
  /** Allow `access=private/no` segments. Defaults to `false`. */
  readonly allowPrivate?: boolean;
  /** Allow ferry segments. Defaults to `false`. */
  readonly allowFerry?: boolean;
  /** Reject routes with more than this many stairways. */
  readonly maxSteps?: number;
  /**
   * Reject routes with a contiguous retraced stretch longer than this, metres.
   *
   * Short overlaps at intersections are unavoidable; a repeated road is a long
   * run. `undefined` turns the check off.
   */
  readonly maxRepeatRunM?: number;
}

/** Machine-readable violation reason. */
export type ConstraintViolationCode =
  | "distance"
  | "duration"
  | "gradient"
  | "avoided_class"
  | "private_access"
  | "ferry"
  | "steps"
  | "repeated_geometry";

/** A single hard-constraint violation. */
export interface ConstraintViolation {
  readonly code: ConstraintViolationCode;
  readonly message: string;
}

/**
 * Check a route against hard constraints.
 *
 * Returns an empty array when the route is valid. The function is pure and has
 * no side effects, which makes it trivial to test.
 */
export function checkConstraints(
  stats: RouteStats,
  constraints: RouteConstraints = {},
): readonly ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  if (constraints.distanceKm) {
    const [min, max] = constraints.distanceKm;
    if (stats.distanceKm < min || stats.distanceKm > max) {
      violations.push({
        code: "distance",
        message: `Дистанция ${round(stats.distanceKm, 1)} км вне диапазона ${min}–${max} км`,
      });
    }
  }

  if (constraints.durationMin) {
    const [min, max] = constraints.durationMin;
    if (stats.durationMin < min || stats.durationMin > max) {
      violations.push({
        code: "duration",
        message: `Время ${round(stats.durationMin, 0)} мин вне диапазона ${min}–${max} мин`,
      });
    }
  }

  const gradientPct = stats.sustainedGradientPct ?? stats.maxGradientPct;
  if (
    constraints.maxGradientPct !== undefined &&
    gradientPct > constraints.maxGradientPct
  ) {
    violations.push({
      code: "gradient",
      message: `Устойчивый уклон ${round(gradientPct, 1)}% превышает максимум ${constraints.maxGradientPct}%`,
    });
  }

  const avoided = constraints.avoidHighwayClasses;
  if (avoided && avoided.length > 0 && stats.highwayClasses) {
    const hits = stats.highwayClasses.filter((highwayClass) =>
      avoided.includes(highwayClass),
    );
    if (hits.length > 0) {
      violations.push({
        code: "avoided_class",
        message: `Маршрут задевает запрещённые классы дорог: ${hits.join(", ")}`,
      });
    }
  }

  if (!constraints.allowPrivate && (stats.privateKm ?? 0) > 0) {
    violations.push({
      code: "private_access",
      message: "Маршрут проходит через приватные территории",
    });
  }

  if (!constraints.allowFerry && (stats.ferryKm ?? 0) > 0) {
    violations.push({
      code: "ferry",
      message: "Маршрут использует паром",
    });
  }

  if (
    constraints.maxSteps !== undefined &&
    (stats.stepsCount ?? 0) > constraints.maxSteps
  ) {
    violations.push({
      code: "steps",
      message: `Лестниц ${stats.stepsCount ?? 0}, максимум ${constraints.maxSteps}`,
    });
  }

  const longestRepeatM = stats.repeatedLongestM;
  if (
    constraints.maxRepeatRunM !== undefined &&
    longestRepeatM !== undefined &&
    longestRepeatM > constraints.maxRepeatRunM
  ) {
    violations.push({
      code: "repeated_geometry",
      message: `Маршрут повторно проходит участок ${Math.round(longestRepeatM)} м (максимум ${constraints.maxRepeatRunM} м)`,
    });
  }

  return violations;
}

/** True when the route satisfies every hard constraint. */
export function satisfiesConstraints(
  stats: RouteStats,
  constraints: RouteConstraints = {},
): boolean {
  return checkConstraints(stats, constraints).length === 0;
}
