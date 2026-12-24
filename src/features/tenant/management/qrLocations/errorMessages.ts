import type { ErrorMessageKeys } from "@/lib/errorMessageKey";

export const QR_LOCATION_ERROR_MESSAGES = {
  add: {
    byCode: { PRECONDITION_FAILED: "errors.unavailable" },
    fallback: "errors.saveFailed",
  },
  edit: {
    byCode: {
      PRECONDITION_FAILED: "errors.unavailable",
      NOT_FOUND: "errors.notFound",
    },
    fallback: "errors.saveFailed",
  },
  remove: {
    byCode: { PRECONDITION_FAILED: "errors.unavailable" },
    fallback: "errors.removeFailed",
  },
} as const satisfies Record<string, ErrorMessageKeys<string>>;
