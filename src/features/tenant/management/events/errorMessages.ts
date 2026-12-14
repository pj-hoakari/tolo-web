import type { ErrorMessageKeys } from "@/lib/errorMessageKey";

const TRANSITION_ERRORS = {
  PRECONDITION_FAILED: "transition.stale",
  NOT_FOUND: "transition.eventNotFound",
} as const;

export const EVENT_ERROR_MESSAGES = {
  create: {
    byCode: {
      PRECONDITION_FAILED: "create.tenantUnavailable",
      NOT_FOUND: "create.tenantNotFound",
    },
    fallback: "create.failed",
  },
  archive: { byCode: TRANSITION_ERRORS, fallback: "archive.failed" },
  restore: { byCode: TRANSITION_ERRORS, fallback: "restore.failed" },
  transition: { byCode: TRANSITION_ERRORS, fallback: "transition.failed" },
  edit: {
    byCode: {
      PRECONDITION_FAILED: "edit.unavailable",
      NOT_FOUND: "transition.eventNotFound",
      BAD_REQUEST: "details.invalid",
      FORBIDDEN: "edit.forbidden",
    },
    fallback: "edit.failed",
  },
  assignSelf: {
    byCode: { PRECONDITION_FAILED: "assignSelf.unavailable" },
    fallback: "assignSelf.failed",
  },
} as const satisfies Record<string, ErrorMessageKeys<string>>;
