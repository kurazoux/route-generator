# Data pipeline

Локальные данные проекта. Всё содержимое, кроме `.gitkeep` и этого README,
игнорируется git.

## Порядок

```bash
# 1. Экстракт Крыма из OSM
./scripts/01-extract-crimea.sh

# 2. Граф роутинга (BRouter)
./scripts/02-build-graph.sh

# 3. Векторные тайлы (PMTiles)
./scripts/03-build-tiles.sh

# 4. POI в PostGIS
./scripts/04-import-pois.sh
```

Скрипты рассчитаны на bash: Linux, macOS, WSL или Git Bash. На чистом Windows
проще использовать WSL.

## Инструменты

| Инструмент | Зачем |
|------------|-------|
| `osmium-tool` | извлечение региона, фильтрация тегов |
| Java 17+ | BRouter и Planetiler |
| BRouter | граф и профили роутинга |
| Planetiler | векторные тайлы PMTiles |
| GDAL (`ogr2ogr`) | импорт POI в PostGIS |
| PostGIS | хранение POI, маршрутов, истории |

## Результат

```
data/
  ukraine-latest.osm.pbf   # исходный экстракт
  crimea.osm.pbf           # регион
  segments/                # сегменты BRouter
  crimea.rd5               # граф BRouter
  tiles/crimea.pmtiles     # векторные тайлы
```

Эти файлы большие и не коммитятся. Для CI и демо их собирают отдельно.
