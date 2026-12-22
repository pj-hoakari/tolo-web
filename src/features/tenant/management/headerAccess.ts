import "server-only";

import { getAccessToken } from "@/server/auth";
import { authMockingEnabled } from "@/server/auth/mocking";
import { tokenScopes } from "@/server/auth/session";

export function fullMockingEnabled() {
  return (
    authMockingEnabled() && process.env.NEXT_PUBLIC_API_MOCKING === "enabled"
  );
}

// Called after requireStaff. Membership RPCs enforce these scopes separately.
export async function readTenantMemberAccess() {
  if (fullMockingEnabled()) return { canRead: true, canWrite: true };
  try {
    const token = await getAccessToken({ type: "tenant_access" });
    const scopes = tokenScopes(token);
    return {
      canRead: scopes.has("tenant.read"),
      canWrite: scopes.has("tenant.write"),
    };
  } catch {
    return { canRead: false, canWrite: false };
  }
}

export type EventNavigationAccess = {
  canEditGuideMap: boolean;
  canViewObservationDevices: boolean;
  canOperate: boolean;
};

export const noEventNavigationAccess: EventNavigationAccess = {
  canEditGuideMap: false,
  canViewObservationDevices: false,
  canOperate: false,
};

// Called after requireStaff or checking the viewer's session type.
export async function readStaffEventNavigationAccess(
  eventId: string,
): Promise<EventNavigationAccess> {
  if (fullMockingEnabled()) {
    return {
      canEditGuideMap: true,
      canViewObservationDevices: true,
      canOperate: true,
    };
  }

  if (typeof eventId !== "string" || !/^[0-9a-f]{16}$/.test(eventId)) {
    return noEventNavigationAccess;
  }

  try {
    const token = await getAccessToken({
      type: "event_access",
      eventId,
      client: "console",
    });
    const scopes = tokenScopes(token);
    const canRead = scopes.has("events.read");
    return {
      canEditGuideMap: canRead && scopes.has("events.manage"),
      canViewObservationDevices: canRead,
      canOperate: canRead && scopes.has("events.operate"),
    };
  } catch {
    return noEventNavigationAccess;
  }
}
