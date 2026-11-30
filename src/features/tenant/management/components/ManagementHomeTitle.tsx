"use client";

import { usePathname } from "next/navigation";
import { EventListBackLink } from "../events/EventListBackLink";
import { eventListPath } from "../routes";

export function ManagementHomeTitle({
  eventTitle,
  workspaceTitle,
  tenantId,
  staff,
}: {
  eventTitle: string;
  workspaceTitle: string;
  tenantId: string;
  staff: boolean;
}) {
  const pathname = usePathname();
  const onEventList = pathname === eventListPath;

  if (staff && pathname.startsWith("/event/")) {
    return <EventListBackLink key={pathname} tenantId={tenantId} />;
  }

  if (!onEventList) {
    return <span className="text-lg font-semibold">{workspaceTitle}</span>;
  }

  return (
    <h1
      aria-current="page"
      className="min-w-0 text-lg font-semibold tracking-tight wrap-anywhere"
    >
      {eventTitle}
    </h1>
  );
}
