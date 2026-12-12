# Скрипты

Пайплайн данных для Крыма. Рассчитаны на bash: Linux, macOS, WSL, Git Bash.

| Скрипт                 | Что делает                           |
| ---------------------- | ------------------------------------ |
| `01-extract-crimea.sh` | скачивает Ukraine PBF, вырезает Крым |
| `02-build-graph.sh`    | строит граф BRouter                  |
| `03-build-tiles.sh`    | строит PMTiles через Planetiler      |
| `04-import-pois.sh`    | импортирует POI в PostGIS            |

## Подготовка

1. Установить `osmium-tool`, Java 17+, GDAL.
2. Положить `brouter.jar` и `planetiler.jar` в `tools/` (или задать переменные
   `BROUTER_JAR`, `PLANETILER_JAR`).
3. Положить полигон Крыма в `data/crimea.poly` (BBBike или экспорт OSM-отношения).
4. Поднять PostGIS: `docker compose -f infra/docker-compose.yml up -d postgres`.

## Переменные

| Переменная       | По умолчанию             |
| ---------------- | ------------------------ |
| `DATA_DIR`       | `./data`                 |
| `CRIMEA_POLY`    | `./data/crimea.poly`     |
| `BROUTER_JAR`    | `./tools/brouter.jar`    |
| `PLANETILER_JAR` | `./tools/planetiler.jar` |
| `PG_DSN`         | `PG:host=localhost ...`  |

Скрипты идемпотентны там, где это возможно: повторный запуск не ломает данные.
