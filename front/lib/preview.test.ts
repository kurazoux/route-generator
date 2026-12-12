import { describe, expect, it } from "vitest";
import { polylinePoints } from "./preview";

describe("polylinePoints", () => {
  it("returns an empty string for empty geometry", () => {
    expect(polylinePoints([])).toBe("");
  });

  it("maps a diagonal into the square box", () => {
    const points = polylinePoints([
      [0, 0],
      [1, 1],
    ]);

    expect(points).toBe("0.00,100.00 100.00,0.00");
  });

  it("keeps every point inside the box", () => {
    const points = polylinePoints([
      [34.1, 44.4],
      [34.3, 44.6],
      [34.2, 44.5],
    ]);

    for (const pair of points.split(" ")) {
      const [x, y] = pair.split(",").map(Number);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });
});
