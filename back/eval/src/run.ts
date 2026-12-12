import { parseRouteRequest } from "../../src/routes/dto";
import golden from "../golden.json";

/** Expected properties of a golden-set request. */
interface GoldenExpectation {
  readonly shape?: "loop" | "line";
  readonly distanceKm?: readonly number[];
  readonly activity?: string;
  readonly presetId?: string;
  readonly weights?: Readonly<Record<string, number>>;
  readonly maxGradientPct?: number;
  readonly uniqueRoad?: boolean;
  readonly end?: { readonly lat: number; readonly lon: number };
}

/** A single golden-set case. */
interface GoldenCase {
  readonly id: string;
  readonly query: string;
  readonly config: unknown;
  readonly expect: GoldenExpectation;
}

const cases = golden as unknown as readonly GoldenCase[];

/** Validate one case against its declared expectations. */
function validateCase(testCase: GoldenCase): readonly string[] {
  const problems: string[] = [];
  const parsed = parseRouteRequest(testCase.config);

  if (!parsed.ok) {
    const fields = parsed.fields
      .map((field) => `${field.path}: ${field.message}`)
      .join("; ");
    return [`невалидный конфиг: ${fields}`];
  }

  const data = parsed.data;
  const expected = testCase.expect;

  if (expected.shape && data.route.shape !== expected.shape) {
    problems.push(`route.shape=${data.route.shape}, ожидалось ${expected.shape}`);
  }

  if (expected.distanceKm) {
    if (data.route.shape !== "loop") {
      problems.push("expect.distanceKm требует route.shape = loop");
    } else if (expected.distanceKm.length !== 2) {
      problems.push("expect.distanceKm должен быть [min, max]");
    } else {
      const [min, max] = expected.distanceKm;
      const target = data.route.targetKm;

      if (min === undefined || max === undefined || target < min || target > max) {
        problems.push(
          `route.targetKm=${target} вне ожидаемого диапазона ${expected.distanceKm.join("–")}`,
        );
      }
    }
  }

  if (expected.uniqueRoad !== undefined) {
    if (data.route.shape !== "loop") {
      problems.push("expect.uniqueRoad требует route.shape = loop");
    } else if (data.route.uniqueRoad !== expected.uniqueRoad) {
      problems.push(
        `route.uniqueRoad=${data.route.uniqueRoad}, ожидалось ${expected.uniqueRoad}`,
      );
    }
  }

  if (expected.end) {
    const routeEnd = data.route.end;

    if (!routeEnd) {
      problems.push("expect.end требует route.end");
    } else if (routeEnd.lat !== expected.end.lat || routeEnd.lon !== expected.end.lon) {
      problems.push(
        `route.end=${routeEnd.lat},${routeEnd.lon}, ожидалось ${expected.end.lat},${expected.end.lon}`,
      );
    }
  }

  if (expected.activity && data.activity !== expected.activity) {
    problems.push(`activity=${data.activity}, ожидалось ${expected.activity}`);
  }

  if (expected.presetId && data.preferences?.presetId !== expected.presetId) {
    problems.push(
      `preferences.presetId=${data.preferences?.presetId ?? "нет"}, ожидалось ${expected.presetId}`,
    );
  }

  const weights = data.preferences?.weights as
    Readonly<Record<string, number>> | undefined;

  for (const [feature, weight] of Object.entries(expected.weights ?? {})) {
    if (weights?.[feature] !== weight) {
      problems.push(
        `preferences.weights["${feature}"]=${weights?.[feature] ?? "нет"}, ожидалось ${weight}`,
      );
    }
  }

  if (
    expected.maxGradientPct !== undefined &&
    data.limits?.maxGradientPct !== expected.maxGradientPct
  ) {
    problems.push(
      `limits.maxGradientPct=${data.limits?.maxGradientPct ?? "нет"}, ожидалось ${expected.maxGradientPct}`,
    );
  }

  return problems;
}

let failed = 0;

for (const testCase of cases) {
  const problems = validateCase(testCase);

  if (problems.length === 0) {
    console.log(`✓ ${testCase.id}`);
    continue;
  }

  failed += 1;
  console.error(`✗ ${testCase.id}`);
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
}

console.log(`\n${cases.length - failed}/${cases.length} кейсов прошли`);

if (failed > 0) {
  process.exitCode = 1;
}
