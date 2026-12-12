import type { Activity } from "../generation/types";

/**
 * BRouter profile for each activity.
 *
 * BRouter ships separate walking, cycling and driving profiles. Mixing them
 * would either forbid footpaths or push bicycles onto trails. `hiking-mountain`
 * is the pedestrian profile in current builds (the old `hiking` and `car-eco`
 * names were removed); `car-vario` is the general-purpose car profile.
 */
const ROUTING_PROFILES: Readonly<Record<Activity, string>> = {
  walk: "hiking-mountain",
  bike: "trekking",
  car: "car-vario",
};

/** Resolve the engine profile for a single activity. */
export function routingProfileFor(activity: Activity): string {
  return ROUTING_PROFILES[activity];
}
