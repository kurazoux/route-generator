import { z } from "zod";
import { FEATURE_META, type FeatureId } from "../core";

/** Closed vocabulary of feature ids accepted in weight overrides. */
const FEATURE_IDS = Object.keys(FEATURE_META) as [FeatureId, ...FeatureId[]];

export const FeatureIdSchema = z.enum(FEATURE_IDS);

const PointSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const LoopRouteSchema = z.strictObject({
  shape: z.literal("loop"),
  start: PointSchema,
  /** Optional far point the loop must reach before returning to the start. */
  end: PointSchema.optional(),
  targetKm: z.number().positive(),
  toleranceKm: z.number().nonnegative().default(5),
  /** Reject loops that retrace their own geometry. */
  uniqueRoad: z.boolean().default(false),
});

const LineRouteSchema = z.strictObject({
  shape: z.literal("line"),
  start: PointSchema,
  /** Fixed finish. When absent the backend picks a destination itself. */
  end: PointSchema.optional(),
  /**
   * Straight-line size of an automatically generated finish, kilometres.
   * Ignored when `end` is present.
   */
  targetKm: z.number().positive().optional(),
});

const RouteShapeSchema = z.discriminatedUnion("shape", [
  LoopRouteSchema,
  LineRouteSchema,
]);

export const ActivitySchema = z.enum(["walk", "bike", "car"]);

const LimitsSchema = z.strictObject({
  maxGradientPct: z.number().min(0).max(40).optional(),
  maxSteps: z.number().int().nonnegative().optional(),
  allowFerry: z.boolean().optional(),
  allowPrivate: z.boolean().optional(),
});

const PreferencesSchema = z.strictObject({
  presetId: z.string().min(1).optional(),
  weights: z.partialRecord(FeatureIdSchema, z.number()).optional(),
});

const OutputSchema = z.strictObject({
  variants: z.number().int().min(1).max(5).default(3),
  diagnostics: z.boolean().default(false),
});

/** Canonical request schema. This is the only place untrusted input is parsed. */
export const RouteRequestSchema = z.strictObject({
  route: RouteShapeSchema,
  activity: ActivitySchema,
  limits: LimitsSchema.optional(),
  preferences: PreferencesSchema.optional(),
  output: OutputSchema.default({ variants: 3, diagnostics: false }),
});

/** Validated route request. */
export type RouteRequest = z.infer<typeof RouteRequestSchema>;

/** Loop variant of a route request. */
export type LoopRouteRequest = z.infer<typeof LoopRouteSchema>;

/** One invalid field at the HTTP boundary. */
export interface FieldIssue {
  readonly path: string;
  readonly message: string;
}

/** Discriminated result of a boundary parse. */
export type ParseResult =
  | { readonly ok: true; readonly data: RouteRequest }
  | { readonly ok: false; readonly fields: readonly FieldIssue[] };

/** Render a Zod path, keeping feature ids readable inside `weights`. */
function formatPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) {
    return "(root)";
  }

  if (path[0] === "preferences" && path[1] === "weights" && path.length > 2) {
    return `preferences.weights["${path.slice(2).join(".")}"]`;
  }

  return path.map(String).join(".");
}

/** True when the issue is an unknown feature id in `preferences.weights`. */
function isUnknownWeightKey(
  issue: z.core.$ZodIssue,
): issue is z.core.$ZodIssueUnrecognizedKeys {
  return (
    issue.code === "unrecognized_keys" &&
    issue.path.length === 2 &&
    issue.path[0] === "preferences" &&
    issue.path[1] === "weights"
  );
}

/**
 * Parse an untrusted payload into a `RouteRequest`.
 *
 * Keeps Zod out of controllers: callers receive field-addressed issues that the
 * client can map back to form inputs. Unknown weight keys are expanded into one
 * issue per key, so a form can highlight the exact field.
 */
export function parseRouteRequest(input: unknown): ParseResult {
  const result = RouteRequestSchema.safeParse(input);
  if (result.success) {
    return { ok: true, data: result.data };
  }

  const fields = result.error.issues.flatMap((issue): FieldIssue[] => {
    if (isUnknownWeightKey(issue)) {
      return issue.keys.map((key) => ({
        path: `preferences.weights["${key}"]`,
        message: `неизвестная характеристика: ${key}`,
      }));
    }

    return [{ path: formatPath(issue.path), message: issue.message }];
  });

  return { ok: false, fields };
}
