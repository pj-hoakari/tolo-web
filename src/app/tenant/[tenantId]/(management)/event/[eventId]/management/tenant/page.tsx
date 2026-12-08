import { permanentRedirect } from "next/navigation";
import { managementPath } from "@/features/tenant/management/routes";

export default async function LegacyEventManagement({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  permanentRedirect(managementPath(encodeURIComponent(eventId)));
}
