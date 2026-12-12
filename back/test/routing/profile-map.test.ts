import { describe, expect, it } from "vitest";
import { routingProfileFor } from "../../src/routing/profile-map";

describe("routingProfileFor", () => {
  it("uses the pedestrian profile for walking", () => {
    expect(routingProfileFor("walk")).toBe("hiking-mountain");
  });

  it("uses trekking for cycling", () => {
    expect(routingProfileFor("bike")).toBe("trekking");
  });

  it("uses the general car profile for driving", () => {
    expect(routingProfileFor("car")).toBe("car-vario");
  });
});
