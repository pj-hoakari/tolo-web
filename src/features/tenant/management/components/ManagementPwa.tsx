"use client";

import { useParams, usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { StaffOnlineBoundary } from "@/components/pwa/staff-online-boundary";
import { StaffPwaInstall } from "@/components/pwa/staff-pwa-install";
import { managementPath } from "../routes";

export function ManagementOnlineBoundary({
  children,
}: {
  children: ReactNode;
}) {
  const { edgeDeviceId } = useParams<{ edgeDeviceId?: string }>();

  // Camera sessions retain their detection state through network loss.
  return edgeDeviceId ? (
    children
  ) : (
    <StaffOnlineBoundary>{children}</StaffOnlineBoundary>
  );
}

export function ManagementPwaInstall() {
  const pathname = usePathname();
  const { eventId } = useParams<{ eventId?: string }>();
  const promotesInstall =
    pathname === "/management" ||
    (eventId !== undefined && pathname === managementPath(eventId));

  return promotesInstall ? <StaffPwaInstall compact /> : null;
}
