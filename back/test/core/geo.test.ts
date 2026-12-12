import { describe, expect, it } from "vitest";
import {
  bearingDegrees,
  boundingBox,
  destinationPoint,
  haversineMeters,
  pathLengthMeters,
  toLonLat,
} from "../../src/core/geo";

describe("haversineMeters", () => {
  it("returns roughly 111 km for one degree of longitude at the equator", () => {
    const distance = haversineMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 1 });

    expect(distance).toBeCloseTo(111_195, -1);
  });

  it("returns zero for identical points", () => {
    expect(haversineMeters({ lat: 44.5, lon: 34.1 }, { lat: 44.5, lon: 34.1 })).toBe(0);
  });
});

describe("toLonLat", () => {
  it("converts a point into a GeoJSON position", () => {
    expect(toLonLat({ lat: 44.5, lon: 34.1 })).toEqual([34.1, 44.5]);
  });
});

describe("boundingBox", () => {
  it("computes a box around points", () => {
    const box = boundingBox([
      { lat: 44.4, lon: 34.1 },
      { lat: 44.6, lon: 34.3 },
      { lat: 44.5, lon: 34.2 },
    ]);

    expect(box).toEqual({
      minLat: 44.4,
      minLon: 34.1,
      maxLat: 44.6,
      maxLon: 34.3,
    });
  });

  it("throws on an empty list", () => {
    expect(() => boundingBox([])).toThrow();
  });
});

describe("destinationPoint", () => {
  it("moves roughly one degree north for 111 km", () => {
    const point = destinationPoint({ lat: 0, lon: 0 }, 0, 111_195);

    expect(point.lat).toBeCloseTo(1, 2);
    expect(point.lon).toBeCloseTo(0, 5);
  });

  it("wraps longitude across the antimeridian", () => {
    const point = destinationPoint({ lat: 0, lon: 179.9 }, 90, 50_000);

    expect(point.lon).toBeLessThan(0);
  });
});

describe("bearingDegrees", () => {
  it("reports east as 90 degrees", () => {
    const bearing = bearingDegrees({ lat: 0, lon: 0 }, { lat: 0, lon: 1 });
    expect(bearing).toBeCloseTo(90, 2);
  });

  it("reports north as 0 degrees", () => {
    const bearing = bearingDegrees({ lat: 0, lon: 0 }, { lat: 1, lon: 0 });
    expect(bearing).toBeCloseTo(0, 2);
  });
});

describe("pathLengthMeters", () => {
  it("returns zero for fewer than two points", () => {
    expect(pathLengthMeters([])).toBe(0);
    expect(pathLengthMeters([{ lat: 44.5, lon: 34.1 }])).toBe(0);
  });

  it("sums consecutive segments", () => {
    const length = pathLengthMeters([
      { lat: 0, lon: 0 },
      { lat: 0, lon: 1 },
      { lat: 0, lon: 2 },
    ]);

    expect(length).toBeCloseTo(222_390, -1);
  });
});
