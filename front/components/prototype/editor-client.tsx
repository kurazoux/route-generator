"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Brand } from "./brand";
import { Icon, type IconName } from "./icon";
import { RouteMap, type RouteMapVariant } from "./route-map";

type Panel =
  "generate" | "propose" | "connect" | "delete" | "required" | "history" | "export";

type DemoState = "complete" | "break" | "empty";

interface EditorProps {
  docId: string;
  title: string;
  initialDemo?: DemoState;
}

interface Segment {
  n: number;
  from: string;
  to: string;
  km: number;
  min: number;
  ascent: number;
  match: number;
  tags: string[];
}

const SEGMENTS: Segment[] = [
  {
    n: 1,
    from: "Старт",
    to: "Смотровая",
    km: 1.4,
    min: 19,
    ascent: 64,
    match: 0.88,
    tags: ["тихо", "вид"],
  },
  {
    n: 2,
    from: "Смотровая",
    to: "Ливадия",
    km: 1.7,
    min: 22,
    ascent: 38,
    match: 0.81,
    tags: ["парк"],
  },
  {
    n: 3,
    from: "Ливадия",
    to: "Гаспра",
    km: 1.9,
    min: 24,
    ascent: 52,
    match: 0.76,
    tags: ["серпантин"],
  },
  {
    n: 4,
    from: "Гаспра",
    to: "Берег",
    km: 1.6,
    min: 20,
    ascent: 12,
    match: 0.9,
    tags: ["море"],
  },
  {
    n: 5,
    from: "Берег",
    to: "Старт",
    km: 1.2,
    min: 15,
    ascent: 28,
    match: 0.84,
    tags: ["набережная"],
  },
];

const FALLBACK_SEGMENT: Segment = {
  n: 3,
  from: "Ливадия",
  to: "Гаспра",
  km: 1.9,
  min: 24,
  ascent: 52,
  match: 0.76,
  tags: ["серпантин"],
};

const TOOLS: { id: Panel; label: string; icon: IconName }[] = [
  { id: "generate", label: "Генерация", icon: "sparkles" },
  { id: "propose", label: "Пошаговая", icon: "steps" },
  { id: "connect", label: "Соединить", icon: "link" },
  { id: "delete", label: "Удалить", icon: "trash" },
];

const EXTRAS: { id: Panel; label: string; icon: IconName }[] = [
  { id: "required", label: "Точки", icon: "flag" },
  { id: "history", label: "История", icon: "clock" },
  { id: "export", label: "Экспорт", icon: "download" },
];

const PANEL_TITLES: Record<Panel, string> = {
  generate: "Генерация",
  propose: "Пошаговая сборка",
  connect: "Соединение",
  delete: "Удаление сегмента",
  required: "Обязательные точки",
  history: "История ревизий",
  export: "Экспорт",
};

const PANEL_ICONS: Record<Panel, IconName> = {
  generate: "sparkles",
  propose: "steps",
  connect: "link",
  delete: "trash",
  required: "flag",
  history: "clock",
  export: "download",
};

const REQUIRED_POINTS = [
  {
    name: "Ливадийский дворец",
    note: "12 м от геометрии · радиус 25 м",
    covered: true,
  },
  {
    name: "Смотровая на Ай-Петри",
    note: "8 м от геометрии · радиус 25 м",
    covered: true,
  },
  {
    name: "Ласточкино гнездо",
    note: "4.2 км до ближайшего сегмента",
    covered: false,
  },
];

const REVISIONS = [
  { id: 12, text: "Применён каркас", delta: "+1.9 км", time: "14:32" },
  { id: 11, text: "Удалён сегмент", delta: "−1.2 км", time: "14:18" },
  { id: 10, text: "Изменена цель на 8 км", delta: "8 ± 1 км", time: "14:05" },
  { id: 9, text: "Соединены концы", delta: "+2.4 км", time: "13:52" },
];

function PanelHead({ panel, onClose }: { panel: Panel; onClose: () => void }) {
  return (
    <div className="panel-head">
      <span className="panel-icon">
        <Icon name={PANEL_ICONS[panel]} />
      </span>
      <h2 className="panel-title">{PANEL_TITLES[panel]}</h2>
      <button className="icon-btn" type="button" onClick={onClose} aria-label="Закрыть">
        <Icon name="close" />
      </button>
    </div>
  );
}

function Blocked({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="blocked">
      <span className="blocked-icon">
        <Icon name="alert" size={20} />
      </span>
      <strong>{title}</strong>
      <p>{text}</p>
      <button className="btn btn-secondary btn-block" type="button" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

/** Interactive, but entirely mock: no API, routing or persistence. */
export function EditorClient({ docId, title, initialDemo = "complete" }: EditorProps) {
  const [panel, setPanel] = useState<Panel | null>("generate");
  const [demo, setDemo] = useState<DemoState>(initialDemo);
  const [skeleton, setSkeleton] = useState(false);
  const [selected, setSelected] = useState(3);
  const [segments, setSegments] = useState(3);
  const [toast, setToast] = useState<string | null>(null);

  // On phones a tool panel is a bottom sheet: opening the editor with one
  // expanded would hide the route completely. Start with the map instead.
  useEffect(() => {
    if (window.matchMedia("(max-width: 760px)").matches) {
      setPanel(null);
    }
  }, []);

  const variant: RouteMapVariant =
    demo === "empty"
      ? "empty"
      : demo === "break"
        ? "break"
        : skeleton
          ? "skeleton"
          : "loop";

  const selectedSegment =
    SEGMENTS.find((segment) => segment.n === selected) ?? FALLBACK_SEGMENT;

  const open = (next: Panel) => {
    setPanel((current) => (current === next ? null : next));
  };

  const applySkeleton = () => {
    setSkeleton(false);
    setDemo("complete");
    setPanel(null);
    setToast("Каркас применён · добавлено 1.9 км");
  };

  const renderPanel = (): ReactNode => {
    if (!panel) return null;

    if (panel === "generate") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          {demo === "empty" ? (
            <Blocked
              title="Сначала поставьте старт"
              text="Старт — первый узел. Пока его нет, генератору не от чего отталкиваться."
              action="Поставить старт на карте"
              onAction={() => {
                setDemo("complete");
                setToast("Старт поставлен");
              }}
            />
          ) : demo === "break" ? (
            <Blocked
              title="Маршрут разорван"
              text="Генеративные инструменты работают только с полным маршрутом. Сначала соедините концы."
              action="Перейти к соединению"
              onAction={() => {
                setPanel("connect");
              }}
            />
          ) : (
            <>
              <div className="slice-grid">
                <span>Точка отсчёта</span>
                <strong>Старт · Смотровая</strong>
                <span>Форма</span>
                <strong>Кольцо</strong>
                <span>Цель</span>
                <strong>8 ± 1 км</strong>
                <span>Остаток</span>
                <strong className="is-warm">0.2 км</strong>
                <span>Вкус</span>
                <strong>Прогулка · тихо</strong>
                <span>Ограничения</span>
                <strong>без лестниц</strong>
              </div>

              <div className="panel-actions">
                <button
                  className="btn btn-primary btn-block"
                  type="button"
                  onClick={() => {
                    setSkeleton(true);
                  }}
                >
                  <Icon name="sparkles" />
                  Построить каркас
                </button>
                <span className="hint">Один каркас за прогон · seed 42</span>
              </div>

              {skeleton ? (
                <div className="proposal-card">
                  <div className="proposal-head">
                    <span>каркас · seed 42</span>
                    <span className="pill pill-green">готов</span>
                  </div>
                  <div className="proposal-stats">
                    <div>
                      <strong>+1.9 км</strong>
                      <span>длина</span>
                    </div>
                    <div>
                      <strong>+210 м</strong>
                      <span>набор</span>
                    </div>
                    <div>
                      <strong>0.93</strong>
                      <span>покрытие</span>
                    </div>
                  </div>
                  <div className="proposal-rows">
                    <span>Станет</span>
                    <strong>7.8 / 8 км</strong>
                    <span>Замыкание</span>
                    <strong>1.1 км</strong>
                    <span>Обязательные</span>
                    <strong>2 из 3</strong>
                  </div>
                  <div className="match-row">
                    <span>match</span>
                    <span className="match-bar">
                      <i style={{ width: "81%" }} />
                    </span>
                    <span>0.81</span>
                  </div>
                  <div className="proposal-actions">
                    <button
                      className="btn btn-primary"
                      type="button"
                      onClick={applySkeleton}
                    >
                      Применить
                    </button>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => {
                        setToast("Новый каркас · seed 43");
                      }}
                    >
                      Ещё раз
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => {
                        setPanel("export");
                      }}
                    >
                      Экспорт
                    </button>
                  </div>
                  <span className="hint">Каркас доступен ещё 24 мин</span>
                </div>
              ) : (
                <div className="empty-note">
                  Каркас появится на карте. Документ не меняется до применения.
                </div>
              )}
            </>
          )}
        </>
      );
    }

    if (panel === "propose") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          {demo !== "complete" ? (
            <Blocked
              title={demo === "empty" ? "Сначала поставьте старт" : "Маршрут разорван"}
              text="Пошаговая сборка продолжает полный маршрут от одного из его концов."
              action={demo === "empty" ? "Поставить старт" : "Соединить концы"}
              onAction={() => {
                if (demo === "empty") {
                  setDemo("complete");
                } else {
                  setPanel("connect");
                }
              }}
            />
          ) : (
            <>
              <div className="field-row">
                <span className="field-label">Точка отсчёта</span>
                <button className="select" type="button">
                  Старт · Смотровая
                  <Icon name="chevron-right" size={16} />
                </button>
              </div>
              <div className="field-row">
                <span className="field-label">Форма</span>
                <div className="segmented">
                  <button type="button" aria-pressed="false">
                    Линия
                  </button>
                  <button type="button" aria-pressed="true" className="is-active">
                    Кольцо
                  </button>
                </div>
              </div>
              <div className="field-row">
                <span className="field-label">Сегментов</span>
                <div className="stepper">
                  <button
                    type="button"
                    aria-label="Меньше сегментов"
                    disabled={segments <= 3}
                    onClick={() => {
                      setSegments((value) => Math.max(3, value - 1));
                    }}
                  >
                    <Icon name="minus" size={16} />
                  </button>
                  <strong>{segments}</strong>
                  <button
                    type="button"
                    aria-label="Больше сегментов"
                    onClick={() => {
                      setSegments((value) => Math.min(8, value + 1));
                    }}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
              </div>
              <div className="forecast">
                <div>
                  <span>Добавится</span>
                  <strong>~6.2 км</strong>
                </div>
                <div>
                  <span>Станет</span>
                  <strong>7.8 / 8 км</strong>
                </div>
                <div>
                  <span>Замыкание</span>
                  <strong>1.1 км</strong>
                </div>
                <div>
                  <span>Покроет</span>
                  <strong>1 точку</strong>
                </div>
              </div>
              <button
                className="btn btn-primary btn-block"
                type="button"
                onClick={() => {
                  setSkeleton(true);
                  setToast(`Построено ${segments} сегмента`);
                }}
              >
                <Icon name="steps" />
                Построить {segments} сегмента
              </button>
              <p className="hint">
                Замыкающий сегмент входит в число. Для кольца минимум 3 — кнопка меньше не
                опускается.
              </p>
            </>
          )}
        </>
      );
    }

    if (panel === "connect") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          {demo === "break" ? (
            <>
              <p className="panel-lead">
                Выберите два существующих конца. Середина маршрута недоступна: это создало
                бы ветвление.
              </p>
              <div className="endpoints">
                <button className="endpoint is-selected" type="button">
                  <span>A</span>
                  конец линии
                </button>
                <span className="endpoint-arrow">→</span>
                <button className="endpoint" type="button">
                  <span>B</span>
                  конец линии
                </button>
              </div>
              <div className="price-card">
                <strong>A → B · добавит ~2.4 км</strong>
                <span>Станет 7.8 / 8 км · покроет 1 обязательную точку</span>
                <span>Концы одной компоненты замкнут кольцо.</span>
              </div>
              <button
                className="btn btn-primary btn-block"
                type="button"
                onClick={() => {
                  setDemo("complete");
                  setPanel(null);
                  setToast("Концы соединены · добавлено 2.4 км");
                }}
              >
                <Icon name="link" />
                Соединить концы
              </button>
            </>
          ) : (
            <>
              <div className="empty-note is-success">
                <Icon name="check" />
                Маршрут не разорван. Кольцо уже замкнуто: концы совпадают.
              </div>
              <p className="hint">
                Соединение нужно, когда маршрут распался на две части. Удалите внутренний
                сегмент, чтобы увидеть это состояние.
              </p>
            </>
          )}
        </>
      );
    }

    if (panel === "delete") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          <div className="delete-card">
            <span className="segment-index">{selectedSegment.n}</span>
            <div>
              <strong>
                {selectedSegment.from} → {selectedSegment.to}
              </strong>
              <span>
                {selectedSegment.km} км · {selectedSegment.min} мин · +
                {selectedSegment.ascent} м
              </span>
            </div>
            <strong className="delete-price">−{selectedSegment.km} км</strong>
          </div>
          <div className="warning-note">
            <Icon name="alert" size={18} />
            <p>
              Маршрут станет{" "}
              <strong>{(7.8 - selectedSegment.km).toFixed(1)} / 8 км</strong>. Если это
              внутренний сегмент, появятся два конца и разрыв.
            </p>
          </div>
          <div className="panel-actions is-row">
            <button
              className="btn btn-danger"
              type="button"
              onClick={() => {
                setPanel(null);
                setToast(`Сегмент удалён · −${selectedSegment.km} км`);
              }}
            >
              <Icon name="trash" />
              Удалить сегмент
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setPanel(null);
              }}
            >
              Отмена
            </button>
          </div>
          <p className="hint">Отмена доступна в истории ревизий.</p>
        </>
      );
    }

    if (panel === "required") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          <div className="required-list">
            {REQUIRED_POINTS.map((point) => (
              <div
                className={`required-row${point.covered ? " is-covered" : ""}`}
                key={point.name}
              >
                <span className="required-mark">
                  <Icon name="flag" size={17} />
                </span>
                <div>
                  <strong>{point.name}</strong>
                  <span>{point.note}</span>
                </div>
                <span className={`pill ${point.covered ? "pill-green" : "pill-warm"}`}>
                  {point.covered ? "покрыта" : "не покрыта"}
                </span>
              </div>
            ))}
          </div>
          <button className="btn btn-secondary btn-block" type="button">
            <Icon name="plus" />
            Добавить точку на карте
          </button>
          <p className="hint">
            «Покрыта» значит «маршрут проходит рядом»: радиус 25 м. Удалённый сегмент
            сразу возвращает точку в пул.
          </p>
        </>
      );
    }

    if (panel === "history") {
      return (
        <>
          <PanelHead
            panel={panel}
            onClose={() => {
              setPanel(null);
            }}
          />
          <div className="history-list">
            {REVISIONS.map((revision) => (
              <div className="history-row" key={revision.id}>
                <span className="revision-id">r{revision.id}</span>
                <div>
                  <strong>{revision.text}</strong>
                  <span>{revision.time}</span>
                </div>
                <span className="revision-delta">{revision.delta}</span>
                <button className="btn btn-ghost btn-sm" type="button">
                  Вернуться
                </button>
              </div>
            ))}
          </div>
          <p className="hint">
            Возврат создаёт новую ревизию с содержимым выбранной. История не
            переписывается.
          </p>
        </>
      );
    }

    return (
      <>
        <PanelHead
          panel={panel}
          onClose={() => {
            setPanel(null);
          }}
        />
        <div className="format-grid">
          <button className="format-card is-active" type="button">
            <strong>GPX</strong>
            <span>для часов и телефона</span>
          </button>
          <button className="format-card" type="button">
            <strong>GeoJSON</strong>
            <span>для карт и ГИС</span>
          </button>
        </div>
        <div className="export-note">
          <Icon name="download" />
          <div>
            <strong>koltso-v-yalte_7.8km.gpx</strong>
            <span>Экспорт не меняет документ и не требует применения каркаса.</span>
          </div>
        </div>
        <button className="btn btn-primary btn-block" type="button">
          <Icon name="download" />
          Скачать файл
        </button>
        {skeleton ? (
          <p className="hint">
            Можно скачать и неприменённый каркас: он живёт внутри предложения.
          </p>
        ) : null}
      </>
    );
  };

  return (
    <div className="editor">
      <header className="app-bar">
        <Brand />
        <div className="breadcrumb">
          <Link href="/">Маршруты</Link>
          <span>/</span>
          <span className="is-current">{title}</span>
        </div>
        <div className="top-actions">
          <span className="save-state">
            <i />
            сохранено 14:32
          </span>
          <span className="guest-chip">
            <Icon name="user" size={15} />
            Гость · временно
          </span>
        </div>
      </header>

      {demo === "break" ? (
        <div className="break-strip" role="status">
          <span className="break-badge">
            <Icon name="alert" size={18} />
          </span>
          <div className="break-strip-text">
            <strong>Маршрут разорван</strong>
            <span>Два конца не соединены · генеративные инструменты недоступны</span>
          </div>
          <button
            className="btn btn-danger btn-sm"
            type="button"
            onClick={() => {
              setPanel("connect");
            }}
          >
            <Icon name="link" size={15} />
            Соединить
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              setToast("Удаление отменено");
            }}
          >
            Отменить
          </button>
        </div>
      ) : null}

      <div className="editor-body">
        <section className="map-pane" aria-label="Карта маршрута">
          <RouteMap variant={variant} />

          <nav className="map-toolbar" aria-label="Инструменты маршрута">
            {TOOLS.map((tool) => (
              <button
                className={`tool-btn${panel === tool.id ? " is-active" : ""}`}
                key={tool.id}
                type="button"
                aria-pressed={panel === tool.id}
                onClick={() => {
                  open(tool.id);
                }}
              >
                <Icon name={tool.icon} />
                <span>{tool.label}</span>
              </button>
            ))}
            <span className="toolbar-divider" aria-hidden="true" />
            {EXTRAS.map((tool) => (
              <button
                className={`tool-btn is-compact${panel === tool.id ? " is-active" : ""}`}
                key={tool.id}
                type="button"
                aria-pressed={panel === tool.id}
                onClick={() => {
                  open(tool.id);
                }}
              >
                <Icon name={tool.icon} />
                <span>{tool.label}</span>
              </button>
            ))}
            <Link className="tool-btn is-compact" href={`/documents/${docId}/settings`}>
              <Icon name="target" />
              <span>Цель</span>
            </Link>
          </nav>

          <div className="demo-switch" role="group" aria-label="Состояние демо">
            <span>демо</span>
            <button
              type="button"
              className={demo === "complete" ? "is-active" : ""}
              aria-pressed={demo === "complete"}
              onClick={() => {
                setDemo("complete");
                setSkeleton(false);
              }}
            >
              полный
            </button>
            <button
              type="button"
              className={demo === "break" ? "is-active" : ""}
              aria-pressed={demo === "break"}
              onClick={() => {
                setDemo("break");
                setSkeleton(false);
              }}
            >
              разрыв
            </button>
            <button
              type="button"
              className={demo === "empty" ? "is-active" : ""}
              aria-pressed={demo === "empty"}
              onClick={() => {
                setDemo("empty");
                setSkeleton(false);
              }}
            >
              пустой
            </button>
          </div>

          {demo === "empty" ? (
            <div className="empty-hint">
              <span className="empty-kicker">документ пуст</span>
              <h2>Поставьте старт</h2>
              <p>
                Один клик по карте станет первым узлом. Пока старта нет, инструменты
                объясняют, чего не хватает.
              </p>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  setDemo("complete");
                  setToast("Старт поставлен");
                }}
              >
                <Icon name="map" />
                Поставить старт здесь
              </button>
            </div>
          ) : null}

          {panel ? (
            <aside className="panel" aria-label={PANEL_TITLES[panel]}>
              {renderPanel()}
            </aside>
          ) : null}

          <div className="map-controls">
            <button type="button" aria-label="Приблизить">
              <Icon name="zoom-in" />
            </button>
            <button type="button" aria-label="Отдалить">
              <Icon name="zoom-out" />
            </button>
            <button type="button" aria-label="Слои карты">
              <Icon name="layers" />
            </button>
          </div>

          <div className="map-legend">
            <span>
              <i className="legend-line" />
              сегмент
            </span>
            <span>
              <i className="legend-flag" />
              обязательная
            </span>
            <span>
              <i className="legend-break" />
              разрыв
            </span>
          </div>

          {toast ? (
            <div className="toast" role="status">
              <Icon name="check" size={16} />
              {toast}
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => {
                  setToast(null);
                }}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : null}
        </section>

        <aside className="segments-panel" aria-label="Сегменты маршрута">
          <div className="segments-head">
            <div>
              <span className="segments-kicker">Маршрут</span>
              <strong>{demo === "empty" ? "0 сегментов" : "5 сегментов · 7.8 км"}</strong>
            </div>
            <button className="icon-btn" type="button" aria-label="Добавить узел">
              <Icon name="plus" />
            </button>
          </div>

          {demo === "break" ? (
            <div className="break-note">
              <Icon name="alert" size={16} />
              Разрыв после «Смотровой» · 2.4 км
            </div>
          ) : null}

          <div className="segments-list">
            {demo === "empty" ? (
              <div className="segments-empty">
                <span className="segments-empty-icon">
                  <Icon name="route" size={22} />
                </span>
                <strong>Пока нет сегментов</strong>
                <p>
                  Поставьте старт на карте, затем добавьте второй узел или запустите
                  генерацию.
                </p>
              </div>
            ) : (
              SEGMENTS.map((segment) => (
                <div
                  className={`segment-card${selected === segment.n ? " is-selected" : ""}`}
                  key={segment.n}
                >
                  <button
                    className="segment-main"
                    type="button"
                    onClick={() => {
                      setSelected(segment.n);
                    }}
                  >
                    <span className="segment-top">
                      <span className="segment-index">{segment.n}</span>
                      <strong>{segment.km} км</strong>
                      <span className="segment-meta">
                        {segment.min} мин · +{segment.ascent} м
                      </span>
                    </span>
                    <span className="segment-route">
                      {segment.from} → {segment.to}
                    </span>
                    <span className="segment-tags">
                      {segment.tags.map((tag) => (
                        <span className="tag" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </span>
                    <span className="match-row">
                      <span>match</span>
                      <span className="match-bar">
                        <i style={{ width: `${Math.round(segment.match * 100)}%` }} />
                      </span>
                      <span>{segment.match.toFixed(2)}</span>
                    </span>
                  </button>
                  <button
                    className="icon-btn segment-delete"
                    type="button"
                    aria-label={`Удалить сегмент ${segment.n}`}
                    onClick={() => {
                      setSelected(segment.n);
                      setPanel("delete");
                    }}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <footer className="goal-bar">
        <div className="goal-main">
          <span className="goal-kicker">цель</span>
          <strong className="goal-number">
            {demo === "empty" ? "маршрута ещё нет" : "7.8 / 8 км"}
          </strong>
          {demo !== "empty" ? (
            <span className="goal-progress" aria-hidden="true">
              <i style={{ width: "97%" }} />
            </span>
          ) : null}
        </div>
        <div className="goal-facts">
          {demo === "break" ? (
            <span className="is-danger">маршрут разорван</span>
          ) : (
            <span>
              {demo === "empty"
                ? "кольцо · пешком"
                : "кольцо · пешком · 2/3 обязательных"}
            </span>
          )}
          {demo === "complete" ? (
            <span className="goal-delta">не хватает 0.2 км</span>
          ) : null}
        </div>
        <div className="goal-actions">
          <Link
            className="btn btn-secondary btn-sm"
            href={`/documents/${docId}/settings`}
          >
            <Icon name="target" size={15} />
            Изменить цель
          </Link>
        </div>
      </footer>
    </div>
  );
}
