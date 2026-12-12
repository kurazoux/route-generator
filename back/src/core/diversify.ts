import type { RouteCandidate } from "./candidate";
import type { FeatureId, FeatureVector } from "./features";
import { clamp } from "./utils";

/** A candidate paired with its computed score. */
export interface ScoredCandidate {
  readonly candidate: RouteCandidate;
  readonly score: number;
}

/**
 * Cosine similarity between two feature vectors.
 *
 * Feature values are normalised to `0..1`, so the result is in `0..1` as well.
 * Missing values are treated as zero for similarity purposes.
 */
export function cosineSimilarity(a: FeatureVector, b: FeatureVector): number {
  const keys = new Set<string>([...Object.keys(a), ...Object.keys(b)]) as Set<FeatureId>;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const key of keys) {
    const valueA = a[key] ?? 0;
    const valueB = b[key] ?? 0;

    dot += valueA * valueB;
    normA += valueA * valueA;
    normB += valueB * valueB;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return clamp(dot / (Math.sqrt(normA) * Math.sqrt(normB)), 0, 1);
}

/** Jaccard similarity of two OSM way-id sets. */
export function jaccardSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 && b.length === 0) {
    return 1;
  }

  const setA = new Set(a);
  const setB = new Set(b);

  let intersection = 0;
  for (const id of setA) {
    if (setB.has(id)) {
      intersection += 1;
    }
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 1 : intersection / union;
}

/**
 * Maximal Marginal Relevance selection.
 *
 * Picks routes that are individually good but not clones of each other.
 * `lambda` controls the trade-off: `1` means pure score, `0` means pure
 * diversity. `0.7` is a reasonable default.
 */
export function mmrSelect(
  items: readonly ScoredCandidate[],
  limit: number,
  lambda = 0.7,
): readonly ScoredCandidate[] {
  if (limit <= 0 || items.length === 0) {
    return [];
  }

  const safeLambda = clamp(lambda, 0, 1);
  const remaining = [...items].sort((a, b) => b.score - a.score);
  const selected: ScoredCandidate[] = [];

  const first = remaining.shift();
  if (!first) {
    return [];
  }
  selected.push(first);

  while (selected.length < limit && remaining.length > 0) {
    let bestIndex = 0;
    let bestValue = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      if (!candidate) {
        continue;
      }

      const maxSimilarity = Math.max(
        ...selected.map((chosen) =>
          cosineSimilarity(chosen.candidate.features, candidate.candidate.features),
        ),
      );

      // Scores live in -1..1; shift to 0..1 so they compose with similarity.
      const normalisedScore = (candidate.score + 1) / 2;
      const value = safeLambda * normalisedScore - (1 - safeLambda) * maxSimilarity;

      if (value > bestValue) {
        bestValue = value;
        bestIndex = index;
      }
    }

    const [next] = remaining.splice(bestIndex, 1);
    if (next) {
      selected.push(next);
    }
  }

  return selected;
}
