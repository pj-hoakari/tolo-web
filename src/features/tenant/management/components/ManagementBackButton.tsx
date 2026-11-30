"use client";

import { ArrowLeft } from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { guideMapEditPath } from "@/features/guide-map-studio/routes";
import {
  observationDevicePath,
  observationPath,
} from "@/features/tenant/observation/routes";
import { listStorageKey, readListPosition } from "../events/eventListState";
import {
  eventListPath,
  graphEditPath,
  managementHomePath,
  managementPath,
  tenantDevicesPath,
  tenantManagementPath,
  tenantMembersPath,
} from "../routes";

function previousAppEntry() {
  const navigation = window.navigation;
  const index = navigation?.currentEntry?.index ?? -1;
  const entry = index > 0 ? navigation.entries()[index - 1] : undefined;
  if (!entry?.url) return;
  const url = new URL(entry.url);
  if (url.origin !== window.location.origin) return;
  if (
    url.pathname === "/" ||
    /^\/(?:management(?:\/|$)|event\/[^/]+\/(?:management|observation|guest)(?:\/|$))/.test(
      url.pathname,
    )
  ) {
    return entry;
  }
}

function subscribeToHistory(callback: () => void) {
  const navigation = window.navigation;
  navigation?.addEventListener("currententrychange", callback);
  return () => navigation?.removeEventListener("currententrychange", callback);
}

function hasPreviousAppEntry() {
  return Boolean(previousAppEntry());
}

function parentPath(pathname: string, eventId?: string, edgeDeviceId?: string) {
  if (
    pathname === eventListPath ||
    pathname === tenantMembersPath ||
    pathname === tenantDevicesPath
  ) {
    return tenantManagementPath;
  }
  if (pathname === tenantManagementPath) {
    return managementHomePath;
  }
  if (!eventId) return;
  const event = encodeURIComponent(eventId);
  const detail = managementPath(event);
  if (pathname === detail) return eventListPath;
  if (
    edgeDeviceId &&
    pathname === observationDevicePath(event, encodeURIComponent(edgeDeviceId))
  ) {
    return observationPath(event);
  }
  if (
    pathname === graphEditPath(event) ||
    pathname === guideMapEditPath(event) ||
    pathname === observationPath(event)
  ) {
    return detail;
  }
}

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
  label,
  tenantId,
  staff,
}: {
  label: string;
  tenantId: string;
  staff: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { eventId, edgeDeviceId } = useParams<{
    eventId?: string;
    edgeDeviceId?: string;
  }>();
  const parent = parentPath(pathname, eventId, edgeDeviceId);
  const hasHistory = useSyncExternalStore(
    subscribeToHistory,
    hasPreviousAppEntry,
    () => false,
  );
  if (pathname === managementHomePath) return null;

  function goBack() {
    const previous = previousAppEntry();
    const followsManagementHierarchy =
      pathname === eventListPath ||
      pathname === tenantMembersPath ||
      pathname === tenantDevicesPath ||
      pathname === tenantManagementPath;
    if (
      previous?.url &&
      (!followsManagementHierarchy || new URL(previous.url).pathname === parent)
    ) {
      // Using the checked key avoids traversing an invisible cross-origin entry.
      const { committed, finished } = window.navigation.traverseTo(
        previous.key,
      );
      void Promise.all([committed, finished]).catch(() => {});
    } else if (parent) {
      router.replace(
        parent === eventListPath ? restoreEventList(tenantId) : parent,
      );
    }
  }

  return (
    <Button
      aria-label={label}
      variant="ghost"
      size="icon"
      className="size-11 shrink-0"
      isDisabled={!staff || (!hasHistory && !parent)}
      onPress={goBack}
    >
      <ArrowLeft aria-hidden className="size-4" />
    </Button>
  );
}
