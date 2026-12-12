import { describe, expect, it } from "vitest";
import type { ScoredCandidate } from "../../src/core/diversify";
import { cosineSimilarity, jaccardSimilarity, mmrSelect } from "../../src/core/diversify";
import { makeCandidate } from "./fixtures";

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    expect(cosineSimilarity({ "poi.ruins": 1 }, { "poi.ruins": 1 })).toBeCloseTo(1);
  });

  it("returns 0 for orthogonal vectors", () => {
    expect(cosineSimilarity({ "poi.ruins": 1 }, { "poi.bridges": 1 })).toBe(0);
  });

  it("returns 0 when a vector is empty", () => {
    expect(cosineSimilarity({}, { "poi.ruins": 1 })).toBe(0);
  });
});

describe("jaccardSimilarity", () => {
  it("returns 1 for identical sets", () => {
    expect(jaccardSimilarity([1, 2, 3], [3, 2, 1])).toBe(1);
  });

  it("computes intersection over union", () => {
    expect(jaccardSimilarity([1, 2], [2, 3])).toBeCloseTo(1 / 3);
  });

  it("handles two empty sets", () => {
    expect(jaccardSimilarity([], [])).toBe(1);
  });
});

describe("mmrSelect", () => {
  it("returns an empty list when limit is zero", () => {
    expect(mmrSelect([], 0)).toEqual([]);
  });

  it("always includes the top-scored candidate", () => {
    const items: ScoredCandidate[] = [
      {
        candidate: makeCandidate("a", { "poi.ruins": 1 }),
        score: 0.9,
      },
      {
        candidate: makeCandidate("b", { "poi.bridges": 1 }),
        score: 0.5,
      },
    ];

    const selected = mmrSelect(items, 1);
    expect(selected).toHaveLength(1);
    expect(selected[0]?.candidate.id).toBe("a");
  });

  it("prefers a diverse second candidate over a clone", () => {
    const items: ScoredCandidate[] = [
      {
        candidate: makeCandidate("best", { "poi.ruins": 1 }),
        score: 0.9,
      },
      {
        candidate: makeCandidate("clone", { "poi.ruins": 1 }),
        score: 0.85,
      },
      {
        candidate: makeCandidate("different", { "poi.bridges": 1 }),
        score: 0.7,
      },
    ];

    const selected = mmrSelect(items, 2, 0.5);
    expect(selected.map((item) => item.candidate.id)).toEqual(["best", "different"]);
  });
});
