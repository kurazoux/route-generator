import { Body, Controller, Post } from "@nestjs/common";
import type { RouteResponse } from "./response";
import { RoutesService } from "./routes.service";

/** HTTP boundary for route generation. */
@Controller("routes")
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Post()
  create(@Body() body: unknown): Promise<RouteResponse> {
    return this.routes.create(body);
  }
}
