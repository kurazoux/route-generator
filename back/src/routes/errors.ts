import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";
import type { FieldIssue } from "./dto";

/** Error body shared by every failed request. */
export interface ApiErrorBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly fields?: readonly FieldIssue[];
  };
}

/** Build the stable error envelope. */
function body(
  code: string,
  message: string,
  fields?: readonly FieldIssue[],
): ApiErrorBody {
  return {
    error: {
      code,
      message,
      ...(fields && fields.length > 0 ? { fields } : {}),
    },
  };
}

/** Invalid payload: `400`, with field-addressed issues. */
export function invalidRequest(fields: readonly FieldIssue[]): BadRequestException {
  return new BadRequestException(body("invalid_request", "Некорректный запрос", fields));
}

/** Unknown preset id: a request error, not a missing resource. */
export function unknownPreset(presetId: string): BadRequestException {
  return new BadRequestException(
    body("invalid_request", "Неизвестный пресет", [
      {
        path: "preferences.presetId",
        message: `неизвестный пресет: ${presetId}`,
      },
    ]),
  );
}

/** The routing engine did not produce a single plan. */
export function routingUnavailable(): HttpException {
  return new HttpException(
    body("routing_unavailable", "Движок маршрутизации недоступен"),
    HttpStatus.BAD_GATEWAY,
  );
}
