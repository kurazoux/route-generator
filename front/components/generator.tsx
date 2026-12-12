"use client";

import { useEffect, useState, type SyntheticEvent } from "react";
import { fetchFeatures, fetchPresets, generateRoutes } from "../lib/api";
import { polylinePoints } from "../lib/preview";
import { PRESET_SUMMARIES } from "../lib/presets";
import type {
  Activity,
  Coordinates,
  FeatureView,
  PresetView,
  RouteRequest,
  RouteResponse,
  RouteResult,
} from "../lib/types";
import { PresetParameters } from "./preset-parameters";
import styles from "./generator.module.css";

type Status = "idle" | "loading" | "error" | "ready";
type Shape = "loop" | "line";

const DEFAULT_KM = 20;
const DEFAULT_LAT = "44.4952";
const DEFAULT_LON = "34.1663";
const DEFAULT_END_LAT = "44.52";
const DEFAULT_END_LON = "34.2";

const SHAPES: readonly { readonly id: Shape; readonly label: string }[] = [
  { id: "loop", label: "Кольцо" },
  { id: "line", label: "Из точки в точку" },
];

const ACTIVITIES: readonly { readonly id: Activity; readonly label: string }[] = [
  { id: "walk", label: "Пешком" },
  { id: "bike", label: "Велосипед" },
  { id: "car", label: "Машина" },
];

/** Parse WGS84 coordinates from text inputs, rejecting empty or out-of-range values. */
function parseStart(latText: string, lonText: string): Coordinates | null {
  if (latText.trim() === "" || lonText.trim() === "") {
    return null;
  }

  const lat = Number(latText);
  const lon = Number(lonText);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return null;
  }

  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return null;
  }

  return { lat, lon };
}

/** Single route card with a schematic preview and score breakdown. */
function RouteCard({ route, index }: { route: RouteResult; index: number }) {
  const points = polylinePoints(route.geometry);

  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <span className={styles.rank}>Вариант {index + 1}</span>
        <span className={styles.score} title="Соответствие профилю">
          {route.match.toFixed(2)}
        </span>
      </header>

      <svg
        className={styles.preview}
        viewBox="0 0 100 100"
        role="img"
        aria-label={`Схема маршрута ${index + 1}`}
      >
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>

      <dl className={styles.stats}>
        <div>
          <dt>Дистанция</dt>
          <dd>{route.summary.distanceKm.toFixed(1)} км</dd>
        </div>
        <div>
          <dt>Время</dt>
          <dd>{route.summary.durationMin} мин</dd>
        </div>
        <div>
          <dt>Набор</dt>
          <dd>{route.summary.ascentM} м</dd>
        </div>
        {route.summary.repeatedShare !== undefined ? (
          <div>
            <dt>Повторы</dt>
            <dd>{Math.round(route.summary.repeatedShare * 100)}%</dd>
          </div>
        ) : null}
      </dl>

      <ul className={styles.reasons}>
        {route.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>

      {route.warnings.map((warning) => (
        <p className={styles.warning} key={warning}>
          {warning}
        </p>
      ))}
    </article>
  );
}

/**
 * Interactive generator block.
 *
 * Sends a loop or point-to-point request with coordinates, activity and a
 * preset to `POST /routes` and renders the returned routes. Preset weights are
 * loaded from `GET /presets`, so the UI shows the actual parameters instead of
 * a hidden category.
 */
export function Generator() {
  const [shape, setShape] = useState<Shape>("loop");
  const [latText, setLatText] = useState(DEFAULT_LAT);
  const [lonText, setLonText] = useState(DEFAULT_LON);
  const [endLatText, setEndLatText] = useState(DEFAULT_END_LAT);
  const [endLonText, setEndLonText] = useState(DEFAULT_END_LON);
  const [endEnabled, setEndEnabled] = useState(false);
  const [uniqueRoad, setUniqueRoad] = useState(false);
  const [presetId, setPresetId] = useState(PRESET_SUMMARIES[0]?.id ?? "");
  const [activity, setActivity] = useState<Activity>("bike");
  const [targetKm, setTargetKm] = useState(DEFAULT_KM);
  const [presets, setPresets] = useState<readonly PresetView[] | null>(null);
  const [features, setFeatures] = useState<readonly FeatureView[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RouteResponse | null>(null);

  useEffect(() => {
    let active = true;

    void Promise.allSettled([fetchPresets(), fetchFeatures()]).then(
      ([presetsResult, featuresResult]) => {
        if (!active) {
          return;
        }

        if (presetsResult.status === "fulfilled") {
          setPresets(presetsResult.value.presets);
        }

        if (featuresResult.status === "fulfilled") {
          setFeatures(featuresResult.value.features);
        }
      },
    );

    return () => {
      active = false;
    };
  }, []);

  async function generate(): Promise<void> {
    const start = parseStart(latText, lonText);
    if (!start) {
      setError("Широта должна быть в диапазоне −90…90, долгота — −180…180.");
      setStatus("error");
      return;
    }

    if (!Number.isFinite(targetKm) || targetKm <= 0) {
      setError("Дистанция должна быть положительным числом.");
      setStatus("error");
      return;
    }

    const end = endEnabled ? parseStart(endLatText, endLonText) : null;
    if (endEnabled && !end) {
      setError("Вторая точка: широта −90…90, долгота −180…180.");
      setStatus("error");
      return;
    }

    if (end?.lat === start.lat && end.lon === start.lon) {
      setError(
        shape === "line"
          ? "Точка старта и точка финиша совпадают."
          : "Точка разворота совпадает со стартом.",
      );
      setStatus("error");
      return;
    }

    const request: RouteRequest = {
      route:
        shape === "loop"
          ? {
              shape: "loop",
              start,
              targetKm,
              toleranceKm: Math.max(1, Math.round(targetKm * 0.25)),
              uniqueRoad,
              ...(end ? { end } : {}),
            }
          : {
              shape: "line",
              start,
              ...(end ? { end } : { targetKm }),
            },
      activity,
      ...(presetId ? { preferences: { presetId } } : {}),
      output: { variants: 3 },
    };

    setStatus("loading");
    setError(null);

    try {
      const response = await generateRoutes(request);

      setResult(response);
      setStatus("ready");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось построить маршруты");
      setStatus("error");
    }
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    void generate();
  }

  const loading = status === "loading";
  const chips = presets ?? PRESET_SUMMARIES;
  const selectedPreset = presets?.find((preset) => preset.id === presetId);
  const featureMap = new Map(features.map((feature) => [feature.id, feature]));
  const activityLabel =
    ACTIVITIES.find((item) => item.id === result?.meta.applied.activity)?.label ??
    result?.meta.applied.activity;

  return (
    <section className={styles.wrap} aria-label="Генератор маршрутов">
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.shapes} role="group" aria-label="Тип маршрута">
          {SHAPES.map((item) => {
            const active = item.id === shape;
            return (
              <button
                key={item.id}
                type="button"
                className={active ? styles.chipActive : styles.chip}
                aria-pressed={active}
                onClick={() => {
                  setShape(item.id);
                  setEndEnabled(item.id === "line");
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className={styles.controls}>
          <label className={styles.field}>
            <span className={styles.label}>Широта, lat</span>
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
            <span className={styles.label}>Долгота, lon</span>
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
              <span className={styles.label}>
                {shape === "loop" ? "Дистанция, км" : "Примерная дистанция, км"}
              </span>
              <input
                className={styles.input}
                type="number"
                min={1}
                max={120}
                step={1}
                required
                value={targetKm}
                onChange={(event) => {
                  setTargetKm(Number(event.target.value));
                }}
              />
            </label>
          ) : null}

          {endEnabled ? (
            <>
              <label className={styles.field}>
                <span className={styles.label}>
                  {shape === "loop" ? "Разворот, lat" : "Финиш, lat"}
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
                  {shape === "loop" ? "Разворот, lon" : "Финиш, lon"}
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
            <span className={styles.label}>Режим</span>
            <select
              className={styles.input}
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

          <button className={styles.submit} type="submit" disabled={loading}>
            {loading ? "Строим…" : "Подобрать"}
          </button>
        </div>

        <p className={styles.coordinateHint}>
          {shape === "loop"
            ? endEnabled
              ? "Старт задаётся координатами WGS84. Кольцо дойдёт до точки разворота и вернётся."
              : "Старт задаётся координатами WGS84. Кольцо вернётся в ту же точку."
            : endEnabled
              ? "Маршрут начнётся в точке старта и закончится в точке финиша."
              : "Финиш выберем сами: маршрут уйдёт от старта примерно на указанную дистанцию."}{" "}
          Пресет ниже — это профиль весов, а не категория маршрута.
        </p>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={endEnabled}
            onChange={(event) => {
              setEndEnabled(event.target.checked);
            }}
          />
          <span>
            {shape === "loop" ? "Задать точку разворота" : "Задать финиш вручную"}
          </span>
        </label>

        {shape === "loop" ? (
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={uniqueRoad}
              onChange={(event) => {
                setUniqueRoad(event.target.checked);
              }}
            />
            <span>Уникальная дорога — без повторных участков</span>
          </label>
        ) : null}

        <div className={styles.chips} role="group" aria-label="Пресеты">
          {chips.map((preset) => {
            const active = preset.id === presetId;
            return (
              <button
                key={preset.id}
                type="button"
                className={active ? styles.chipActive : styles.chip}
                aria-pressed={active}
                onClick={() => {
                  setPresetId(preset.id);
                }}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        {selectedPreset ? (
          <PresetParameters preset={selectedPreset} features={featureMap} />
        ) : null}
      </form>

      {status === "error" && error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className={styles.results}>
          <p className={styles.summary}>
            Пресет «{result.meta.applied.presetId}» · {result.routes.length} варианта ·{" "}
            {activityLabel} · <code>{result.meta.elapsedMs} ms</code>
          </p>

          <div className={styles.cards}>
            {result.routes.map((route, index) => (
              <RouteCard key={route.id} route={route} index={index} />
            ))}
          </div>

          {result.routes.length === 0 ? (
            <p className={styles.empty}>
              Ни один вариант не прошёл ограничения. Попробуй другую дистанцию или пресет.
            </p>
          ) : null}

          {result.notes.map((note) => (
            <p className={styles.warning} key={note}>
              {note}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
