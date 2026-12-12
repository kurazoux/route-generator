import type {
  ConstraintViolation,
  Coordinates,
  FeatureVector,
  LonLat,
  RouteCandidate,
  RouteConstraints,
  RouteStats,
  ScoreContribution,
  WeightProfile,
} from "../core";

/** How the user moves. One mode, one routing profile. */
export type Activity = "walk" | "bike" | "car";

/** Routing engine currently producing geometry. */
export type RouteEngine = "demo" | "brouter";

/** Shape of the requested route. */
export type RouteShape = "loop" | "line";

/** Fields shared by every generation input, regardless of shape. */
interface BaseGenerationInput {
  readonly start: Coordinates;
  readonly activity: Activity;
  /** Engine profile resolved from `activity`, e.g. `trekking`. */
  readonly routingProfileId: string;
  readonly constraints: RouteConstraints;
  readonly profile: WeightProfile;
  readonly variants: number;
}

/** A closed loop of approximately the requested length. */
export interface LoopGenerationInput extends BaseGenerationInput {
  readonly shape: "loop";
  /** Desired loop length in kilometres. */
  readonly targetKm: number;
  /** Allowed deviation from `targetKm`, kilometres. */
  readonly toleranceKm: number;
  /** Optional desired elevation gain, metres. */
  readonly targetGainM?: number;
  /** Reject loops that retrace their own geometry. */
  readonly uniqueRoad: boolean;
  /** Optional far point the loop must reach before returning to the start. */
  readonly end?: Coordinates;
}

/** A point-to-point route; distance is whatever the network dictates. */
export interface LineGenerationInput extends BaseGenerationInput {
  readonly shape: "line";
  /** Fixed finish, if the user set one. */
  readonly end?: Coordinates;
  /** Straight-line size of an automatically generated finish, kilometres. */
  readonly targetKm?: number;
}

/**
 * Validated, engine-agnostic input of the generation pipeline.
 *
 * The HTTP layer builds this from the public contract; the pipeline never sees
 * request DTOs, raw limits or preset ids. The union keeps shape-specific fields
 * from leaking into the wrong branch.
 */
export type GenerationInput = LoopGenerationInput | LineGenerationInput;

/** Input for one leg of a route. */
export interface RouteLegRequest {
  readonly shape: RouteShape;
  readonly from: Coordinates;
  readonly to: Coordinates;
  /** Intermediate points; empty means a direct leg. */
  readonly via: readonly Coordinates[];
  /** Routing profile id, e.g. `trekking`, `hiking`. */
  readonly profileId: string;
  /** Rough target length, used by loop builders. */
  readonly targetDistanceKm: number;
  /** BRouter alternative index, `0..3`. */
  readonly alternativeIdx?: number;
}

/** Surface bucket used by feature extraction. */
export type SurfaceClass = "paved" | "gravel" | "ground" | "unknown";

/**
 * One tag-homogeneous piece of a routed leg.
 *
 * BRouter reports way tags per segment; keeping them around lets the evaluator
 * derive gradient distribution and surface features without re-parsing the raw
 * engine response.
 */
export interface RouteSegment {
  /** Length of the segment in metres. */
  readonly distanceM: number;
  /** Signed gradient in percent, positive uphill. */
  readonly gradientPct: number;
  /** OSM `highway=*` value, when known. */
  readonly highway?: string;
  readonly surface: SurfaceClass;
  /** Whether the segment is a road with fast motor traffic. */
  readonly busy: boolean;
  readonly steps: boolean;
  readonly privateAccess: boolean;
  readonly ferry: boolean;
}

/** Smoothed gradient sample used for robust steepness checks. */
export interface GradientWindow {
  /** Window centre distance from the start, metres. */
  readonly distanceM: number;
  /** Absolute gradient over the window, percent. */
  readonly gradientPct: number;
}

/** A routed leg with geometry and raw statistics. */
export interface RouteLeg {
  readonly geometry: readonly LonLat[];
  readonly stats: RouteStats;
  readonly wayIds: readonly number[];
  /** Parsed tag segments; absent for synthetic routes. */
  readonly segments?: readonly RouteSegment[];
  /** Smoothed gradient samples; absent for synthetic routes. */
  readonly gradientWindows?: readonly GradientWindow[];
}

/** Builds route geometry. */
export interface Router {
  readonly engine: RouteEngine;
  route(request: RouteLegRequest): Promise<RouteLeg>;
}

/** Input for feature extraction along a route. */
export interface RouteEvaluationInput {
  readonly geometry: readonly LonLat[];
  readonly stats: RouteStats;
  readonly wayIds: readonly number[];
  /** Tag segments when the engine provides them. */
  readonly segments?: readonly RouteSegment[];
  /** Gradient threshold for the steep-fraction feature, percent. */
  readonly maxGradientPct?: number;
}

/** Extracts a normalised feature vector for a route. */
export interface RouteEvaluator {
  readonly engine: RouteEngine;
  evaluate(input: RouteEvaluationInput): Promise<FeatureVector>;
}

/** Dependencies of the generation pipeline. */
export interface GenerationDependencies {
  readonly router: Router;
  readonly evaluator: RouteEvaluator;
}

/** A route with its score and explanation. */
export interface RankedRoute {
  readonly candidate: RouteCandidate;
  /** Final score in `-1..1`. */
  readonly score: number;
  readonly contributions: readonly ScoreContribution[];
  /** Short human-readable reasons, most impactful first. */
  readonly reasons: readonly string[];
}

/** A candidate that failed hard constraints. */
export interface RejectedRoute {
  readonly planId: string;
  readonly violations: readonly ConstraintViolation[];
}

/** Final status of one candidate plan. */
export type PlanStatus = "routed" | "rejected" | "failed";

/**
 * Per-plan trace of a generation run.
 *
 * This is the developer-facing half of the response: it shows what was tried,
 * which engine handled it, how long it took and why a plan did not survive.
 */
export interface PlanDiagnostic {
  readonly planId: string;
  readonly status: PlanStatus;
  readonly engine: RouteEngine;
  readonly profileId: string;
  readonly viaCount: number;
  /**
   * Planning attempts: the initial route plus at most one distance
   * correction. Transport-level retries inside the router are not counted.
   */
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

/** Diagnostics attached to every generation result. */
export interface GenerationDiagnostics {
  readonly engine: RouteEngine;
  /** Plans in the order they were proposed. */
  readonly plans: readonly PlanDiagnostic[];
}

/** Result of one generation run. */
export interface GenerationResult {
  readonly profile: WeightProfile;
  readonly routes: readonly RankedRoute[];
  readonly rejected: readonly RejectedRoute[];
  readonly warnings: readonly string[];
  readonly diagnostics: GenerationDiagnostics;
}
