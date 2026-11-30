import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementBreadcrumb } from "@/features/tenant/management/components/ManagementBreadcrumb";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readTenantMemberAccess } from "@/features/tenant/management/headerAccess";
import { TenantMembers } from "@/features/tenant/management/members/TenantMembers";
import { tenantMembersPath } from "@/features/tenant/management/routes";
import { requireStaff } from "@/server/auth";

export default async function TenantMemberManagement({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  await requireStaff(tenantMembersPath);
  const access = await readTenantMemberAccess();
  if (!access.canRead) notFound();

  const [{ tenantId }, t, tTenant] = await Promise.all([
    params,
    getTranslations("TenantMembers"),
    getTranslations("TenantManagement"),
  ]);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="px-4 sm:px-6">
        <ManagementBreadcrumb
          label={tTenant("overview.breadcrumb")}
          workspace={tTenant("overview.workspace")}
          tenantTitle={tTenant("overview.title")}
          current={tTenant("membersLink")}
        />
      </div>
      <ManagementPageHeading title={t("title", { tenantId })} />
      <ManagementMain className="flex w-full justify-center px-4 py-5 sm:px-10">
        <TenantMembers tenantId={tenantId} canWrite={access.canWrite} />
      </ManagementMain>
    </div>
  );
}
