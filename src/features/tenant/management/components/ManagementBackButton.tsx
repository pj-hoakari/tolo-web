"use client";

import { ArrowLeft } from "lucide-react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listStorageKey, readListPosition } from "../events/eventListState";
import { eventListPath, managementPath } from "../routes";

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
  eventLabel,
  tenantId,
  staff,
}: {
  listLabel: string;
  tenantLabel: string;
  eventLabel: string;
  tenantId: string;
  staff: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId?: string }>();
  if (!staff || pathname === eventListPath) return null;

  const dashboard = eventId
    ? managementPath(encodeURIComponent(eventId))
    : undefined;
  const parent =
    dashboard && pathname !== dashboard ? dashboard : eventListPath;
  let label = eventLabel;
  if (parent === eventListPath) label = dashboard ? listLabel : tenantLabel;

  return (
    <Button
      aria-label={label}
      variant="ghost"
      size="icon"
      className="size-11 shrink-0"
      onPress={() =>
        router.replace(
          parent === eventListPath ? restoreEventList(tenantId) : parent,
        )
      }
    >
      <ArrowLeft aria-hidden className="size-4" />
    </Button>
  );
}
