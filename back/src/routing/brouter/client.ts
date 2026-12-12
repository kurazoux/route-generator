import type { RouteLeg, RouteLegRequest, Router } from "../../generation/types";
import { parseBrouterFeature } from "./parse";
import { isBrouterFeatureCollection } from "./types";

/** Public BRouter instance used when no local server is configured. */
export const DEFAULT_BROUTER_URL = "https://brouter.de/brouter";

/** Default request timeout, milliseconds. */
const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Total attempts per leg, including the first one.
 *
 * A busy BRouter answers `403 Please, retry later!` and the public server kills
 * heavy jobs with `thread-priority-watchdog`. Both are load spikes that pass in
 * a second or two, so a couple of cheap retries noticeably raise the success
 * rate of a 5–16 plan batch.
 */
const DEFAULT_ATTEMPTS = 3;

/** Base delay before a retry, milliseconds; doubles after every attempt. */
const DEFAULT_RETRY_DELAY_MS = 750;

/**
 * Profile override that makes ferries unusable.
 *
 * BRouter's GeoJSON has no way id, so a ferry segment can only be noticed
 * after routing; by then the server has already spent time exploring sea
 * links (a single Black Sea ferry row can be hundreds of kilometres long).
 * The hard constraints reject ferry routes anyway, so the engine is told not
 * to build them in the first place.
 *
 * The key must keep a literal colon: BRouter does not percent-decode query
 * parameter names, so `profile%3Aallow_ferries` is silently ignored.
 */
const DISABLE_FERRIES = "profile:allow_ferries=0";

/** Options for the HTTP router. */
export interface BrouterRouterOptions {
  /** Base URL of a BRouter server, e.g. `http://localhost:17777/brouter`. */
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  /** Attempts per leg, including the first one. */
  readonly attempts?: number;
  /** Base retry delay; doubles after every failed attempt. */
  readonly retryDelayMs?: number;
  /** Injectable for tests; defaults to global `fetch`. */
  readonly fetchImpl?: typeof fetch;
  /** Injectable for tests; defaults to a real timer. */
  readonly sleep?: (ms: number) => Promise<void>;
}

/** Raised when BRouter cannot be reached or returns an invalid response. */
export class BrouterError extends Error {
  /** Whether trying the same leg again may succeed. */
  readonly retryable: boolean;

  constructor(message: string, retryable = false) {
    super(message);
    this.name = "BrouterError";
    this.retryable = retryable;
  }
}

/** Default pause between attempts. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Tell a transient server problem from a permanent one.
 *
 * A 4xx usually means a bad profile or an impossible point pair and must not be
 * retried. The exception is BRouter's own load shedding: a busy server replies
 * `403 Please, retry later!` and a job killed by the watchdog reports it in the
 * body, so those messages are retried regardless of the status code.
 */
function isTransient(status: number, body: string): boolean {
  if (status === 429 || status >= 500) {
    return true;
  }

  return /watchdog|retry later|try again|busy|overload|timeout/i.test(body);
}

/** Read a short message from an unknown error. */
function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Keep error bodies readable in a warning string. */
function truncate(text: string, limit = 300): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length > limit ? `${normalized.slice(0, limit)}…` : normalized;
}

/**
 * Build the BRouter query URL.
 *
 * BRouter expects `lonlats=lon,lat|lon,lat|...` in travel order. The start is
 * repeated as the last point, which makes the response a closed loop.
 *
 * Ferries are disabled via a raw profile override (see `DISABLE_FERRIES`).
 */
export function buildBrouterUrl(baseUrl: string, request: RouteLegRequest): string {
  const url = new URL(baseUrl);
  const points = [request.from, ...request.via, request.to]
    .map(({ lat, lon }) => `${lon.toFixed(6)},${lat.toFixed(6)}`)
    .join("|");

  const params = new URLSearchParams();
  params.set("lonlats", points);
  params.set("profile", request.profileId);
  params.set("alternativeidx", String(request.alternativeIdx ?? 0));
  params.set("format", "geojson");

  url.search = `${params.toString()}&${DISABLE_FERRIES}`;

  return url.toString();
}

/**
 * HTTP router backed by BRouter.
 *
 * The adapter only knows how to turn a leg request into a URL and how to hand
 * the response to the parser. Everything else — planning, scoring, constraints —
 * stays in the engine-agnostic pipeline.
 */
export function createBrouterRouter(options: BrouterRouterOptions = {}): Router {
  const baseUrl = options.baseUrl ?? DEFAULT_BROUTER_URL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const attempts = Math.max(1, Math.round(options.attempts ?? DEFAULT_ATTEMPTS));
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? delay;

  /** One HTTP round trip; throws a classified `BrouterError`. */
  async function requestOnce(url: string): Promise<RouteLeg> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        headers: { accept: "application/geo+json, application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      throw new BrouterError(`BRouter недоступен: ${errorMessage(cause)}`, true);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new BrouterError(
        `BRouter вернул ${response.status}${body ? `: ${truncate(body)}` : ""}`,
        isTransient(response.status, body),
      );
    }

    const payload: unknown = await response.json();

    if (!isBrouterFeatureCollection(payload)) {
      throw new BrouterError("BRouter вернул ответ без FeatureCollection");
    }

    const feature = payload.features[0];
    if (!feature) {
      throw new BrouterError("BRouter не вернул ни одного маршрута");
    }

    return parseBrouterFeature(feature);
  }

  return {
    engine: "brouter",
    async route(request: RouteLegRequest): Promise<RouteLeg> {
      const url = buildBrouterUrl(baseUrl, request);

      for (let attempt = 1; ; attempt += 1) {
        try {
          return await requestOnce(url);
        } catch (error) {
          const retryable = error instanceof BrouterError && error.retryable;

          if (!retryable || attempt >= attempts) {
            if (attempt > 1 && error instanceof BrouterError) {
              throw new BrouterError(`${error.message} (попыток: ${attempt})`);
            }

            throw error;
          }

          await sleep(retryDelayMs * 2 ** (attempt - 1));
        }
      }
    },
  };
}
