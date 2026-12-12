import { randomUUID } from "node:crypto";
import {
  clamp,
  round,
  type FeatureId,
  type FeatureVector,
  type LonLat,
  type RouteStats,
  type ScoreContribution,
} from "../core";
import type {
  Activity,
  GenerationInput,
  GenerationResult,
  PlanDiagnostic,
  RankedRoute,
  RouteEngine,
} from "../generation/types";

/** Surface shares of a route, normalised to `0..1`. */
export interface RouteSurfaceSummary {
  readonly pavedShare: number;
  readonly gravelShare: number;
  readonly groundShare: number;
  readonly unknownShare: number;
}

/** User-facing route statistics. */
export interface RouteSummary {
  readonly distanceKm: number;
  readonly durationMin: number;
  readonly ascentM: number;
  readonly descentM: number;
  /** Share of the route that retraces earlier geometry, `0..1`. */
  readonly repeatedShare?: number;
  readonly surface: RouteSurfaceSummary;
}

/** One route in the public response. */
export interface RouteResult {
  readonly id: string;
  /** Match with the applied preferences, `0..1`. */
  readonly match: number;
  readonly summary: RouteSummary;
  readonly geometry: readonly LonLat[];
  readonly reasons: readonly string[];
  readonly warnings: readonly string[];
}

/** Preferences actually applied to a response. */
export interface AppliedPreferences {
  readonly activity: Activity;
  readonly presetId: string;
  readonly weights: Readonly<Partial<Record<FeatureId, number>>>;
}

/** Response metadata. */
export interface RouteResponseMeta {
  readonly apiVersion: "1.0";
  readonly requestId: string;
  readonly elapsedMs: number;
  readonly applied: AppliedPreferences;
}

/** One route as seen by the developer. */
export interface DiagnosticRoute {
  readonly id: string;
  /** Raw score in `-1..1`. */
  readonly score: number;
  readonly features: FeatureVector;
  readonly contributions: readonly ScoreContribution[];
  readonly stats: RouteStats;
}

/** Developer-facing half of the response. */
export interface Diagnostics {
  readonly engine: RouteEngine;
  readonly routingProfile: string;
  readonly plans: readonly PlanDiagnostic[];
  readonly routes: readonly DiagnosticRoute[];
}

/** Response of `POST /routes`. */
export interface RouteResponse {
  readonly meta: RouteResponseMeta;
  readonly routes: readonly RouteResult[];
  readonly notes: readonly string[];
  readonly diagnostics?: Diagnostics;
}

/** Map a raw `-1..1` score onto the public `0..1` match scale. */
export function toMatch(score: number): number {
  return round(clamp((score + 1) / 2, 0, 1), 3);
}

/** Convert route statistics into the public summary block. */
function toSummary(stats: RouteStats): RouteSummary {
  return {
    distanceKm: round(stats.distanceKm, 2),
    durationMin: Math.round(stats.durationMin),
    ascentM: Math.round(stats.elevationGainM),
    descentM: Math.round(stats.elevationLossM),
    ...(stats.repeatedShare !== undefined
      ? { repeatedShare: round(stats.repeatedShare, 3) }
      : {}),
    surface: {
      pavedShare: round(stats.pavedRatio, 3),
      gravelShare: round(stats.gravelRatio, 3),
      groundShare: round(stats.groundRatio, 3),
      unknownShare: round(stats.unknownRatio, 3),
    },
  };
}

/**
 * Caveats that belong to a single route.
 *
 * Only measured facts are reported: a high unknown share is a statement about
 * missing data, not a guess about the actual surface.
 */
function routeWarnings(route: RankedRoute): readonly string[] {
  const warnings: string[] = [];
  const { stats } = route.candidate;

  if (stats.unknownRatio >= 0.5) {
    warnings.push("Покрытие большей части маршрута неизвестно.");
  }

  if (stats.repeatedShare !== undefined && stats.repeatedShare >= 0.1) {
    warnings.push(
      `Маршрут повторно проходит ${Math.round(stats.repeatedShare * 100)}% пути.`,
    );
  }

  return warnings;
}

/** Explain why the result set is smaller than requested. */
function buildNotes(result: GenerationResult, input: GenerationInput): readonly string[] {
  const notes: string[] = [...result.warnings];

  for (const rejected of result.rejected) {
    const text = rejected.violations.map((violation) => violation.message).join("; ");
    notes.push(`${rejected.planId}: ${text}`);
  }

  if (input.shape === "line" && !input.end) {
    notes.push("Финиш выбран автоматически: у каждого варианта своя конечная точка.");
  }

  if (result.routes.length === 0) {
    notes.push("Ни один кандидат не прошёл ограничения.");

    if (input.shape === "loop" && input.uniqueRoad) {
      if (input.end) {
        notes.push(
          "Уникальной петли через точку разворота не нашлось: при такой длине её нельзя пройти без повторного участка.",
        );
      } else {
        notes.push("Уникальных петель без заметных повторов не нашлось.");
      }
    } else if (input.shape === "loop" && input.end) {
      notes.push(
        "Петля через точку разворота не уложилась в ограничения по длине или покрытию.",
      );
    }
  } else if (result.routes.length < input.variants) {
    notes.push(`Найдено ${result.routes.length} из ${input.variants} вариантов.`);
  }

  return notes;
}

/** Build the developer-facing route entries in public route order. */
function buildDiagnosticRoutes(
  routes: readonly RankedRoute[],
): readonly DiagnosticRoute[] {
  return routes.map((route) => ({
    id: route.candidate.id,
    score: route.score,
    features: route.candidate.features,
    contributions: route.contributions,
    stats: route.candidate.stats,
  }));
}

/**
 * Assemble the public response from a pipeline result.
 *
 * Public fields and diagnostics are built from the same ordered route list, so
 * a client can always correlate `routes[i].id` with `diagnostics.routes[i].id`.
 *
 * @param requestId Overridable for deterministic tests.
 */
export function buildRouteResponse(
  result: GenerationResult,
  input: GenerationInput,
  elapsedMs: number,
  diagnosticsEnabled: boolean,
  requestId: string = randomUUID(),
): RouteResponse {
  const routes: readonly RouteResult[] = result.routes.map((route) => ({
    id: route.candidate.id,
    match: toMatch(route.score),
    summary: toSummary(route.candidate.stats),
    geometry: route.candidate.geometry,
    reasons: route.reasons,
    warnings: routeWarnings(route),
  }));

  return {
    meta: {
      apiVersion: "1.0",
      requestId,
      elapsedMs,
      applied: {
        activity: input.activity,
        presetId: input.profile.id,
        weights: input.profile.weights,
      },
    },
    routes,
    notes: buildNotes(result, input),
    ...(diagnosticsEnabled
      ? {
          diagnostics: {
            engine: result.diagnostics.engine,
            routingProfile: input.routingProfileId,
            plans: result.diagnostics.plans,
            routes: buildDiagnosticRoutes(result.routes),
          },
        }
      : {}),
  };
}
