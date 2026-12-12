import { describe, expect, it } from "vitest";
import { PRESETS, type WeightProfile } from "../../src/core";
import { describePreset } from "../../src/presets/preset-view";

describe("describePreset", () => {
  it("maps feature ids to weights and sorts by absolute weight", () => {
    const profile: WeightProfile = {
      id: "test",
      name: "Тестовый",
      description: "Проверка выдачи",
      weights: {
        "poi.ruins": 1,
        "geo.distanceFit": -2,
        "env.greenRatio": 0.5,
      },
      exploration: 0.25,
    };

    const view = describePreset(profile);

    expect(view.parameters.map((parameter) => parameter.feature)).toEqual([
      "geo.distanceFit",
      "poi.ruins",
      "env.greenRatio",
    ]);
    expect(view.parameters[0]?.weight).toBe(-2);
    expect(Object.keys(view.parameters[0] ?? {}).sort()).toEqual(["feature", "weight"]);
    expect(view.exploration).toBe(0.25);
  });

  it("defaults exploration to zero", () => {
    const view = describePreset({
      id: "bare",
      name: "Без настройки",
      description: "Минимум",
      weights: { "poi.density": 1 },
    });

    expect(view.exploration).toBe(0);
  });

  it("exposes every built-in preset with parameters", () => {
    for (const preset of PRESETS) {
      const view = describePreset(preset);

      expect(view.id).toBe(preset.id);
      expect(view.parameters.length).toBeGreaterThan(0);
    }
  });
});
