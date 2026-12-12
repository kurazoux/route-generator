import { FEATURE_META, type FeatureGroup, type FeatureId } from "../core";

/**
 * Public feature metadata.
 *
 * Provenance, priority and direction stay internal: the client sees what a
 * feature means, not how it is computed or where the data came from.
 */
export interface FeatureView {
  readonly id: FeatureId;
  readonly label: string;
  readonly hint: string;
  readonly group: FeatureGroup;
}

/**
 * Serialise the feature registry for the client.
 *
 * The list is sorted by id so the UI and tests get a stable order.
 */
export function describeFeatures(): readonly FeatureView[] {
  return (Object.entries(FEATURE_META) as [FeatureId, (typeof FEATURE_META)[FeatureId]][])
    .map(([id, meta]) => ({
      id,
      label: meta.label,
      hint: meta.hint,
      group: meta.group,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
