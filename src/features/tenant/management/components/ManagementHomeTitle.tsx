"use client";

import { useParams, usePathname } from "next/navigation";
import { useTenantEvents } from "../events/useTenantEvents";
import { eventListPath } from "../routes";

function EventTitle({
  tenantId,
  eventId,
}: {
  tenantId: string;
  eventId: string;
}) {
  const list = useTenantEvents(tenantId, true);
  const name = list.events?.find((event) => event.eventId === eventId)?.name;
  if (!name) return null;

  return <span className="min-w-0 truncate text-lg font-semibold">{name}</span>;
}

export function ManagementHomeTitle({
  title,
  tenantId,
}: {
  title: string;
  tenantId: string;
}) {
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId?: string }>();
  if (eventId) return <EventTitle tenantId={tenantId} eventId={eventId} />;

  if (pathname !== eventListPath) {
    return <span className="text-lg font-semibold">{title}</span>;
  }

  return (
    <h1
      aria-current="page"
      className="min-w-0 text-lg font-semibold tracking-tight wrap-anywhere"
    >
      {title}
    </h1>
  );
}
