import type { EnrichedWay, EnrichmentLookup, RuleOutcome } from "./types";

/**
 * In-memory lookup used for tests and local development.
 *
 * A real implementation will read the sidecar table built by the enrichment
 * pipeline (`docs/ENRICHMENT.md`).
 */
export function createInMemoryEnrichmentLookup(
  outcomes: readonly RuleOutcome[],
): EnrichmentLookup {
  const byWay = new Map<number, RuleOutcome[]>();

  for (const outcome of outcomes) {
    const bucket = byWay.get(outcome.wayId) ?? [];
    bucket.push(outcome);
    byWay.set(outcome.wayId, bucket);
  }

  return {
    lookup(wayIds: readonly number[]): Promise<readonly EnrichedWay[]> {
      const result: EnrichedWay[] = [];

      for (const wayId of wayIds) {
        for (const outcome of byWay.get(wayId) ?? []) {
          result.push({
            wayId: outcome.wayId,
            attribute: outcome.attribute,
            value: outcome.value,
            confidence: outcome.confidence,
            ruleId: outcome.ruleId,
          });
        }
      }

      return Promise.resolve(result);
    },
  };
}
