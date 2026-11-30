"use client";

import { ArrowRight } from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listStorageKey, readListPosition } from "../events/eventListState";
import {
  eventListPath,
  eventTenantManagementPath,
  managementHomePath,
  tenantDevicesPath,
  tenantManagementPath,
  tenantMembersPath,
} from "../routes";

function restoreEventList(tenantId: string) {
  try {
    const key = listStorageKey(tenantId);
    const position = readListPosition(
      JSON.parse(sessionStorage.getItem(key) ?? "null"),
    );
    if (position) {
      sessionStorage.setItem(`${key}:restore`, JSON.stringify(position));
      if (position.search) return `${eventListPath}?${position.search}`;
    }
  } catch {
    // The plain event list remains available without browser storage.
  }
  return eventListPath;
}

export function ManagementBackButton({
  listLabel,
  tenantLabel,
  tenantId,
  staff,
}: {
  listLabel: string;
  tenantLabel: string;
  tenantId: string;
  staff: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId?: string }>();
  if (!staff || pathname === eventListPath || pathname === managementHomePath)
    return null;

  const dashboard = eventId
    ? eventTenantManagementPath(encodeURIComponent(eventId))
    : undefined;
  let parent = eventListPath;
  if (dashboard && pathname !== dashboard) {
    parent = dashboard;
  } else if (
    !dashboard &&
    (pathname === tenantMembersPath || pathname === tenantDevicesPath)
  ) {
    parent = tenantManagementPath;
  }

  return (
    <Button
      aria-label={parent === eventListPath ? listLabel : tenantLabel}
      variant="ghost"
      size="icon"
      className="size-11 shrink-0"
      onPress={() =>
        router.replace(
          parent === eventListPath ? restoreEventList(tenantId) : parent,
        )
      }
    >
      <ArrowRight aria-hidden className="size-4" />
    </Button>
  );
}
