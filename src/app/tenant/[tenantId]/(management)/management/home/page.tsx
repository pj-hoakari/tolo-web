import { Building2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/components/ui/link";
import { ManagementBreadcrumb } from "@/features/tenant/management/components/ManagementBreadcrumb";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import {
  managementHomePath,
  tenantManagementPath,
} from "@/features/tenant/management/routes";
import { requireStaff } from "@/server/auth";

export default async function ManagementHome() {
  await requireStaff(managementHomePath);
  const t = await getTranslations("TenantManagement");

  return (
    <ManagementMain className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
      <ManagementBreadcrumb
        label={t("overview.breadcrumb")}
        workspace={t("overview.workspace")}
        tenantTitle={t("overview.title")}
        atWorkspace
      />
      <h1 className="mt-3 text-2xl font-bold">{t("overview.workspace")}</h1>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link
          href={tenantManagementPath}
          variant="outline"
          size="lg"
          className="gap-2"
        >
          <Building2 aria-hidden className="size-4 shrink-0" />
          {t("overview.title")}
        </Link>
      </div>
    </ManagementMain>
  );
}
