import { Module } from "@nestjs/common";
import { FeaturesModule } from "./features/features.module";
import { HealthModule } from "./health/health.module";
import { PresetsModule } from "./presets/presets.module";
import { RoutesModule } from "./routes/routes.module";

@Module({
  imports: [HealthModule, PresetsModule, FeaturesModule, RoutesModule],
})
export class AppModule {}
