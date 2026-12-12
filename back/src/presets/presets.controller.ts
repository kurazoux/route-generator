import { Controller, Get } from "@nestjs/common";
import { DEFAULT_PROFILE, PRESETS } from "../core";
import { describePreset, type PresetsResponse } from "./preset-view";

/** Read-only access to built-in weight profiles and their parameters. */
@Controller("presets")
export class PresetsController {
  @Get()
  list(): PresetsResponse {
    return {
      presets: PRESETS.map(describePreset),
      default: describePreset(DEFAULT_PROFILE),
    };
  }
}
