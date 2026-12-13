# HTTP API

> **Исторический документ (v0.1).** Актуальное ТЗ — [`docs/tz`](tz/README.md).
> Текст ниже описывает предыдущую ипостась продукта и не является контрактом.

**Статус:** реализовано, ждёт ревью
**Связано:** `ARCHITECTURE.md`, `FEATURES.md`, `PREFERENCES.md`, `SCOPE.md`

---

## 1. Контракт как граница

API — не DTO и не «то, что удобно вернуть». Это граница, через которую клиент
видит продукт. Если клиент знает про `highway=primary`, `trekking` или
`filtered ascend`, значит деталь реализации протекла наружу и её больше нельзя
заменить, не сломав клиента.

Отсюда правило: **контракт описывает домен, а не движок**. Всё техническое живёт
в `diagnostics`, доступном только разработке и только на чтение.

---

## 2. Инварианты

1. **Один блок — одна ответственность.** Поле не может быть одновременно
   фильтром и весом.
2. **Невалидные состояния невыразимы.** Не `loop: true` + `end`, а
   discriminated union.
3. **Закрытые словари.** Неизвестное значение — `400`, а не тихий no-op.
4. **Имя содержит единицу.** `targetKm`, `ascentM`, `pavedShare`. Клиент не
   гадает, метры это или километры.
5. **Техническое — только в `diagnostics`.** Вход технических полей не
   принимает.
6. **Ответ не дублирует поля и не эхом возвращает запрос.** Возвращается то,
   что применено.
7. **Ошибка адресует поле.** `preferences.weights["poi.foo"]`, а не «что-то не
   так».
8. **Зависимости идут в одну сторону:** HTTP DTO → domain input → core.

---

## 3. Границы и SRP

### 3.1. Что контракт знает и чего не знает

| Знает (домен)                   | Не знает (техника)                         |
| ------------------------------- | ------------------------------------------ |
| петля / линия, старт, километры | `highway=*`, `surface=*`, OSM way id       |
| пешком / велосипед / машина     | `trekking`, `hiking-mountain`, `car-vario` |
| «не круче 10%», «без лестниц»   | сегменты, окна, перцентили                 |
| веса характеристик              | Dem, SRTM, `filtered ascend`               |
| сколько вариантов вернуть       | MMR, overscan, порядок планов              |

Всё из правой колонки может появляться только в `diagnostics`.

### 3.2. Владелец каждого блока

| Блок контракта | Domain-объект           | Модуль-владелец перевода |
| -------------- | ----------------------- | ------------------------ |
| `route`        | `RoutePlanRequest`      | `generation/plans`       |
| `activity`     | `Activity`              | `routing/profile-map`    |
| `limits`       | `RouteConstraints`      | `core/constraints`       |
| `preferences`  | `WeightProfile`         | `core/profiles`          |
| `output`       | `SelectionOptions`      | `generation/select`      |
| `diagnostics`  | `GenerationDiagnostics` | `generation` + `routing` |

Правило: **перевод живёт ровно в одном модуле**. Замена BRouter на другой движок
меняет `routing/`, контракт не шевелится. Добавление `hike` расширяет enum и
маппинг, остальное — нет.

### 3.3. Слои

```
HTTP DTO (api/dto, zod)
        │  маппинг, один раз на границе
        ▼
Domain input (core + generation)
        │
        ▼
Core-расчёты (без I/O)
```

- Контроллер не считает и не знает про OSM.
- Core не знает про HTTP, Nest и fetch.
- DTO-типы не переиспользуются как доменные: совпадение формы — не повод
  склеивать роли.
- Валидация — один раз, на границе. Внутри всё уже типизировано.

---

## 4. `POST /routes`

Глагол в пути (`/generate`) — RPC-привычка. Ресурс понятнее, а переименование
дешёвое, пока потребителей два: dev-консоль и тесты. Ответ — `200`, потому что
маршрут не сохраняется.

### 4.1. Запрос

```ts
interface RouteRequest {
  route:
    | {
        shape: "loop";
        start: Point;
        end?: Point; // необязательная точка разворота
        targetKm: number;
        toleranceKm?: number; // default 5
        uniqueRoad?: boolean; // default false
      }
    | {
        shape: "line";
        start: Point;
        end?: Point; // если нет — бэкенд выберет финиш сам
        targetKm?: number; // размер автоматического финиша, default 10
      };

  activity: "walk" | "bike" | "car"; // обязателен, без дефолта

  limits?: {
    maxGradientPct?: number; // 0..40, default 12
    maxSteps?: number; // >= 0, absent = no limit
    allowFerry?: boolean; // default false
    allowPrivate?: boolean; // default false
  };

  preferences?: {
    presetId?: string;
    weights?: Partial<Record<FeatureId, number>>;
  };

  output?: {
    variants?: number; // 1..5, default 3
    diagnostics?: boolean; // default false
  };
}

interface Point {
  lat: number;
  lon: number;
}
```

Семантика:

- `activity` один. Массив режимов, который всё равно схлопывается в один
  профиль, — это ложь в контракте.
- `limits` — только физика и безопасность. OSM-классов здесь нет.
- `weights` валидируются по реестру `FeatureId`. Опечатка — `400`.
- `presetId` вместо `profileId`: слово «profile» перестаёт означать три разные
  вещи (пресет вкуса, профиль BRouter, профиль пользователя).
- `route` — union, поэтому «петля с концом» и «линия без конца» выражены явно, а
  не угадываются по набору полей.
- `loop.end` — необязательная точка разворота: кольцо должно доехать до неё и
  вернуться в `start`. Если длины хватает, строится окружность через обе точки и
  маршрут не повторяет себя; если нет — «баллон» с подъездом к точке разворота.
- `uniqueRoad` есть только у петли: это жёсткое требование не ехать по одной
  дороге дважды. Оно превращается в `maxRepeatRunM = 200`: непрерывный
  повторный участок длиннее 200 м отклоняет маршрут, а короткие пересечения и
  подъезд к старту остаются допустимыми. Для линии флага нет, потому что у неё
  и так фиксированы концы.
- `line` — обычный режим: движок строит маршрут между `start` и `end`, длина не
  задаётся. Если `end` не передан, финиш генерируется на кольце вокруг старта:
  `targetKm` задаёт прямую дистанцию (default 10 км), а направления
  перебираются, чтобы не упереться в море или закрытую долину. Фича
  `geo.distanceFit` для линии остаётся unknown, а не нулём.
- Повтор геометрии измеряется по координатам, а не по OSM-way: BRouter не
  отдаёт `WayIndex`. Публично видна доля повторно пройденной геометрии, а
  `diagnostics` дополнительно хранит длину самого длинного повторного участка.

### 4.2. Ответ

```ts
interface RouteResponse {
  meta: {
    apiVersion: "1.0";
    requestId: string;
    elapsedMs: number;
    applied: {
      activity: "walk" | "bike" | "car";
      presetId: string;
      weights: Record<FeatureId, number>; // после merge пресета и overrides
    };
  };

  routes: RouteResult[];
  notes: string[]; // почему вариантов меньше, чего не хватает в данных
  diagnostics?: Diagnostics; // только при output.diagnostics
}

interface RouteResult {
  id: string;
  match: number; // 0..1, монотонная нормализация score: (score + 1) / 2
  summary: {
    distanceKm: number;
    durationMin: number;
    ascentM: number;
    descentM: number;
    repeatedShare?: number; // 0..1, доля повторно пройденной геометрии
    surface: {
      pavedShare: number; // 0..1
      gravelShare: number;
      groundShare: number;
      unknownShare: number;
    };
  };
  geometry: [lon: number, lat: number][];
  reasons: string[]; // почему рекомендован
  warnings: string[]; // оговорки по этому маршруту
}
```

```ts
interface Diagnostics {
  engine: "brouter" | "demo";
  routingProfile: string; // trekking | hiking-mountain | car-vario
  plans: PlanDiagnostic[]; // включая rejected и failed
  routes: {
    id: string;
    features: FeatureVector; // 0..1, отсутствие ключа = unknown
    contributions: ScoreContribution[];
    stats: RouteStats;
  }[];
}
```

`rejected`, `features`, `contributions`, `stats`, `engine` и `highwayClasses`
остаются у разработчика, но перестают быть частью публичного ответа.

### 4.3. Частичный успех

- Маршруты есть, часть планов отклонена → `200`, `routes` заполнен, причина в
  `notes` и `diagnostics`.
- Ни один маршрут не подошёл под ограничения → `200`, `routes: []`, причина в
  `notes`. Это нормальный результат, а не исключение.
- Движок недоступен целиком → `502`, `code: "routing_unavailable"`. Это не
  «нет маршрутов», а сбой зависимости.

---

## 5. `GET /presets`

```ts
interface PresetsResponse {
  presets: PresetView[];
  default: PresetView;
}

interface PresetView {
  id: string;
  name: string;
  description: string;
  exploration: number; // 0..1
  parameters: {
    feature: FeatureId;
    weight: number;
  }[];
}
```

Пресет — это набор весов, а не категория. Подписи и подсказки берутся из
`/features`, чтобы не дублировать текст в двух местах.

---

## 6. `GET /features`

Публичная версия — продуктовый словарь, без происхождения данных:

```ts
interface FeaturesResponse {
  features: {
    id: FeatureId;
    label: string;
    hint: string;
    group: string;
  }[];
}
```

`source`, `priority` и `direction` — внутренняя кухня. Если нужна честность про
данные, она выражается семантически: `confidence: "high" | "medium" | "low"`, а
не «источник — enriched».

Полный реестр допустим только под dev-флагом или отдельным эндпоинтом.

---

## 7. `GET /health`

```ts
{
  status: "ok";
  timestamp: string;
}
```

---

## 8. Соглашения

- **Единицы в имени.** `Km`, `M`, `Min`, `Pct`, `Share`.
- **Доли — всегда `0..1`**, не проценты. Проценты — задача UI.
- **Отсутствие значения — отсутствие ключа**, не `null` и не `0`. `0` — это
  измеренный ноль.
- **Enum закрыт.** Новое значение — расширение контракта, а не свободная строка.
- **Геометрия — `[lon, lat]`**, как в GeoJSON. Третья координата (высота) может
  быть добавлена позже: клиенты, читающие `[0]` и `[1]`, не сломаются.

---

## 9. Ошибки

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Некорректный запрос",
    "fields": [
      {
        "path": "preferences.weights[\"poi.foo\"]",
        "message": "неизвестная характеристика"
      },
      { "path": "limits.maxGradientPct", "message": "допустимо 0..40" }
    ]
  }
}
```

- Код — машиночитаемый, текст — для человека.
- Неизвестный `presetId` — `400` с путём поля, а не `404`: это ошибка запроса.
- Ошибки формируются в одном месте, не в каждом контроллере.

---

## 10. Совместимость

- В пределах мажорной версии — только аддитивные изменения. Новые поля
  опциональны, старые не меняют смысл.
- Удаление и переименование — через депрекацию и новую мажорную версию.
- Контрактные тесты проверяют форму ответа и то, что лишние поля не появляются
  случайно.
- Golden set фиксирует не только маршруты, но и форму диагностики.

---

## 11. Открытые вопросы

Решено в реализации:

1. **`match` `0..1` или сырой score `−1..1`?** Публично — `match = (score + 1) / 2`;
   сырой score и вклады — в `diagnostics`.
2. **`/features`: публичный без `source` или полный под dev-флагом?**
   Публичный минимум: `id`, `label`, `hint`, `group`. Происхождение данных
   остаётся внутри backend.
3. **`/presets`: отдавать `label`/`hint` или только `feature + weight`?**
   Только `feature + weight`; подписи берутся из `/features`.
4. **Жёсткие пределы в долях вместо OSM-классов.** `avoid` удалён; пока
   поддержаны физические пределы `limits.*`. `maxBusyShare` — следующий шаг,
   когда появится честная доля оживлённых дорог.
5. **`line` сразу в контракте или только `loop`?** Оба режима реализованы.
   `line` использует альтернативы движка и боковые обходы, длина не ограничена;
   `loop` дополнительно принимает `uniqueRoad`.

---

## 12. Переход с текущего контракта

| Сейчас                       | Целевое                          |
| ---------------------------- | -------------------------------- |
| `POST /generate`             | `POST /routes`                   |
| `distance.targetKm`          | `route.targetKm`                 |
| `loop`, `end`                | `route.shape` (union)            |
| `movement.access[]`          | `activity`                       |
| `movement.maxGradientPct`    | `limits.maxGradientPct`          |
| `movement.maxSpeedKmh`       | удалить или подключить к времени |
| `avoid: string[]`            | удалить; предел — `limits.*`     |
| `interests: string[]`        | удалить                          |
| `surface.pavedRatio`         | удалить; это вес                 |
| `weather.*`, `novelty.*`     | удалить до появления `context`   |
| `profileId`                  | `preferences.presetId`           |
| `weights`                    | `preferences.weights`            |
| `variants`                   | `output.variants`                |
| `config` (эхо)               | `meta.applied`                   |
| `mode`, `diagnostics.engine` | `diagnostics.engine`             |
| `routes[].candidate`         | `routes[].*` + `diagnostics`     |
| `rejected[]`                 | `diagnostics.plans` + `notes`    |

Порядок работ: контракт → zod-схема → domain-типы → маппинг → тесты. Код
генерации при этом меняется минимально: блоки контракта уже соответствуют
существующим модулям.

**Реализовано:** `routes/dto.ts`, `routes/mapper.ts`, `routes/response.ts`,
`routes/errors.ts`, `routes/*`; `POST /generate` удалён, `POST /routes` работает.
`core/config.ts` удалён, Zod-схема живёт на HTTP-границе.
