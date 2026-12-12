import { Controller, Get } from "@nestjs/common";

/** Liveness endpoint. */
@Controller("health")
export class HealthController {
  @Get()
  check(): { readonly status: "ok"; readonly timestamp: string } {
    return { status: "ok", timestamp: new Date().toISOString() };
  }
}
