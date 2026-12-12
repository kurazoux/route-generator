/** Attributes that can be inferred by the enrichment module. */
export type EnrichedAttribute = "surface" | "lit" | "busy";

/** A single inferred attribute for an OSM way. */
export interface EnrichedWay {
  readonly wayId: number;
  readonly attribute: EnrichedAttribute;
  readonly value: string;
  /** Calibrated confidence in `0..1`. */
  readonly confidence: number;
  /** Identifier of the rule that produced the value. */
  readonly ruleId: string;
}

/**
 * Read access to enriched data.
 *
 * Implementations read the sidecar built by the enrichment pipeline
 * (`docs/ENRICHMENT.md`). Inferred data never goes back into OSM.
 */
export interface EnrichmentLookup {
  lookup(wayIds: readonly number[]): Promise<readonly EnrichedWay[]>;
}

/** Spatial and thematic context available when evaluating a way. */
export interface WayContext {
  /** Dominant land use around the way, e.g. `forest`, `farmland`. */
  readonly landuse?: string;
  /** Dominant natural area around the way, e.g. `water`, `wetland`. */
  readonly natural?: string;
  /** Normalised settlement density, `0..1`. */
  readonly settlementDensity?: number;
  /** Distance to the nearest water body in metres. */
  readonly distanceToWaterM?: number;
}

/** Input for a single rule evaluation. */
export interface EnrichmentInput {
  readonly wayId: number;
  readonly tags: Readonly<Record<string, string>>;
  readonly context: WayContext;
}

/** A single rule prediction. */
export interface RulePrediction {
  readonly value: string;
  /** Calibrated confidence in `0..1`. */
  readonly confidence: number;
  /** Human-readable reason, shown in the "why" panel. */
  readonly reason: string;
}

/** A pure, deterministic enrichment rule. */
export interface EnrichmentRule {
  readonly id: string;
  readonly version: string;
  readonly attribute: EnrichedAttribute;
  /** Returns `null` when the rule cannot make a prediction. */
  evaluate(input: EnrichmentInput): RulePrediction | null;
}

/** A prediction with full provenance. */
export interface RuleOutcome extends RulePrediction {
  readonly wayId: number;
  readonly attribute: EnrichedAttribute;
  readonly ruleId: string;
  readonly ruleVersion: string;
}
