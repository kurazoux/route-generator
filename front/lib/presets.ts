/**
 * Fallback preset copy for the static shell.
 *
 * These names render before `GET /presets` responds (or when the API is down).
 * The backend remains the source of truth for weights and parameters.
 */
export interface PresetSummary {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export const PRESET_SUMMARIES: readonly PresetSummary[] = [
  {
    id: "abandoned-bridges",
    name: "Заброшки и мосты",
    description: "Фактурные и забытые места, минимум машин.",
  },
  {
    id: "serpentines",
    name: "Серпантины",
    description: "Рельеф, извилистые дороги и виды.",
  },
  {
    id: "photo-walk",
    name: "Фотопрогулка",
    description: "Много фактуры на коротком отрезке.",
  },
  {
    id: "along-water",
    name: "Вдоль воды",
    description: "Море, реки, озёра и набережные.",
  },
  {
    id: "quiet-green",
    name: "Тихое зелёное",
    description: "Парки, лес и минимум людей.",
  },
];
