import type { FeatureMeta } from "./types";

/**
 * Canonical registry of route features available in v0.1.
 *
 * Rules of hygiene (see `docs/FEATURES.md`):
 * - a feature may be added only if it is computed deterministically;
 * - values are normalised to `0..1` unless documented otherwise;
 * - `unknown` is represented by the absence of a value, never by `0`.
 */
export const FEATURE_META = {
  "geo.distanceFit": {
    label: "Соответствие дистанции",
    group: "geo",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Насколько длина маршрута близка к запрошенной.",
  },
  "geo.elevationFit": {
    label: "Соответствие набору высоты",
    group: "geo",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Насколько набор высоты близок к запрошенному.",
  },
  "geo.sinuosity": {
    label: "Извилистость",
    group: "geo",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Насколько маршрут интересен по форме, а не прямая линия.",
  },
  "geo.elevationIntensity": {
    label: "Насыщенность рельефом",
    group: "geo",
    source: "dem",
    direction: "positive",
    priority: "P0",
    hint: "Сколько набора высоты на километр.",
  },
  "geo.steepFraction": {
    label: "Доля крутых сегментов",
    group: "geo",
    source: "dem",
    direction: "negative",
    priority: "P0",
    hint: "Как много участков круче заданного порога.",
  },
  "surface.pavedRatio": {
    label: "Доля асфальта",
    group: "surface",
    source: "enriched",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута по твёрдому покрытию.",
  },
  "surface.gravelRatio": {
    label: "Доля гравия",
    group: "surface",
    source: "enriched",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута по гравию и щебню.",
  },
  "surface.groundRatio": {
    label: "Доля грунта",
    group: "surface",
    source: "enriched",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута по грунту и тропам.",
  },
  "surface.unknownRatio": {
    label: "Доля неизвестного покрытия",
    group: "surface",
    source: "enriched",
    direction: "negative",
    priority: "P0",
    hint: "Сколько маршрута без достоверных данных о покрытии.",
  },
  "safety.busyRoadRatio": {
    label: "Доля оживлённых дорог",
    group: "safety",
    source: "enriched",
    direction: "negative",
    priority: "P0",
    hint: "Сколько маршрута приходится на дороги с интенсивным движением.",
  },
  "safety.quietness": {
    label: "Тихость",
    group: "safety",
    source: "enriched",
    direction: "positive",
    priority: "P1",
    hint: "Обратная величина к оживлённости и шуму.",
  },
  "env.greenRatio": {
    label: "Доля зелени",
    group: "env",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута проходит через парки, лес и зелёные зоны.",
  },
  "env.waterProximity": {
    label: "Близость воды",
    group: "env",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Насколько маршрут близок к морю, рекам и озёрам.",
  },
  "env.coastalRatio": {
    label: "Доля вдоль берега",
    group: "env",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута идёт вдоль береговой линии.",
  },
  "env.urbanRatio": {
    label: "Доля городской среды",
    group: "env",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Сколько маршрута проходит по застроенной территории.",
  },
  "poi.density": {
    label: "Плотность объектов",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Сколько интересных объектов на километр.",
  },
  "poi.diversity": {
    label: "Разнообразие объектов",
    group: "poi",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Насколько разные категории объектов встречаются по пути.",
  },
  "poi.viewpoints": {
    label: "Видовые точки",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Количество смотровых площадок и панорам.",
  },
  "poi.ruins": {
    label: "Руины и заброшки",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Количество заброшенных, разрушенных и заброшенных объектов.",
  },
  "poi.bridges": {
    label: "Мосты и туннели",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Количество мостов, туннелей и похожей инфраструктуры.",
  },
  "poi.art": {
    label: "Арт и странные объекты",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Муралы, памятники, инсталляции и необычные здания.",
  },
  "poi.cafes": {
    label: "Кофе и еда",
    group: "poi",
    source: "osm",
    direction: "positive",
    priority: "P0",
    hint: "Количество кафе и точек, где можно перекусить.",
  },
  "poi.curatedHits": {
    label: "Свои места",
    group: "poi",
    source: "curated",
    direction: "positive",
    priority: "P0",
    hint: "Сколько вручную отмеченных мест попало на маршрут.",
  },
  "poi.anti": {
    label: "Анти-интерес",
    group: "poi",
    source: "osm",
    direction: "negative",
    priority: "P0",
    hint: "Магазины, парковки и промзоны без характера.",
  },
  "novelty.newWayRatio": {
    label: "Новизна",
    group: "novelty",
    source: "history",
    direction: "positive",
    priority: "P0",
    hint: "Доля улиц и троп, которых нет в истории пользователя.",
  },
  "weather.windAlignment": {
    label: "Попутный ветер",
    group: "weather",
    source: "weather",
    direction: "positive",
    priority: "P0",
    hint: "Насколько ветер помогает, а не мешает.",
  },
  "weather.rainExposure": {
    label: "Риск дождя",
    group: "weather",
    source: "weather",
    direction: "negative",
    priority: "P0",
    hint: "Вероятность попасть под дождь за время маршрута.",
  },
  "access.steps": {
    label: "Лестницы",
    group: "access",
    source: "osm",
    direction: "negative",
    priority: "P0",
    hint: "Количество лестниц на маршруте.",
  },
  "data.minConfidence": {
    label: "Уверенность данных",
    group: "data",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Минимальная уверенность обогащённых данных на маршруте.",
  },
  "data.enrichedRatio": {
    label: "Доля обогащённых данных",
    group: "data",
    source: "computed",
    direction: "positive",
    priority: "P0",
    hint: "Какая часть атрибутов восстановлена, а не взята из OSM напрямую.",
  },
} as const satisfies Record<string, FeatureMeta>;

/** Union of all supported feature identifiers. */
export type FeatureId = keyof typeof FEATURE_META;

/**
 * Normalised route feature vector.
 *
 * Every present value must be in `0..1`. A missing key means "unknown" and is
 * treated as a neutral value by the scorer, never as zero.
 */
export type FeatureVector = Partial<Record<FeatureId, number>>;

/** Type guard for a runtime feature identifier. */
export function isFeatureId(value: string): value is FeatureId {
  return Object.prototype.hasOwnProperty.call(FEATURE_META, value);
}
