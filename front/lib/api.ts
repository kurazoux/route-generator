import type {
  ApiFieldIssue,
  FeaturesResponse,
  HealthResponse,
  PresetsResponse,
  RouteRequest,
  RouteResponse,
} from "./types";

/** Base URL of the backend API. Override with `NEXT_PUBLIC_API_URL`. */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** Format a field-addressed issue list for a human-readable message. */
function formatFields(fields: readonly ApiFieldIssue[]): string {
  return fields.map((field) => `${field.path} — ${field.message}`).join("; ");
}

/** Read a human-readable message from an unknown error payload. */
function errorMessage(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }

  const envelope = (payload as { error?: unknown }).error;

  if (typeof envelope === "object" && envelope !== null) {
    const message = (envelope as { message?: unknown }).message;
    const fields = (envelope as { fields?: unknown }).fields;
    const base = typeof message === "string" ? message : "Ошибка API";

    if (Array.isArray(fields) && fields.length > 0) {
      return `${base}: ${formatFields(fields as readonly ApiFieldIssue[])}`;
    }

    return base;
  }

  const legacy = (payload as { message?: unknown }).message;
  return typeof legacy === "string" ? legacy : null;
}

/** Minimal runtime guard for the routes response. */
function isRouteResponse(value: unknown): value is RouteResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as {
    meta?: unknown;
    routes?: unknown;
    notes?: unknown;
  };

  return (
    typeof candidate.meta === "object" &&
    candidate.meta !== null &&
    Array.isArray(candidate.routes) &&
    Array.isArray(candidate.notes)
  );
}

/** Minimal runtime guard for the presets response. */
function isPresetsResponse(value: unknown): value is PresetsResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as { presets?: unknown; default?: unknown };
  return Array.isArray(candidate.presets) && typeof candidate.default === "object";
}

/** Minimal runtime guard for the features response. */
function isFeaturesResponse(value: unknown): value is FeaturesResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return Array.isArray((value as { features?: unknown }).features);
}

/** Minimal runtime guard for the health response. */
function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as { status?: unknown; timestamp?: unknown };
  return typeof candidate.status === "string" && typeof candidate.timestamp === "string";
}

/** Fetch and validate a JSON document from the backend. */
async function getJson<T>(
  path: string,
  isValid: (value: unknown) => value is T,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`);
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(errorMessage(payload) ?? `API вернул ${response.status}`);
  }

  if (!isValid(payload)) {
    throw new Error("Неожиданный ответ API");
  }

  return payload;
}

/**
 * Request routes from the backend.
 *
 * Throws an `Error` with a human-readable message when the API is unavailable
 * or rejects the request; callers only need to render the message.
 */
export async function generateRoutes(request: RouteRequest): Promise<RouteResponse> {
  const response = await fetch(`${API_BASE_URL}/routes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });

  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(errorMessage(payload) ?? `API вернул ${response.status}`);
  }

  if (!isRouteResponse(payload)) {
    throw new Error("Неожиданный ответ API");
  }

  return payload;
}

/**
 * Load built-in presets with their parameters.
 *
 * Preset weights are the source of truth for the UI, so they come from the
 * backend rather than from the local presentation copy.
 */
export function fetchPresets(): Promise<PresetsResponse> {
  return getJson("/presets", isPresetsResponse);
}

/** Load the public feature registry used for labels and hints. */
export function fetchFeatures(): Promise<FeaturesResponse> {
  return getJson("/features", isFeaturesResponse);
}

/** Check that the backend is reachable. */
export function fetchHealth(): Promise<HealthResponse> {
  return getJson("/health", isHealthResponse);
}
