"use client";

import Link from "next/link";
import { useState } from "react";
import { Brand } from "./brand";
import { Icon } from "./icon";
import { RouteMap } from "./route-map";

type Shape = "line" | "ring";
type Terminator = "length" | "count" | "arrive";

interface SettingsClientProps {
  docId: string;
  title: string;
}

interface Preset {
  id: string;
  name: string;
  note: string;
  shape: Shape;
  terminator: Terminator;
  length: number;
  count: number;
}

interface Weight {
  id: string;
  label: string;
  hint: string;
  value: number | null;
}

const PRESETS: Preset[] = [
  {
    id: "walk8",
    name: "Прогулка 8 км",
    note: "кольцо · 8 ± 1 км · 6 сегментов",
    shape: "ring",
    terminator: "length",
    length: 8,
    count: 6,
  },
  {
    id: "forest",
    name: "Кольцо в лесу",
    note: "кольцо · 12 км · природа важнее вида",
    shape: "ring",
    terminator: "length",
    length: 12,
    count: 8,
  },
  {
    id: "nostairs",
    name: "Без лестниц",
    note: "линия · 5 км · ровное покрытие",
    shape: "line",
    terminator: "length",
    length: 5,
    count: 5,
  },
];

const INITIAL_WEIGHTS: Weight[] = [
  { id: "quiet", label: "Тишина", hint: "мало машин и людей", value: 0.8 },
  { id: "nature", label: "Природа", hint: "парки, лес, вода", value: 0.6 },
  { id: "view", label: "Вид", hint: "смотровые и панорамы", value: null },
  { id: "flat", label: "Ровность", hint: "мягкий набор высоты", value: 0.3 },
];

const REQUIRED_POINTS = [
  { name: "Ливадийский дворец", note: "12 м от геометрии", covered: true },
  { name: "Смотровая на Ай-Петри", note: "8 м от геометрии", covered: true },
  { name: "Ласточкино гнездо", note: "4.2 км до ближайшего сегмента", covered: false },
];

const CONSTRAINTS = [
  { id: "stairs", label: "Без лестниц", note: "исключено 11 сегментов", on: true },
  { id: "busy", label: "Без оживлённых дорог", note: "исключено 4 сегмента", on: true },
  {
    id: "asphalt",
    label: "Только асфальт",
    note: "снизит покрытие примерно на 0.1",
    on: false,
  },
];

function Meter({ value, tone = "accent" }: { value: number; tone?: "accent" | "warm" }) {
  return (
    <span className={`meter${tone === "warm" ? " is-warm" : ""}`} aria-hidden="true">
      <i style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}

/**
 * Static prototype of the goal screen (`UX-97`–`UX-104`).
 *
 * All numbers are mock data; edits only illustrate behaviour. Nothing here
 * writes to a document, calls an API or rebuilds a route: a goal change is a
 * new revision and a delta, never an automatic rebuild (`UX-99`).
 */
export function SettingsClient({ docId, title }: SettingsClientProps) {
  const [shape, setShape] = useState<Shape>("ring");
  const [terminator, setTerminator] = useState<Terminator>("length");
  const [length, setLength] = useState(8);
  const [tolerance, setTolerance] = useState(1);
  const [count, setCount] = useState(6);
  const [step, setStep] = useState(250);
  const [preset, setPreset] = useState<string | null>("walk8");
  const [weights, setWeights] = useState<Weight[]>(INITIAL_WEIGHTS);
  const [constraints, setConstraints] = useState(CONSTRAINTS);
  const [seed, setSeed] = useState(42);
  const [detailsOpen, setDetailsOpen] = useState(true);

  const diff = Number((length - 7.8).toFixed(1));
  const changed =
    shape !== "ring" ||
    terminator !== "length" ||
    length !== 8 ||
    tolerance !== 1 ||
    count !== 6 ||
    preset !== "walk8";

  const applyPreset = (next: Preset) => {
    setPreset(next.id);
    setShape(next.shape);
    setTerminator(next.terminator);
    setLength(next.length);
    setCount(next.count);
  };

  const updateWeight = (id: string, value: number) => {
    setWeights((current) =>
      current.map((weight) => (weight.id === id ? { ...weight, value } : weight)),
    );
    setPreset(null);
  };

  const toggleConstraint = (id: string) => {
    setConstraints((current) =>
      current.map((constraint) =>
        constraint.id === id ? { ...constraint, on: !constraint.on } : constraint,
      ),
    );
  };

  return (
    <div className="settings-shell">
      <header className="app-bar">
        <Brand />
        <div className="breadcrumb">
          <Link href="/">Маршруты</Link>
          <span>/</span>
          <Link href={`/documents/${docId}`}>{title}</Link>
          <span>/</span>
          <span className="is-current">Цель</span>
        </div>
        <div className="top-actions">
          <span className="save-state">
            <i />
            {changed ? `сохранено 14:35 · r13` : "сохранено 14:32"}
          </span>
        </div>
      </header>

      <main className="settings-main">
        <div className="settings-header">
          <Link className="settings-back" href={`/documents/${docId}`}>
            <Icon name="chevron-left" size={16} />К редактору
          </Link>
          <span className="eyebrow">документ · {title}</span>
          <h1 className="settings-title">Цель</h1>
          <p className="settings-sub">
            Цель — желаемый результат, а не команда. Правка сохраняется новой ревизией и
            не перестраивает маршрут сама по себе.
          </p>
        </div>

        <div className="settings-grid">
          <div className="settings-col">
            <section className="card" aria-labelledby="goal-heading">
              <div className="card-head">
                <div>
                  <h2 className="card-title" id="goal-heading">
                    Форма и длина
                  </h2>
                  <p className="card-sub">Верхний уровень: то, что видно в цель-баре.</p>
                </div>
              </div>

              <div className="card-body">
                <div className="field">
                  <span className="field-label" id="shape-label">
                    Форма
                  </span>
                  <div
                    className="shape-picker"
                    role="group"
                    aria-labelledby="shape-label"
                  >
                    <button
                      type="button"
                      className={`shape-card${shape === "line" ? " is-active" : ""}`}
                      aria-pressed={shape === "line"}
                      onClick={() => {
                        setShape("line");
                        setPreset(null);
                      }}
                    >
                      <span className="shape-preview is-line" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                      <strong>Линия</strong>
                      <span>старт и финиш — разные концы</span>
                    </button>
                    <button
                      type="button"
                      className={`shape-card${shape === "ring" ? " is-active" : ""}`}
                      aria-pressed={shape === "ring"}
                      onClick={() => {
                        setShape("ring");
                        setPreset(null);
                      }}
                    >
                      <span className="shape-preview is-ring" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                      <strong>Кольцо</strong>
                      <span>финиш возвращается к старту</span>
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label" id="terminator-label">
                    Чем ограничена
                  </span>
                  <div
                    className="segmented"
                    role="group"
                    aria-labelledby="terminator-label"
                  >
                    <button
                      type="button"
                      className={terminator === "length" ? "is-active" : ""}
                      aria-pressed={terminator === "length"}
                      onClick={() => {
                        setTerminator("length");
                        setPreset(null);
                      }}
                    >
                      Длиной
                    </button>
                    <button
                      type="button"
                      className={terminator === "count" ? "is-active" : ""}
                      aria-pressed={terminator === "count"}
                      onClick={() => {
                        setTerminator("count");
                        setPreset(null);
                      }}
                    >
                      Числом сегментов
                    </button>
                    <button
                      type="button"
                      className={terminator === "arrive" ? "is-active" : ""}
                      aria-pressed={terminator === "arrive"}
                      onClick={() => {
                        setTerminator("arrive");
                        setPreset(null);
                      }}
                    >
                      Прибытием
                    </button>
                  </div>
                </div>

                {terminator === "length" ? (
                  <div className="field">
                    <div className="field-top">
                      <span className="field-label">Длина</span>
                      <span className="field-value">
                        {length}
                        <span className="field-unit">км</span>
                      </span>
                    </div>
                    <input
                      className="range"
                      type="range"
                      min={2}
                      max={24}
                      step={1}
                      value={length}
                      aria-label="Целевая длина, километры"
                      onChange={(event) => {
                        setLength(Number(event.target.value));
                        setPreset(null);
                      }}
                    />
                    <div className="range-scale" aria-hidden="true">
                      <span>2 км</span>
                      <span>24 км</span>
                    </div>
                    <div className="field-row-inline">
                      <span className="field-label">Допуск</span>
                      <div className="chip-row">
                        {[0.5, 1, 2].map((value) => (
                          <button
                            key={value}
                            type="button"
                            className={`chip${tolerance === value ? " is-active" : ""}`}
                            aria-pressed={tolerance === value}
                            onClick={() => {
                              setTolerance(value);
                              setPreset(null);
                            }}
                          >
                            ±{value} км
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {terminator === "arrive" ? (
                  <div className="field">
                    <span className="field-label">Точка прибытия</span>
                    <button className="select" type="button">
                      Ласточкино гнездо
                      <Icon name="chevron-right" size={16} />
                    </button>
                    <p className="field-note">
                      Длина станет известна только после расчёта. В цель-баре так и будет:
                      «прибыть в точку».
                    </p>
                  </div>
                ) : null}

                {terminator === "count" ? (
                  <div className="field">
                    <div className="field-top">
                      <span className="field-label">Сегментов</span>
                      <span className="field-value">{count}</span>
                    </div>
                    <div className="stepper is-wide">
                      <button
                        type="button"
                        aria-label="Меньше сегментов"
                        disabled={count <= 3}
                        onClick={() => {
                          setCount((value) => Math.max(3, value - 1));
                          setPreset(null);
                        }}
                      >
                        <Icon name="minus" size={16} />
                      </button>
                      <strong>{count}</strong>
                      <button
                        type="button"
                        aria-label="Больше сегментов"
                        onClick={() => {
                          setCount((value) => Math.min(12, value + 1));
                          setPreset(null);
                        }}
                      >
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                    {shape === "ring" ? (
                      <p className="field-note">
                        Для кольца минимум 3 сегмента: замыкающий входит в число.
                      </p>
                    ) : null}
                    <p className="field-note">
                      Длина не задана — маршрут остановится на {count} сегментах, и в
                      цель-баре не появится скрытое «примерно 8 км».
                    </p>
                  </div>
                ) : null}

                <div className="field-row-inline">
                  <div>
                    <span className="field-label">Шаг для генерации</span>
                    <p className="field-note">Через сколько метров ставить узлы.</p>
                  </div>
                  <div className="chip-row">
                    {[150, 250, 400].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`chip${step === value ? " is-active" : ""}`}
                        aria-pressed={step === value}
                        onClick={() => {
                          setStep(value);
                        }}
                      >
                        {value} м
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="card" aria-labelledby="points-heading">
              <div className="card-head">
                <div>
                  <h2 className="card-title" id="points-heading">
                    Обязательные точки
                  </h2>
                  <p className="card-sub">
                    Это вход генератора, а не узлы маршрута. Покрытие — «проходит рядом»,
                    радиус 25 м.
                  </p>
                </div>
                <span className="pill pill-green">2 из 3</span>
              </div>
              <div className="card-body">
                <ul className="point-list">
                  {REQUIRED_POINTS.map((point) => (
                    <li
                      className={`point-row${point.covered ? " is-covered" : ""}`}
                      key={point.name}
                    >
                      <span className="point-mark">
                        <Icon name="flag" size={17} />
                      </span>
                      <div className="point-text">
                        <strong>{point.name}</strong>
                        <span>{point.note}</span>
                      </div>
                      <span
                        className={`pill ${point.covered ? "pill-green" : "pill-warm"}`}
                      >
                        {point.covered ? "покрыта" : "не покрыта"}
                      </span>
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label="Убрать точку"
                      >
                        <Icon name="close" size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
                <button className="btn btn-secondary btn-block" type="button">
                  <Icon name="plus" />
                  Добавить точку на карте
                </button>
                <p className="hint">
                  Удалённый сегмент возвращает точку в пул сразу — без «тихого»
                  исключения.
                </p>
              </div>
            </section>

            <section className="card" aria-labelledby="character-heading">
              <div className="card-head">
                <div>
                  <h2 className="card-title" id="character-heading">
                    Характер и ограничения
                  </h2>
                  <p className="card-sub">Подробный уровень: пресеты, веса, запреты.</p>
                </div>
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  aria-expanded={detailsOpen}
                  onClick={() => {
                    setDetailsOpen((open) => !open);
                  }}
                >
                  {detailsOpen ? "Свернуть" : "Подробно"}
                  <Icon name={detailsOpen ? "chevron-left" : "chevron-right"} size={15} />
                </button>
              </div>

              {detailsOpen ? (
                <div className="card-body">
                  <div className="field">
                    <span className="field-label">Пресеты</span>
                    <div className="preset-grid">
                      {PRESETS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`preset-card${preset === item.id ? " is-active" : ""}`}
                          aria-pressed={preset === item.id}
                          onClick={() => {
                            applyPreset(item);
                          }}
                        >
                          <strong>{item.name}</strong>
                          <span>{item.note}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-note">
                      {preset
                        ? "Пресет выбран: его числа видны рядом, а не спрятаны."
                        : "Свой профиль: ручная правка весов сняла подсветку пресета."}
                    </p>
                  </div>

                  <div className="field">
                    <span className="field-label">Веса</span>
                    <ul className="weight-list">
                      {weights.map((weight) => (
                        <li className="weight-row" key={weight.id}>
                          <div className="weight-head">
                            <div>
                              <strong>{weight.label}</strong>
                              <span>{weight.hint}</span>
                            </div>
                            {weight.value === null ? (
                              <span className="pill pill-warm">нет данных</span>
                            ) : (
                              <span className="weight-value">
                                {weight.value.toFixed(2)}
                              </span>
                            )}
                          </div>
                          {weight.value === null ? (
                            <div className="weight-unknown">
                              <span>
                                Значение неизвестно и не считается нулём. Признак
                                исключён, остальные веса перенормированы.
                              </span>
                              <button className="btn btn-ghost btn-sm" type="button">
                                Задать вручную
                              </button>
                            </div>
                          ) : (
                            <div className="weight-control">
                              <input
                                className="range"
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={weight.value}
                                aria-label={`Вес: ${weight.label}`}
                                onChange={(event) => {
                                  updateWeight(weight.id, Number(event.target.value));
                                }}
                              />
                              <Meter value={weight.value} />
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="field">
                    <span className="field-label">Ограничения</span>
                    <p className="field-note">
                      Это фильтры: сегмент, нарушающий запрет, не попадает в маршрут
                      вообще.
                    </p>
                    <ul className="toggle-list">
                      {constraints.map((constraint) => (
                        <li className="toggle-row" key={constraint.id}>
                          <div>
                            <strong>{constraint.label}</strong>
                            <span>{constraint.note}</span>
                          </div>
                          <button
                            className={`switch${constraint.on ? " is-on" : ""}`}
                            type="button"
                            role="switch"
                            aria-checked={constraint.on}
                            aria-label={constraint.label}
                            onClick={() => {
                              toggleConstraint(constraint.id);
                            }}
                          >
                            <i />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="field-row-inline">
                    <div>
                      <span className="field-label">Seed</span>
                      <p className="field-note">
                        Повторный прогон с тем же seed даёт тот же каркас.
                      </p>
                    </div>
                    <div className="seed-row">
                      <strong className="seed-value">{seed}</strong>
                      <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => {
                          setSeed((value) => value + 1);
                        }}
                      >
                        <Icon name="undo" size={15} />
                        Новый
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>

          <aside className="settings-aside" aria-label="Что изменится">
            <section className="card is-sticky">
              <div className="card-head is-compact">
                <div>
                  <h2 className="card-title">Сейчас в документе</h2>
                  <p className="card-sub">Маршрут не перестроен.</p>
                </div>
              </div>
              <div className="settings-preview">
                <RouteMap variant="loop" mini />
              </div>
              <div className="card-body is-tight">
                <dl className="metric-list">
                  <div>
                    <dt>Длина</dt>
                    <dd>7.8 км</dd>
                  </div>
                  <div>
                    <dt>Форма</dt>
                    <dd>кольцо · пешком</dd>
                  </div>
                  <div>
                    <dt>Обязательные</dt>
                    <dd>2 / 3</dd>
                  </div>
                  <div>
                    <dt>Покрытие</dt>
                    <dd>0.93</dd>
                  </div>
                </dl>
              </div>

              <div className="delta-card">
                <span className="delta-kicker">
                  {changed ? "после сохранения цели" : "цель совпадает"}
                </span>
                {terminator === "length" ? (
                  <>
                    <strong>
                      {length} ± {tolerance} км
                    </strong>
                    {diff > 0.05 ? (
                      <p>
                        Не хватает {diff.toFixed(1)} км до цели.{" "}
                        <span className="is-accent">Догенерировать</span> — решение за
                        вами.
                      </p>
                    ) : diff < -0.05 ? (
                      <p>
                        Лишние {Math.abs(diff).toFixed(1)} км. Цель не удаляет сегменты
                        сама: <span className="is-warm">удалить сегменты</span>.
                      </p>
                    ) : (
                      <p>Маршрут уже почти в цели: 7.8 / {length} км.</p>
                    )}
                  </>
                ) : terminator === "count" ? (
                  <>
                    <strong>{count} сегментов</strong>
                    <p>
                      Сейчас 5 сегментов.{" "}
                      <span className="is-accent">
                        {count > 5 ? "догенерировать" : "удалить сегменты"}
                      </span>
                      .
                    </p>
                  </>
                ) : (
                  <>
                    <strong>прибыть в точку</strong>
                    <p>Длина ещё не известна — это не ноль и не «8 км по умолчанию».</p>
                  </>
                )}
                <div className="delta-actions">
                  <Link className="btn btn-secondary btn-sm" href={`/documents/${docId}`}>
                    <Icon name="edit" size={15} />К редактору
                  </Link>
                  <button className="btn btn-ghost btn-sm" type="button">
                    <Icon name="undo" size={15} />
                    Вернуть как было
                  </button>
                </div>
              </div>

              {changed ? (
                <p className="revision-note">
                  Правка станет ревизией <strong>r13</strong>. Кнопки «Сохранить» нет.
                </p>
              ) : null}
            </section>
          </aside>
        </div>
      </main>

      <footer className="goal-bar">
        <div className="goal-main">
          <span className="goal-kicker">сейчас</span>
          <strong className="goal-number">7.8 км</strong>
          <span className="goal-progress" aria-hidden="true">
            <i style={{ width: "97%" }} />
          </span>
        </div>
        <div className="goal-facts">
          <span>кольцо · пешком · 2/3 обязательных</span>
          <span className="goal-delta">
            {terminator === "length"
              ? `цель ${length} ± ${tolerance} км`
              : "цель без длины"}
          </span>
        </div>
        <div className="goal-actions">
          <Link className="btn btn-secondary btn-sm" href={`/documents/${docId}`}>
            <Icon name="chevron-left" size={15} />К редактору
          </Link>
        </div>
      </footer>
    </div>
  );
}
