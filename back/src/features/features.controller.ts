import { Controller, Get } from "@nestjs/common";
import { describeFeatures, type FeatureView } from "./feature-view";

/** Read-only access to the feature registry used by scoring. */
@Controller("features")
export class FeaturesController {
  @Get()
  list(): { features: readonly FeatureView[] } {
    return { features: describeFeatures() };
  }
}
