# route-generator

Студия планирования маршрутов: маршрут — **редактируемый документ**, а не
результат одноразовой генерации. Пользователь ставит узлы, собирает сегменты
четырьмя инструментами и в любой момент видит, как маршрут соотносится с целью.

> **Статус.** Спецификация v0.4 принята. Код v0.1 (генератор «выбери из
> трёх») удалён из `main` и остаётся в истории Git. В репозитории — каркас
> backend (`/health`) и **статический UX-прототип** frontend по
> [`docs/tz/07-ux.md`](docs/tz/07-ux.md): список документов, редактор с четырьмя
> инструментами и экран цели. Прототип без API, расчётов и хранения; он
> заменяется реализацией по срезам. Новые модули пишутся по
> [`docs/tz`](docs/tz/README.md), порядок работ —
> [`docs/IMPLEMENTATION.md`](docs/IMPLEMENTATION.md).

## Что это

- Гость или аккаунт → список документов → пустой редактор. Генерация — один из
  инструментов, а не отдельный режим.
- Четыре инструмента: `propose`, `generate`, `connect`, `delete`. Первые три —
  один планировщик с разными осями; `delete` — примитив.
- Конфиг — **цель**, а не команда: изменение цели не перестраивает маршрут, а
  показывает дельту и действие.
- Применённая геометрия не меняется. Единственный способ её заменить — удалить
  сегмент и построить новый.
- Разрыв маршрута — допустимое состояние документа, а не ошибка. Ремонт —
  `connect`.
- AI не рисует геометрию и не выбирает координаты; в v1 его нет. Продукт
  полностью работает без него.

## Документы

| Документ                                                 | О чём                                            |
| -------------------------------------------------------- | ------------------------------------------------ |
| [`docs/tz/README.md`](docs/tz/README.md)                 | вход в ТЗ: глоссарий, принципы, карта документов |
| [`docs/tz/01-product.md`](docs/tz/01-product.md)         | продукт, инструменты, сценарии, AI вне v1        |
| [`docs/tz/02-domain.md`](docs/tz/02-domain.md)           | сущности, инварианты, команды, ошибки            |
| [`docs/tz/03-computation.md`](docs/tz/03-computation.md) | поиск, оценка, `buildPlan`, кольцо, seed         |
| [`docs/tz/04-api.md`](docs/tz/04-api.md)                 | HTTP-контракт, команды, предложения, ошибки      |
| [`docs/tz/05-storage.md`](docs/tz/05-storage.md)         | схема PostgreSQL, ревизии, TTL, удержание        |
| [`docs/tz/06-acceptance.md`](docs/tz/06-acceptance.md)   | уровни M1–M5, золотые сценарии, пороги           |
| [`docs/tz/07-ux.md`](docs/tz/07-ux.md)                   | экраны, инструменты, цель-бар, туториалы         |
| [`docs/IMPLEMENTATION.md`](docs/IMPLEMENTATION.md)       | модули, срезы, тесты, решения до кодинга         |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)                     | правила работы, коммиты, проверки                |

Документы `docs/VISION.md`, `SCOPE.md`, `API.md`, `ARCHITECTURE.md`,
`FEATURES.md`, `PREFERENCES.md`, `ENRICHMENT.md`, `METRICS.md` описывают v0.1 и
оставлены как история решений. При расхождении приоритет у `docs/tz`.

## Структура

Текущий каркас:

```text
back/                 # NestJS
  src/
    app.module.ts     # только HealthModule
    main.ts
    health/           # liveness
front/                # Next.js
  app/                # список, /documents/[id], /documents/[id]/settings
  components/
    prototype/        # статический UX-прототип: карта, панели, экран цели
docs/tz/              # актуальное ТЗ
infra/                # docker-compose и Dockerfile
scripts/              # пайплайн данных OSM → граф → тайлы
data/                 # локальные данные (gitignored)
```

Целевое дерево и правило зависимостей — в
[`docs/IMPLEMENTATION.md`](docs/IMPLEMENTATION.md) §2. Коротко: `http →
application → core`, `infra` реализует порты, `core` не знает про Nest, БД и
сеть. Старый код v0.1 доступен только в истории Git.

## Быстрый старт

```bash
pnpm install
pnpm check
```

`pnpm check` — lint, format:check, typecheck, test и build. Он не требует
Postgres и BRouter. Запуск приложений:

```bash
pnpm --filter @route-gen/back dev    # http://localhost:3001
pnpm --filter @route-gen/front dev   # http://localhost:3000
```

Прототип открывается на `/`; дальше — карточка документа, редактор и экран
цели: `/documents/yalta-loop`, `/documents/livadia-gaspra` (разрыв),
`/documents/new` (пустой) и `/documents/yalta-loop/settings`. Все данные и
геометрия на карте — макет; клики меняют только состояние прототипа.

### Инфраструктура

- **PostgreSQL** нужна с M1: документы, ревизии, предложения, сессии.
  В compose она за профилем `storage`, чтобы запуск только с BRouter оставался
  лёгким.
- **BRouter** нужен с M2: геометрия по реальным дорогам. Локальный сервис
  поднимается из `infra/docker-compose.yml`, читает тайлы из `data/segments4/`,
  слушает `17777`.
- **Redis не используется**: сессии и предложения живут в PostgreSQL (`ST-2`).

```powershell
docker compose -f infra/docker-compose.yml up -d brouter
docker compose -f infra/docker-compose.yml --profile storage up -d postgres
curl.exe "http://localhost:17777/brouter?lonlats=34.1663,44.4952|34.2,44.52&profile=trekking&format=geojson"
```

Тайлы Крыма: `E30_N40`, `E35_N40`, `E30_N45`, `E35_N45` с
<https://brouter.de/brouter/segments4/> в `data/segments4/`. Нужен образ
`nightly`: `latest` не читает актуальные `.rd5`.

Переменные окружения — `.env.example` в корне и `back/.env.example`. Готовый
шаблон:

```powershell
Copy-Item back/.env.example back/.env
```

## Принципы кода

- Strict TypeScript, без `any` и `@ts-ignore`.
- `back/src/core` — чистые функции: без Nest, БД, `fetch`, системного времени и
  случайности.
- Внешний мир — за портами; тесты подставляют фикстуры, а не сеть.
- Контроллеры валидируют и делегируют, без бизнес-логики.
- Frontend не импортирует backend: только HTTP-контракт.
- Один смысл — один модуль. «Вайб» — это профиль весов, а не новый код.

## Дорожная карта

Уровни приёмки из [`docs/tz/06-acceptance.md`](docs/tz/06-acceptance.md) §1:

| Уровень | Результат                                                    |
| ------- | ------------------------------------------------------------ |
| M1      | Гость и пользователь, список, пустой документ, граф, ревизии |
| M2      | Карта, узлы, старт, обязательные точки, состояние разрыва    |
| M3      | `generate`, каркас, `apply`, дополнение до цели              |
| M4      | `propose`, `connect`, `delete`, покрытие обязательных точек  |
| M5      | Аккаунт, экспорт, версии данных, удержание                   |

Подробная разбивка и ворота — в [`docs/IMPLEMENTATION.md`](docs/IMPLEMENTATION.md)
§3.
