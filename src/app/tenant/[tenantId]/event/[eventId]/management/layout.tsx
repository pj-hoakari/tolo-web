import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { managementPath } from "@/features/tenant/management/routes";
import { requireStaff } from "@/server/auth";

export default async function EventManagementLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  await requireStaff(managementPath(eventId));
  const access = await readStaffEventNavigationAccess(eventId);
  if (!access.canViewObservationDevices) notFound();

  return children;
}
