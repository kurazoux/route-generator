import { Injectable, Logger } from "@nestjs/common";
import { generateRoutes } from "../generation/generate";
import type { GenerationDependencies, GenerationResult } from "../generation/types";
import { createBrouterRouter, DEFAULT_BROUTER_URL } from "../routing/brouter/client";
import { createBrouterEvaluator } from "../routing/brouter/evaluator";
import { createDemoEvaluator, createDemoRouter } from "../routing/demo";
import { parseRouteRequest } from "./dto";
import { invalidRequest, routingUnavailable, unknownPreset } from "./errors";
import { buildGenerationInput } from "./mapper";
import { buildRouteResponse, type RouteResponse } from "./response";

/** Parse a positive timeout from the environment. */
function timeoutFromEnv(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 20_000;
}

/** Parse an optional positive integer; `undefined` keeps the client default. */
function attemptsFromEnv(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Build routing dependencies from the environment.
 *
 * `ROUTING_ENGINE=demo` keeps the pipeline fully offline. The default is
 * BRouter, with a configurable server URL for a local OSM extract.
 */
function createDependencies(): GenerationDependencies {
  const engine = (process.env.ROUTING_ENGINE ?? "brouter").trim().toLowerCase();

  if (engine === "demo") {
    return {
      router: createDemoRouter(),
      evaluator: createDemoEvaluator(),
    };
  }

  return {
    router: createBrouterRouter({
      baseUrl: process.env.BROUTER_URL ?? DEFAULT_BROUTER_URL,
      timeoutMs: timeoutFromEnv(process.env.BROUTER_TIMEOUT_MS),
      attempts: attemptsFromEnv(process.env.BROUTER_ATTEMPTS),
    }),
    evaluator: createBrouterEvaluator(),
  };
}

/** True when every planned route failed at the engine level. */
function isRoutingOutage(result: GenerationResult): boolean {
  return (
    result.routes.length === 0 &&
    result.diagnostics.plans.length > 0 &&
    result.diagnostics.plans.every((plan) => plan.status === "failed")
  );
}

/**
 * Application service for `POST /routes`.
 *
 * Owns the whole request lifecycle: validation, contract mapping, pipeline
 * execution and response assembly. Controllers stay thin.
 */
@Injectable()
export class RoutesService {
  private readonly logger = new Logger(RoutesService.name);
  private readonly dependencies = createDependencies();

  async create(payload: unknown): Promise<RouteResponse> {
    const parsed = parseRouteRequest(payload);

    if (!parsed.ok) {
      throw invalidRequest(parsed.fields);
    }

    const mapped = buildGenerationInput(parsed.data);

    if (!mapped.ok) {
      throw unknownPreset(mapped.presetId);
    }

    const startedAt = performance.now();
    const result = await generateRoutes(mapped.input, this.dependencies);
    const elapsedMs = Math.round(performance.now() - startedAt);

    this.logger.log(
      `routes: engine=${result.diagnostics.engine} plans=${result.diagnostics.plans.length} routes=${result.routes.length} rejected=${result.rejected.length} elapsed=${elapsedMs}ms`,
    );

    for (const warning of result.warnings) {
      this.logger.warn(warning);
    }

    if (isRoutingOutage(result)) {
      throw routingUnavailable();
    }

    return buildRouteResponse(
      result,
      mapped.input,
      elapsedMs,
      parsed.data.output.diagnostics,
    );
  }
}
