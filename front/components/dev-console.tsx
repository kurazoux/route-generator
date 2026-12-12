"use client";

import { useEffect, useState, type SyntheticEvent } from "react";
import {
  API_BASE_URL,
  fetchFeatures,
  fetchHealth,
  fetchPresets,
  generateRoutes,
} from "../lib/api";
import { polylinePoints } from "../lib/preview";
import type {
  Activity,
  Coordinates,
  DiagnosticRoute,
  FeatureView,
  PlanDiagnostic,
  PresetsResponse,
  RouteRequest,
  RouteResponse,
  RouteResult,
  RouteStats,
} from "../lib/types";
import { PresetParameters } from "./preset-parameters";
import styles from "./dev-console.module.css";

type Health = "checking" | "ok" | "down";

const DEFAULT_LAT = "44.4952";
const DEFAULT_LON = "34.1663";

const ACTIVITIES: readonly { readonly id: Activity; readonly label: string }[] = [
  { id: "walk", label: "walk" },
  { id: "bike", label: "bike" },
  { id: "car", label: "car" },
];

/** Parse a non-empty numeric input. */
function parseNumber(text: string): number | null {
  if (text.trim() === "") {
    return null;
  }

  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Parse WGS84 coordinates, rejecting empty or out-of-range values. */
function parseStart(latText: string, lonText: string): Coordinates | null {
  const lat = parseNumber(latText);
  const lon = parseNumber(lonText);

  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }

  return { lat, lon };
}

/** Parse the optional weight override textarea. */
function parseWeights(text: string): Record<string, number> {
  if (text.trim() === "") {
    return {};
  }

  const parsed: unknown = JSON.parse(text);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error('weights должен быть JSON-объектом вида { "poi.density": 2 }');
  }

  const record = parsed as Record<string, unknown>;
  const weights: Record<string, number> = {};

  for (const [key, raw] of Object.entries(record)) {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      throw new Error(`weights["${key}"] должен быть числом`);
    }
    weights[key] = raw;
  }

  return weights;
}

/** Format a statistic value for the debug table. */
function formatStat(value: unknown): string {
  if (value === undefined || value === null) {
    return "—";
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
  }

  if (Array.isArray(value)) {
    const items: readonly unknown[] = value;
    const printable = items.filter(
      (item): item is string | number =>
        typeof item === "string" || typeof item === "number",
    );
    return printable.length > 0 ? printable.join(", ") : "—";
  }

  if (typeof value === "string" || typeof value === "boolean") {
    return String(value);
  }

  return "—";
}

/** Compact surface breakdown for the plan trace. */
function formatSurface(surface: PlanDiagnostic["surface"]): string {
  if (!surface) {
    return "—";
  }

  const percent = (value: number) => `${Math.round(value * 100)}%`;
  return `p ${percent(surface.pavedRatio)} · g ${percent(surface.gravelRatio)} · gr ${percent(surface.groundRatio)} · ? ${percent(surface.unknownRatio)}`;
}

/** Human-readable reason a plan did not become a route. */
function planReason(plan: PlanDiagnostic): string {
  if (plan.error) {
    return plan.error;
  }

  if (plan.violationCodes && plan.violationCodes.length > 0) {
    return plan.violationCodes.join(", ");
  }

  return "—";
}

/** Compact stats table for one route. */
function StatsTable({ stats }: { stats: RouteStats }) {
  return (
    <table className={styles.table}>
      <tbody>
        {Object.entries(stats).map(([key, value]) => (
          <tr key={key}>
            <th scope="row">{key}</th>
            <td>{formatStat(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Feature vector and score contributions for one route. */
function RouteDebug({
  route,
  debug,
  profileWeights,
  features,
}: {
  route: RouteResult;
  debug?: DiagnosticRoute;
  profileWeights: Readonly<Record<string, number>>;
  features: ReadonlyMap<string, FeatureView>;
}) {
  const ids = debug
    ? Array.from(
        new Set([...Object.keys(debug.features), ...Object.keys(profileWeights)]),
      ).sort()
    : [];
  const contributions = debug
    ? [...debug.contributions].sort(
        (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution),
      )
    : [];

  const geometry = route.geometry;
  const lons = geometry.map(([lon]) => lon);
  const lats = geometry.map(([, lat]) => lat);
  const hasGeometry = geometry.length > 0;

  return (
    <article className={styles.route}>
      <header className={styles.routeHeader}>
        <span className={styles.routeId}>{route.id}</span>
        <span className={styles.routeScore}>{route.match.toFixed(4)}</span>
        <span className={styles.routeMeta}>
          {route.summary.distanceKm.toFixed(2)} км · {geometry.length} точек
        </span>
      </header>

      <div className={styles.routeGrid}>
        <div>
          <h3 className={styles.subTitle}>Статистика</h3>
          {debug ? (
            <StatsTable stats={debug.stats} />
          ) : (
            <table className={styles.table}>
              <tbody>
                <tr>
                  <th scope="row">distanceKm</th>
                  <td>{formatStat(route.summary.distanceKm)}</td>
                </tr>
                <tr>
                  <th scope="row">durationMin</th>
                  <td>{formatStat(route.summary.durationMin)}</td>
                </tr>
                <tr>
                  <th scope="row">ascentM</th>
                  <td>{formatStat(route.summary.ascentM)}</td>
                </tr>
                <tr>
                  <th scope="row">descentM</th>
                  <td>{formatStat(route.summary.descentM)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div>
          <h3 className={styles.subTitle}>Почему подходит</h3>
          <ul className={styles.reasons}>
            {route.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>

          {route.warnings.length > 0 ? (
            <>
              <h3 className={styles.subTitle}>Оговорки</h3>
              <ul className={styles.reasons}>
                {route.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </>
          ) : null}

          <h3 className={styles.subTitle}>Геометрия</h3>
          {hasGeometry ? (
            <>
              <svg
                className={styles.preview}
                viewBox="0 0 100 100"
                role="img"
                aria-label={`Схема маршрута ${route.id}`}
              >
                <polyline
                  points={polylinePoints(geometry)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
              <p className={styles.geoMeta}>
                lon {Math.min(...lons).toFixed(4)}…{Math.max(...lons).toFixed(4)} · lat{" "}
                {Math.min(...lats).toFixed(4)}…{Math.max(...lats).toFixed(4)}
              </p>
            </>
          ) : (
            <p className={styles.unknown}>Геометрия пуста</p>
          )}
        </div>
      </div>

      {debug ? (
        <>
          <h3 className={styles.subTitle}>Вектор признаков</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>feature</th>
                  <th>label</th>
                  <th>value</th>
                  <th>weight</th>
                </tr>
              </thead>
              <tbody>
                {ids.map((id) => {
                  const value = debug.features[id];
                  const weight = profileWeights[id];

                  return (
                    <tr key={id}>
                      <td>
                        <code>{id}</code>
                      </td>
                      <td>{features.get(id)?.label ?? "—"}</td>
                      <td className={value === undefined ? styles.unknown : styles.num}>
                        {value === undefined ? "unknown" : value.toFixed(3)}
                      </td>
                      <td className={styles.num}>
                        {weight === undefined ? "—" : weight.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3 className={styles.subTitle}>Вклад в счёт</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>feature</th>
                  <th>label</th>
                  <th>weight</th>
                  <th>value</th>
                  <th>contribution</th>
                </tr>
              </thead>
              <tbody>
                {contributions.map((contribution) => (
                  <tr key={contribution.feature}>
                    <td>
                      <code>{contribution.feature}</code>
                    </td>
                    <td>{contribution.label}</td>
                    <td className={styles.num}>{contribution.weight.toFixed(2)}</td>
                    <td className={styles.num}>{contribution.value.toFixed(3)}</td>
                    <td
                      className={contribution.contribution >= 0 ? styles.pos : styles.neg}
                    >
                      {contribution.contribution.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <details className={styles.details}>
        <summary>Сырая геометрия ({geometry.length} точек)</summary>
        <pre className={styles.pre}>{JSON.stringify(geometry)}</pre>
      </details>
    </article>
  );
}

/**
 * Developer console: full request control and raw pipeline output.
 *
 * Unlike the landing page, this view exposes applied preferences, plan traces,
 * feature vectors, score contributions and the raw JSON response.
 */
type Shape = "loop" | "line";

export function DevConsole() {
  const [shape, setShape] = useState<Shape>("loop");
  const [latText, setLatText] = useState(DEFAULT_LAT);
  const [lonText, setLonText] = useState(DEFAULT_LON);
  const [endLatText, setEndLatText] = useState("44.52");
  const [endLonText, setEndLonText] = useState("34.2");
  const [endEnabled, setEndEnabled] = useState(false);
  const [uniqueRoad, setUniqueRoad] = useState(false);
  const [targetText, setTargetText] = useState("20");
  const [toleranceText, setToleranceText] = useState("5");
  const [variantsText, setVariantsText] = useState("3");
  const [gradientText, setGradientText] = useState("12");
  const [maxStepsText, setMaxStepsText] = useState("");
  const [weightsText, setWeightsText] = useState("");
  const [presetId, setPresetId] = useState("");
  const [activity, setActivity] = useState<Activity>("bike");
  const [allowFerry, setAllowFerry] = useState(false);
  const [allowPrivate, setAllowPrivate] = useState(false);
  const [diagnosticsEnabled, setDiagnosticsEnabled] = useState(true);

  const [presets, setPresets] = useState<PresetsResponse | null>(null);
  const [featureCatalog, setFeatureCatalog] = useState<readonly FeatureView[]>([]);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [health, setHealth] = useState<Health>("checking");

  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RouteResponse | null>(null);
  const [sentRequest, setSentRequest] = useState<RouteRequest | null>(null);
  const [clientMs, setClientMs] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    void Promise.allSettled([fetchPresets(), fetchFeatures()]).then(
      ([presetsResult, featuresResult]) => {
        if (!active) {
          return;
        }

        if (presetsResult.status === "fulfilled") {
          setPresets(presetsResult.value);
        } else {
          setLoadWarning(
            "Не удалось загрузить /presets — параметры профилей недоступны.",
          );
        }

        if (featuresResult.status === "fulfilled") {
          setFeatureCatalog(featuresResult.value.features);
        } else {
          setLoadWarning(
            "Не удалось загрузить /features — подписи признаков недоступны.",
          );
        }
      },
    );

    void fetchHealth()
      .then(() => {
        if (active) {
          setHealth("ok");
        }
      })
      .catch(() => {
        if (active) {
          setHealth("down");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function run(): Promise<void> {
    const start = parseStart(latText, lonText);
    const isLine = shape === "line";
    const end = endEnabled ? parseStart(endLatText, endLonText) : null;
    const targetKm = isLine && endEnabled ? null : parseNumber(targetText);
    const toleranceKm = isLine ? null : parseNumber(toleranceText);
    const variants = parseNumber(variantsText);
    const maxGradientPct = parseNumber(gradientText);
    const maxSteps = maxStepsText.trim() === "" ? null : parseNumber(maxStepsText);

    if (!start) {
      setError("Проверь лат/лон: нужны координаты WGS84.");
      setStatus("error");
      return;
    }

    if (endEnabled) {
      if (!end || (end.lat === start.lat && end.lon === start.lon)) {
        setError("Вторая точка должна отличаться от старта.");
        setStatus("error");
        return;
      }
    }

    let route: RouteRequest["route"];

    if (isLine) {
      if (end) {
        route = { shape: "line", start, end };
      } else {
        if (targetKm === null) {
          setError("Для линии без финиша нужна примерная дистанция targetKm.");
          setStatus("error");
          return;
        }
        route = { shape: "line", start, targetKm };
      }
    } else {
      if (targetKm === null || toleranceKm === null) {
        setError("Для кольца нужны targetKm и toleranceKm.");
        setStatus("error");
        return;
      }
      route = {
        shape: "loop",
        start,
        targetKm,
        toleranceKm,
        uniqueRoad,
        ...(end ? { end } : {}),
      };
    }

    if (
      variants === null ||
      maxGradientPct === null ||
      (maxStepsText.trim() !== "" && maxSteps === null)
    ) {
      setError("Проверь числовые поля: variants, градиент и лестницы.");
      setStatus("error");
      return;
    }

    let weights: Record<string, number>;
    try {
      weights = parseWeights(weightsText);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Некорректный JSON весов");
      setStatus("error");
      return;
    }

    const limits: {
      maxGradientPct?: number;
      maxSteps?: number;
      allowFerry?: boolean;
      allowPrivate?: boolean;
    } = {
      maxGradientPct,
    };

    if (maxSteps !== null) {
      limits.maxSteps = maxSteps;
    }
    if (allowFerry) {
      limits.allowFerry = true;
    }
    if (allowPrivate) {
      limits.allowPrivate = true;
    }

    const preferences: {
      presetId?: string;
      weights?: Record<string, number>;
    } = {};

    if (presetId !== "") {
      preferences.presetId = presetId;
    }
    if (Object.keys(weights).length > 0) {
      preferences.weights = weights;
    }

    const request: RouteRequest = {
      route,
      activity,
      limits,
      ...(Object.keys(preferences).length > 0 ? { preferences } : {}),
      output: { variants, diagnostics: diagnosticsEnabled },
    };

    setStatus("loading");
    setError(null);
    setSentRequest(request);

    const startedAt = performance.now();

    try {
      const response = await generateRoutes(request);
      setClientMs(Math.round(performance.now() - startedAt));
      setResult(response);
      setStatus("ready");
    } catch (cause) {
      setClientMs(Math.round(performance.now() - startedAt));
      setError(cause instanceof Error ? cause.message : "Запрос не выполнен");
      setStatus("error");
    }
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    void run();
  }

  const featureMap = new Map(featureCatalog.map((feature) => [feature.id, feature]));
  const selectedPreset =
    presetId === ""
      ? presets?.default
      : presets?.presets.find((preset) => preset.id === presetId);
  const diagnostics = result?.diagnostics;
  const plans = diagnostics?.plans ?? [];
  const debugById = new Map(
    (diagnostics?.routes ?? []).map((route) => [route.id, route]),
  );
  const appliedWeights = result?.meta.applied.weights ?? {};
  const rejectedCount = plans.filter((plan) => plan.status !== "routed").length;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brandWrap}>
          <span className={styles.brand}>route-generator</span>
          <span className={styles.badge}>dev console</span>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.api}>
            API: <code>{API_BASE_URL}</code>
          </span>
          <span
            className={
              health === "ok"
                ? styles.healthOk
                : health === "down"
                  ? styles.healthDown
                  : styles.healthChecking
            }
          >
            {health === "ok" ? "online" : health === "down" ? "offline" : "checking"}
          </span>
          <a className={styles.link} href="/">
            клиентская версия
          </a>
        </div>
      </header>

      {loadWarning ? (
        <p className={styles.warning} role="status">
          {loadWarning}
        </p>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.controls}>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>Запрос</h2>

            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.fields}>
                <label className={styles.fieldWide}>
                  <span className={styles.label}>route.shape</span>
                  <select
                    className={styles.select}
                    value={shape}
                    onChange={(event) => {
                      const next = event.target.value as Shape;
                      setShape(next);
                      setEndEnabled(next === "line");
                    }}
                  >
                    <option value="loop">loop</option>
                    <option value="line">line</option>
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>lat</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={-90}
                    max={90}
                    step={0.0001}
                    required
                    value={latText}
                    onChange={(event) => {
                      setLatText(event.target.value);
                    }}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>lon</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={-180}
                    max={180}
                    step={0.0001}
                    required
                    value={lonText}
                    onChange={(event) => {
                      setLonText(event.target.value);
                    }}
                  />
                </label>

                {shape === "loop" || !endEnabled ? (
                  <label className={styles.field}>
                    <span className={styles.label}>targetKm</span>
                    <input
                      className={styles.input}
                      type="number"
                      min={0.1}
                      step={0.1}
                      required
                      value={targetText}
                      onChange={(event) => {
                        setTargetText(event.target.value);
                      }}
                    />
                  </label>
                ) : null}

                {shape === "loop" ? (
                  <label className={styles.field}>
                    <span className={styles.label}>toleranceKm</span>
                    <input
                      className={styles.input}
                      type="number"
                      min={0}
                      step={0.1}
                      required
                      value={toleranceText}
                      onChange={(event) => {
                        setToleranceText(event.target.value);
                      }}
                    />
                  </label>
                ) : null}

                {endEnabled ? (
                  <>
                    <label className={styles.field}>
                      <span className={styles.label}>
                        {shape === "loop" ? "route.end.lat" : "end.lat"}
                      </span>
                      <input
                        className={styles.input}
                        type="number"
                        min={-90}
                        max={90}
                        step={0.0001}
                        required
                        value={endLatText}
                        onChange={(event) => {
                          setEndLatText(event.target.value);
                        }}
                      />
                    </label>

                    <label className={styles.field}>
                      <span className={styles.label}>
                        {shape === "loop" ? "route.end.lon" : "end.lon"}
                      </span>
                      <input
                        className={styles.input}
                        type="number"
                        min={-180}
                        max={180}
                        step={0.0001}
                        required
                        value={endLonText}
                        onChange={(event) => {
                          setEndLonText(event.target.value);
                        }}
                      />
                    </label>
                  </>
                ) : null}

                <label className={styles.field}>
                  <span className={styles.label}>variants</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={1}
                    max={5}
                    step={1}
                    required
                    value={variantsText}
                    onChange={(event) => {
                      setVariantsText(event.target.value);
                    }}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>maxGradientPct</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    required
                    value={gradientText}
                    onChange={(event) => {
                      setGradientText(event.target.value);
                    }}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>maxSteps (пусто = без предела)</span>
                  <input
                    className={styles.input}
                    type="number"
                    min={0}
                    step={1}
                    value={maxStepsText}
                    onChange={(event) => {
                      setMaxStepsText(event.target.value);
                    }}
                  />
                </label>

                <label className={styles.fieldWide}>
                  <span className={styles.label}>activity</span>
                  <select
                    className={styles.select}
                    value={activity}
                    onChange={(event) => {
                      setActivity(event.target.value as Activity);
                    }}
                  >
                    {ACTIVITIES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.fieldWide}>
                  <span className={styles.label}>preferences.presetId</span>
                  <select
                    className={styles.select}
                    value={presetId}
                    onChange={(event) => {
                      setPresetId(event.target.value);
                    }}
                  >
                    <option value="">default (без пресета)</option>
                    {presets?.presets.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.id} — {preset.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>
                    {shape === "loop" ? "route.end (разворот)" : "end (вручную)"}
                  </span>
                  <input
                    type="checkbox"
                    checked={endEnabled}
                    onChange={(event) => {
                      setEndEnabled(event.target.checked);
                    }}
                  />
                </label>

                {shape === "loop" ? (
                  <label className={styles.field}>
                    <span className={styles.label}>route.uniqueRoad</span>
                    <input
                      type="checkbox"
                      checked={uniqueRoad}
                      onChange={(event) => {
                        setUniqueRoad(event.target.checked);
                      }}
                    />
                  </label>
                ) : null}

                <label className={styles.field}>
                  <span className={styles.label}>allowFerry</span>
                  <input
                    type="checkbox"
                    checked={allowFerry}
                    onChange={(event) => {
                      setAllowFerry(event.target.checked);
                    }}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>allowPrivate</span>
                  <input
                    type="checkbox"
                    checked={allowPrivate}
                    onChange={(event) => {
                      setAllowPrivate(event.target.checked);
                    }}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.label}>output.diagnostics</span>
                  <input
                    type="checkbox"
                    checked={diagnosticsEnabled}
                    onChange={(event) => {
                      setDiagnosticsEnabled(event.target.checked);
                    }}
                  />
                </label>

                <label className={styles.fieldWide}>
                  <span className={styles.label}>weights overrides (JSON)</span>
                  <textarea
                    className={styles.textarea}
                    rows={5}
                    placeholder={'{ "poi.density": 2, "safety.busyRoadRatio": -1 }'}
                    value={weightsText}
                    onChange={(event) => {
                      setWeightsText(event.target.value);
                    }}
                  />
                </label>
              </div>

              <button
                className={styles.submit}
                type="submit"
                disabled={status === "loading"}
              >
                {status === "loading" ? "Считаем…" : "Сгенерировать"}
              </button>
            </form>
          </section>

          {selectedPreset ? (
            <section className={styles.panel}>
              <PresetParameters preset={selectedPreset} features={featureMap} />
            </section>
          ) : null}
        </div>

        <div className={styles.output}>
          {status === "error" && error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}

          {result ? (
            <>
              <section className={styles.panel}>
                <h2 className={styles.panelTitle}>Сводка</h2>
                <div className={styles.metrics}>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>engine</span>
                    <span className={styles.metricValue}>
                      {diagnostics?.engine ?? "—"}
                    </span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>routingProfile</span>
                    <span className={styles.metricValue}>
                      {diagnostics?.routingProfile ?? "—"}
                    </span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>plans</span>
                    <span className={styles.metricValue}>{plans.length}</span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>server</span>
                    <span className={styles.metricValue}>{result.meta.elapsedMs} ms</span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>round-trip</span>
                    <span className={styles.metricValue}>
                      {clientMs === null ? "—" : `${clientMs} ms`}
                    </span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>routes</span>
                    <span className={styles.metricValue}>{result.routes.length}</span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>rejected</span>
                    <span className={styles.metricValue}>{rejectedCount}</span>
                  </div>
                  <div className={styles.metric}>
                    <span className={styles.metricLabel}>notes</span>
                    <span className={styles.metricValue}>{result.notes.length}</span>
                  </div>
                </div>

                <details className={styles.details}>
                  <summary>Запрос, отправленный в API</summary>
                  <pre className={styles.pre}>{JSON.stringify(sentRequest, null, 2)}</pre>
                </details>

                <details className={styles.details}>
                  <summary>meta.applied (из ответа)</summary>
                  <ul className={styles.profileList}>
                    <li>
                      requestId: <code>{result.meta.requestId}</code>
                    </li>
                    <li>apiVersion: {result.meta.apiVersion}</li>
                    <li>activity: {result.meta.applied.activity}</li>
                    <li>
                      presetId: <code>{result.meta.applied.presetId}</code>
                    </li>
                  </ul>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>feature</th>
                        <th>label</th>
                        <th>weight</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(appliedWeights)
                        .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
                        .map(([feature, weight]) => (
                          <tr key={feature}>
                            <td>
                              <code>{feature}</code>
                            </td>
                            <td>{featureMap.get(feature)?.label ?? "—"}</td>
                            <td className={weight >= 0 ? styles.pos : styles.neg}>
                              {weight.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </details>

                {diagnostics ? (
                  <details className={styles.details} open>
                    <summary>Планы и движок ({plans.length})</summary>
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>plan</th>
                            <th>status</th>
                            <th>profile</th>
                            <th>via</th>
                            <th>tries</th>
                            <th>km</th>
                            <th>ms</th>
                            <th>surface</th>
                            <th>reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plans.map((plan) => (
                            <tr key={plan.planId}>
                              <td>
                                <code>{plan.planId}</code>
                              </td>
                              <td
                                className={
                                  plan.status === "routed"
                                    ? styles.statusOk
                                    : styles.statusBad
                                }
                              >
                                {plan.status}
                              </td>
                              <td>
                                <code>{plan.profileId}</code>
                              </td>
                              <td className={styles.num}>{plan.viaCount}</td>
                              <td className={styles.num}>{plan.attempts}</td>
                              <td className={styles.num}>
                                {plan.distanceKm === undefined
                                  ? "—"
                                  : plan.distanceKm.toFixed(2)}
                              </td>
                              <td className={styles.num}>{plan.elapsedMs}</td>
                              <td>{formatSurface(plan.surface)}</td>
                              <td>{planReason(plan)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ) : (
                  <p className={styles.unknown}>
                    diagnostics выключены: планы, признаки и вклады недоступны.
                  </p>
                )}

                <details className={styles.details}>
                  <summary>Сырой ответ API</summary>
                  <pre className={styles.pre}>{JSON.stringify(result, null, 2)}</pre>
                </details>
              </section>

              <section className={styles.outputSection}>
                <h2 className={styles.sectionTitle}>
                  Маршруты <span className={styles.count}>{result.routes.length}</span>
                </h2>
                {result.routes.length === 0 ? (
                  <p className={styles.unknown}>
                    Ни один кандидат не прошёл жёсткие ограничения.
                  </p>
                ) : (
                  <div className={styles.routes}>
                    {result.routes.map((route) => (
                      <RouteDebug
                        key={route.id}
                        route={route}
                        debug={debugById.get(route.id)}
                        profileWeights={appliedWeights}
                        features={featureMap}
                      />
                    ))}
                  </div>
                )}
              </section>

              {result.notes.length > 0 ? (
                <section className={styles.panel}>
                  <h2 className={styles.panelTitle}>Notes</h2>
                  <ul className={styles.reasons}>
                    {result.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          ) : (
            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>Вывод</h2>
              <p className={styles.unknown}>
                Заполни запрос и нажми «Сгенерировать». Здесь появятся применённые веса,
                планы, маршруты, векторы признаков, вклады и сырой JSON.
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
