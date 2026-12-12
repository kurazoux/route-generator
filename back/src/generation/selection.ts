import {
  mmrSelect,
  scoreContributions,
  type ScoredCandidate,
  type WeightProfile,
} from "../core";
import type { RankedRoute } from "./types";
import { buildReasons } from "./explain";

/**
 * Score/diversity trade-off for MMR.
 *
 * `1` is pure score, `0` is pure diversity. `0.7` keeps the best route while
 * still returning meaningfully different alternatives.
 */
const MMR_LAMBDA = 0.7;

/**
 * Select the final variants and attach an explanation to each one.
 *
 * Selection is a separate step from routing: candidates are already scored, and
 * this function only decides which subset reaches the user and how it is
 * described.
 */
export function selectRoutes(
  scored: readonly ScoredCandidate[],
  variants: number,
  profile: WeightProfile,
): readonly RankedRoute[] {
  return mmrSelect(scored, variants, MMR_LAMBDA).map(({ candidate, score }) => {
    const contributions = scoreContributions(candidate.features, profile);

    return {
      candidate,
      score,
      contributions,
      reasons: buildReasons(contributions, candidate.features),
    };
  });
}
