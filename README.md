# route-generator

> **Актуальная спецификация — [`docs/tz`](docs/tz/README.md).** Это ТЗ нового
> продукта: студия планирования маршрутов, где маршрут — редактируемый документ.
> Остальные документы (`VISION.md`, `SCOPE.md`, `API.md` и код) описывают
> предыдущую ипостась — генератор «выбери из трёх» — и сохраняются как история
> решений. При расхождении приоритет у ТЗ.

Генератор прогулок и покатушек по предпочтениям: пользователь говорит, чего
хочется, — система предлагает несколько разных маршрутов и объясняет, почему
каждый подходит.

> Движок универсален. Интерфейс узкий. Индивидуальность — в личном профиле
> весов.

---

## Статус

**v0.1 · BRouter + OSM.** Работает сквозной срез: конфиг → кандидаты →
скоринг → диверсификация → топ-N в UI с объяснениями. Геометрия строится по
реальным дорогам Крыма через BRouter; покрытие, уклон и оживлённость считаются
из тегов OSM. Карта и погода — следующие шаги.

---

## Структура

```
back/                 # NestJS
  src/
    core/             # чистые расчёты и типы, без I/O
    enrichment/       # контекстное обогащение OSM
    generation/       # планы, пайплайн, отбор
    routing/          # движки: demo и BRouter
      brouter/        # клиент, парсер, извлечение фич
    routes/           # HTTP-граница POST /routes
    presets/          # выдача профилей
    features/         # публичный словарь признаков
    health/           # liveness
  test/               # unit-тесты
  eval/               # golden set
front/                # Next.js
  app/                # страницы и layout
  components/         # презентационные компоненты
  lib/                # клиент API, типы, контент
docs/                 # видение, архитектура, фичи, метрики
infra/                # docker-compose и Dockerfile
scripts/              # пайплайн данных (OSM → граф → тайлы)
data/                 # локальные данные (gitignored)
```

Модульность держим внутри приложений: отдельные пакеты не выделяем, пока нет
второго потребителя. Правила зависимостей — в
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Быстрый старт

```bash
pnpm install
pnpm build
pnpm test
```

Запуск приложений:

```bash
# Backend на http://localhost:3001
pnpm --filter @route-gen/back dev

# Frontend на http://localhost:3000
pnpm --filter @route-gen/front dev
```

Проверка API:

```bash
curl http://localhost:3001/health
curl http://localhost:3001/presets
curl -X POST http://localhost:3001/routes \
  -H "content-type: application/json" \
  -d '{"route":{"shape":"loop","start":{"lat":44.4952,"lon":34.1663},"targetKm":12,"toleranceKm":4,"uniqueRoad":true},"activity":"bike","preferences":{"presetId":"serpentines"}}'
```

Точка разворота у кольца необязательна:

```bash
curl -X POST http://localhost:3001/routes \
  -H "content-type: application/json" \
  -d '{"route":{"shape":"loop","start":{"lat":44.4952,"lon":34.1663},"end":{"lat":44.47,"lon":34.14},"targetKm":16,"toleranceKm":5},"activity":"bike"}'
```

Линия между двумя точками — тот же эндпоинт, без `targetKm`:

```bash
curl -X POST http://localhost:3001/routes \
  -H "content-type: application/json" \
  -d '{"route":{"shape":"line","start":{"lat":44.4952,"lon":34.1663},"end":{"lat":44.52,"lon":34.2}},"activity":"bike"}'
```

Если финиш линии не задан, бэкенд подберёт его сам примерно на `targetKm`
километров по прямой:

```bash
curl -X POST http://localhost:3001/routes \
  -H "content-type: application/json" \
  -d '{"route":{"shape":"line","start":{"lat":44.4952,"lon":34.1663},"targetKm":10},"activity":"bike"}'
```

### Роутинг

Бэкенд по умолчанию использует публичный BRouter
(`https://brouter.de/brouter`), но в compose-стеке он уже переключён на
локальный сервис `brouter`. Переменные окружения backend:

| Переменная           | По умолчанию                 | Назначение                                     |
| -------------------- | ---------------------------- | ---------------------------------------------- |
| `ROUTING_ENGINE`     | `brouter`                    | `brouter` или `demo` (синтетическая геометрия) |
| `BROUTER_URL`        | `https://brouter.de/brouter` | адрес BRouter с тайлами Крыма                  |
| `BROUTER_TIMEOUT_MS` | `20000`                      | таймаут одного запроса                         |
| `BROUTER_ATTEMPTS`   | `3`                          | попыток на участок                             |

Публичный сервер и локальный сервер под нагрузкой отвечают
`403 Please, retry later!`, а тяжёлые запросы убивает
`thread-priority-watchdog`. Оба случая считаются временными: участок
повторяется до `BROUTER_ATTEMPTS` раз с экспоненциальной паузой
(0.75 с, 1.5 с, …). Постоянные ошибки (`400`/`404`, неизвестный профиль)
не повторяются. Планы роутятся не более двух параллельно; если вариант так и
не построен, он помечается в диагностике как `failed`, а остальные варианты
возвращаются. Для стабильной разработки поднимите локальный BRouter.

Крым покрывают четыре тайла BRouter (5°×5°, юго-западный угол в имени):
`E30_N40`, `E35_N40`, `E30_N45`, `E35_N45`. Скачайте их с
<https://brouter.de/brouter/segments4/> в `data/segments4/`.

Docker (проще всего). `brouter` — обычный сервис стека, отдельный профиль не
нужен:

```powershell
docker compose -f infra/docker-compose.yml up -d brouter
```

Он читает `data/segments4/`, слушает `17777`, перезапускается вместе с Docker и
отдаёт healthcheck через настоящий маршрут по Крыму — если тайлы не скачаны,
backend не стартует, а не отправляет запросы в пустоту. Проверка:

```powershell
curl.exe "http://localhost:17777/brouter?lonlats=34.1663,44.4952|34.2,44.52&profile=trekking&format=geojson"
```

Без compose — тот же образ вручную. Важно брать `nightly`: `latest` всё ещё
v1.7.8 и не читает актуальные `.rd5`-тайлы (`lookup version mismatch`).

```powershell
docker run -d --name routegen-brouter --restart unless-stopped `
  -p 17777:17777 `
  -v "${PWD}/data/segments4:/segments4" `
  -e MAXTHREADS=4 -e JAVA_OPTS="-Xmx512M -DmaxRunningTime=60" `
  ghcr.io/abrensch/brouter:nightly
```

Или официальный zip-архив сервера: распакуйте рядом с `segments4/` и
`profiles2/`, затем запустите `server.sh` (Linux/macOS) либо
`java -cp brouter.jar btools.server.RouteServer segments4 profiles2 customprofiles 17777 2`
(Windows).

```bash
# back/.env
ROUTING_ENGINE=brouter
BROUTER_URL=http://localhost:17777/brouter
```

Готовый шаблон — `back/.env.example` (backend читает `.env` из своей папки):

```powershell
Copy-Item back/.env.example back/.env
```

Для `pnpm --filter @route-gen/back dev` и `... start` рабочая папка — `back/`,
поэтому `.env` подхватывается автоматически.

Демо-режим полностью офлайн и не требует BRouter:

```bash
ROUTING_ENGINE=demo pnpm --filter @route-gen/back dev
```

Golden set:

```bash
pnpm eval
```

Линт и форматирование:

```bash
pnpm lint
pnpm format:check
pnpm format   # переформатировать
```

Всё сразу:

```bash
pnpm check
```

Инфраструктура:

```bash
docker compose -f infra/docker-compose.yml up --build
```

Поднимается `brouter` + `back` + `front`; backend ждёт healthcheck роутера.
Postgres и Redis пока не используются API и вынесены в профиль `storage`
(`--profile storage`), чтобы не занимать общую память Docker Desktop.

Если контейнеры внезапно останавливаются все сразу (exit 143/137), это не
BRouter, а перезапуск движка Docker Desktop / нехватка памяти WSL: `docker ps`
покажет остановленными и `front`, и `postgres`. В таком случае освободите
память или ограничьте её в `%USERPROFILE%\.wslconfig`.

---

## Документы

| Документ                                       | О чём                               |
| ---------------------------------------------- | ----------------------------------- |
| [`docs/VISION.md`](docs/VISION.md)             | продукт, пользователи, режимы, фазы |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | модули и правила зависимостей       |
| [`docs/FEATURES.md`](docs/FEATURES.md)         | каталог характеристик маршрута      |
| [`docs/PREFERENCES.md`](docs/PREFERENCES.md)   | личный профиль вкуса и обучение     |
| [`docs/ENRICHMENT.md`](docs/ENRICHMENT.md)     | обогащение OSM и валидация          |
| [`docs/METRICS.md`](docs/METRICS.md)           | офлайн/онлайн метрики               |
| [`docs/SCOPE.md`](docs/SCOPE.md)               | скоуп v0.1                          |

---

## Принципы кода

- `back/src/core` — чистые расчёты: никаких Nest/БД/fetch.
- Внешние сервисы — отдельные модули в `back/src/integrations`.
- Frontend не импортирует backend: только HTTP-контракт.
- Контроллеры валидируют и делегируют, без бизнес-логики.
- Strict TypeScript, без `any`, с unit-тестами на каждую чистую функцию.
- Новый «вайб» — новый профиль весов, а не новый код.

---

## Дорожная карта

| Неделя | Результат                                           |
| ------ | --------------------------------------------------- |
| 1      | Крым → derived PBF → граф BRouter → PMTiles → карта |
| 2      | Генератор кандидатов, скоринг, API топ-N            |
| 3      | UI: пресеты, режимы, профиль высот, POI             |
| 4      | ИИ: текст → профиль, объяснение; новизна через GPX  |
| 5      | Погода/ветер, share, GPX-экспорт                    |
| 6      | Полировка, демо, кейс, грант                        |
