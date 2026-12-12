/**
 * HTTP contract of the routes API.
 *
 * These types mirror the backend response. They are intentionally local: the
 * frontend never imports backend code, only the JSON shape it returns.
 */

/** A WGS84 point. */
export interface Coordinates {
  readonly lat: number;
  readonly lon: number;
}

/** GeoJSON-style position: `[longitude, latitude]`. */
export type LonLat = readonly [lon: number, lat: number];

/** How the user moves. One mode per request. */
export type Activity = "walk" | "bike" | "car";

/** Routing engine that produced the geometry. */
export type RouteEngine = "demo" | "brouter";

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
  readonly weights: Readonly<Record<string, number>>;
}

/** Response metadata. */
export interface RouteResponseMeta {
  readonly apiVersion: "1.0";
  readonly requestId: string;
  readonly elapsedMs: number;
  readonly applied: AppliedPreferences;
}

/** Raw route statistics, available only with diagnostics. */
export interface RouteStats {
  readonly distanceKm: number;
  readonly durationMin: number;
  readonly elevationGainM: number;
  readonly elevationLossM: number;
  readonly maxGradientPct: number;
  readonly sustainedGradientPct?: number;
  readonly pavedRatio: number;
  readonly gravelRatio: number;
  readonly groundRatio: number;
  readonly unknownRatio: number;
  readonly busyRoadKm: number;
  readonly repeatedKm?: number;
  readonly repeatedShare?: number;
  readonly repeatedLongestM?: number;
  readonly stepsCount?: number;
  readonly ferryKm?: number;
  readonly privateKm?: number;
  readonly highwayClasses?: readonly string[];
}

/** One term of the score breakdown. */
export interface ScoreContribution {
  readonly feature: string;
  readonly label: string;
  readonly weight: number;
  readonly value: number;
  readonly contribution: number;
}

/** One route as seen by the developer. */
export interface DiagnosticRoute {
  readonly id: string;
  /** Raw score in `-1..1`. */
  readonly score: number;
  readonly features: Readonly<Record<string, number | undefined>>;
  readonly contributions: readonly ScoreContribution[];
  readonly stats: RouteStats;
}

/** Per-plan trace returned by the backend. */
export interface PlanDiagnostic {
  readonly planId: string;
  readonly status: "routed" | "rejected" | "failed";
  readonly engine: RouteEngine;
  readonly profileId: string;
  readonly viaCount: number;
  readonly attempts: number;
  readonly elapsedMs: number;
  readonly distanceKm?: number;
  readonly surface?: {
    readonly pavedRatio: number;
    readonly gravelRatio: number;
    readonly groundRatio: number;
    readonly unknownRatio: number;
  };
  readonly violationCodes?: readonly string[];
  readonly error?: string;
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

/** Loop variant of a route request. */
export interface LoopRoute {
  readonly shape: "loop";
  readonly start: Coordinates;
  /** Optional far point the loop must reach before returning to the start. */
  readonly end?: Coordinates;
  readonly targetKm: number;
  readonly toleranceKm?: number;
  /** Reject loops that retrace their own geometry. */
  readonly uniqueRoad?: boolean;
}

/** Point-to-point variant of a route request. */
export interface LineRoute {
  readonly shape: "line";
  readonly start: Coordinates;
  /** Fixed finish. When omitted the backend picks a destination itself. */
  readonly end?: Coordinates;
  /** Straight-line size of a generated finish, kilometres. */
  readonly targetKm?: number;
}

/** Request payload for `POST /routes`. */
export interface RouteRequest {
  readonly route: LoopRoute | LineRoute;
  readonly activity: Activity;
  readonly limits?: {
    readonly maxGradientPct?: number;
    readonly maxSteps?: number;
    readonly allowFerry?: boolean;
    readonly allowPrivate?: boolean;
  };
  readonly preferences?: {
    readonly presetId?: string;
    readonly weights?: Readonly<Record<string, number>>;
  };
  readonly output?: {
    readonly variants?: number;
    readonly diagnostics?: boolean;
  };
}

/** One weight of a preset. Labels live in `GET /features`. */
export interface PresetParameter {
  readonly feature: string;
  readonly weight: number;
}

/** A preset returned by `GET /presets`. */
export interface PresetView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly exploration: number;
  readonly parameters: readonly PresetParameter[];
}

/** Response of `GET /presets`. */
export interface PresetsResponse {
  readonly presets: readonly PresetView[];
  readonly default: PresetView;
}

/** Public feature metadata returned by `GET /features`. */
export interface FeatureView {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly group: string;
}

/** Response of `GET /features`. */
export interface FeaturesResponse {
  readonly features: readonly FeatureView[];
}

/** Response of `GET /health`. */
export interface HealthResponse {
  readonly status: string;
  readonly timestamp: string;
}

/** Field-addressed validation error. */
export interface ApiFieldIssue {
  readonly path: string;
  readonly message: string;
}

/** Stable error envelope returned by the backend. */
export interface ApiErrorPayload {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly fields?: readonly ApiFieldIssue[];
  };
}
