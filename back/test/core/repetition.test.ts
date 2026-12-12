import { describe, expect, it } from "vitest";
import { destinationPoint, type Coordinates, type LonLat } from "../../src/core";
import { measureRepetition } from "../../src/core/repetition";

const start: Coordinates = { lat: 44.4952, lon: 34.1663 };

/** Points on a circle of the given radius, closed back at the start. */
function circle(points: number, radiusM: number): readonly LonLat[] {
  return Array.from({ length: points + 1 }, (_, index) => {
    const point = destinationPoint(start, (360 * index) / points, radiusM);
    return [point.lon, point.lat] as const;
  });
}

/** A straight out-and-back along one bearing. */
function outAndBack(lengthM: number): readonly LonLat[] {
  const forward: LonLat[] = [];

  for (let index = 0; index <= 10; index += 1) {
    const point = destinationPoint(start, 90, (lengthM * index) / 10);
    forward.push([point.lon, point.lat]);
  }

  return [...forward, ...forward.slice(0, -1).reverse()];
}

describe("measureRepetition", () => {
  it("reports nothing for a straight open line", () => {
    const geometry = outAndBack(1_000).slice(0, 11);
    const result = measureRepetition(geometry, { closed: false });

    expect(result.reusedShare).toBe(0);
    expect(result.repeatedDistanceM).toBe(0);
  });

  it("reports about half of an out-and-back as repeated", () => {
    const result = measureRepetition(outAndBack(1_000), { closed: false });

    expect(result.reusedShare).toBeGreaterThan(0.4);
    expect(result.reusedShare).toBeLessThanOrEqual(0.6);
  });

  it("does not count travelling around a circle as repetition", () => {
    const result = measureRepetition(circle(72, 1_273), { closed: true });

    expect(result.reusedShare).toBe(0);
  });

  it("ignores the closure of a loop near its start", () => {
    const result = measureRepetition(circle(72, 1_273), {
      closed: true,
      ignoreEndsM: 500,
    });

    expect(result.reusedShare).toBe(0);
  });

  it("returns zero for degenerate geometry", () => {
    const empty = {
      repeatedDistanceM: 0,
      reusedShare: 0,
      longestRepeatM: 0,
    };

    expect(measureRepetition([], {})).toEqual(empty);

    const single: LonLat = [start.lon, start.lat];
    expect(measureRepetition([single], {})).toEqual(empty);
  });

  it("measures the longest contiguous repeated stretch", () => {
    const result = measureRepetition(outAndBack(1_000), { closed: false });

    expect(result.longestRepeatM).toBeGreaterThan(800);
    expect(result.longestRepeatM).toBeLessThanOrEqual(1_050);
  });

  it("caps the reported share at one", () => {
    // A degenerate zig-zag that overlaps itself many times must stay bounded.
    const geometry: LonLat[] = [];

    for (let lap = 0; lap < 4; lap += 1) {
      const direction = lap % 2 === 0 ? 0 : 180;
      for (let index = 0; index <= 10; index += 1) {
        const point = destinationPoint(start, direction, 200 + index * 20);
        geometry.push([point.lon, point.lat]);
      }
    }

    const result = measureRepetition(geometry, { closed: false });

    expect(result.reusedShare).toBeLessThanOrEqual(1);
    expect(result.reusedShare).toBeGreaterThan(0);
  });
});
