import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";

/**
 * Root module of the API.
 *
 * Product modules are added slice by slice according to
 * `docs/IMPLEMENTATION.md`: domain/application first, then the HTTP boundary.
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
