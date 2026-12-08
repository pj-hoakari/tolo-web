"use client";

import { useParams, usePathname } from "next/navigation";
import { eventListPath } from "../routes";

export function ManagementHomeTitle({ title }: { title: string }) {
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId?: string }>();
  if (eventId) return null;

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
