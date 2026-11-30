"use client";

import { usePathname } from "next/navigation";
import { eventListPath, managementHomePath } from "../routes";

export function ManagementHomeTitle({
  eventTitle,
  workspaceTitle,
}: {
  eventTitle: string;
  workspaceTitle: string;
}) {
  const pathname = usePathname();
  if (pathname === managementHomePath) return null;
  const onEventList = pathname === eventListPath;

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
