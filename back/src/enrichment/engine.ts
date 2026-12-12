import type { EnrichmentInput, EnrichmentRule, RuleOutcome } from "./types";

/**
 * Evaluate a set of rules against a single way.
 *
 * Pure orchestration: rules decide, the engine only collects provenance.
 */
export function evaluateRules(
  input: EnrichmentInput,
  rules: readonly EnrichmentRule[],
): readonly RuleOutcome[] {
  const outcomes: RuleOutcome[] = [];

  for (const rule of rules) {
    const prediction = rule.evaluate(input);
    if (!prediction) {
      continue;
    }

    outcomes.push({
      wayId: input.wayId,
      attribute: rule.attribute,
      ruleId: rule.id,
      ruleVersion: rule.version,
      value: prediction.value,
      confidence: prediction.confidence,
      reason: prediction.reason,
    });
  }

  return outcomes;
}

/**
 * Pick the most confident outcome per attribute.
 *
 * Multiple rules may predict the same attribute; the winner is the one with the
 * highest confidence. Ties keep the first rule, which makes order explicit.
 */
export function pickBestOutcomes(
  outcomes: readonly RuleOutcome[],
): readonly RuleOutcome[] {
  const best = new Map<string, RuleOutcome>();

  for (const outcome of outcomes) {
    const key = `${outcome.wayId}:${outcome.attribute}`;
    const current = best.get(key);

    if (!current || outcome.confidence > current.confidence) {
      best.set(key, outcome);
    }
  }

  return [...best.values()];
}
