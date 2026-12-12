import { topContributions, type FeatureVector, type ScoreContribution } from "../core";

/** Turn one score contribution into a short human-readable term. */
export function formatContribution(contribution: ScoreContribution): string {
  const sign = contribution.contribution >= 0 ? "+" : "−";
  return `${contribution.label}: ${sign}${Math.abs(contribution.contribution).toFixed(2)}`;
}

/**
 * Build the "why this route" list for one candidate.
 *
 * Unknown features are scored neutrally, which is right for ranking but wrong
 * to present as a reason: the UI must not claim data the engine does not have.
 * When nothing was measured, the text names the missing layers instead of
 * inventing an explanation.
 */
export function buildReasons(
  contributions: readonly ScoreContribution[],
  features: FeatureVector,
): readonly string[] {
  const measured = contributions.filter(
    (contribution) => features[contribution.feature] !== undefined,
  );

  const reasons = topContributions(measured, 3).map(formatContribution);
  if (reasons.length > 0) {
    return reasons;
  }

  const missing = [
    ...new Set(
      contributions
        .filter((contribution) => features[contribution.feature] === undefined)
        .map((contribution) => contribution.label),
    ),
  ].slice(0, 3);

  if (missing.length > 0) {
    return [`Оценка условная: нет данных «${missing.join("», «")}».`];
  }

  return ["Оценка построена по геометрии и покрытию."];
}
