import { getTranslations } from "next-intl/server";
import { ManagementBackButton } from "./ManagementBackButton";
import { ManagementControls } from "./ManagementControls";
import { ManagementHomeTitle } from "./ManagementHomeTitle";
import { ManagementBanner } from "./ManagementShell";

export async function ManagementHeader({
  tenantId,
  staff,
  logout,
}: {
  tenantId: string;
  staff: boolean;
  logout: boolean;
}) {
  const [t, tManagement] = await Promise.all([
    getTranslations("TenantManagement"),
    getTranslations("Management"),
  ]);
  return (
    <ManagementBanner className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 border-b border-border bg-background px-4 py-4 sm:px-6">
      <div className="flex min-w-0 flex-1 basis-48 flex-col items-start gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ManagementBackButton
            listLabel={t("list.backToList")}
            tenantLabel={t("eventWorkspace.backToTenant")}
            eventLabel={t("eventWorkspace.backToEvent")}
            tenantId={tenantId}
            staff={staff}
          />
          <ManagementHomeTitle
            title={t("overview.title")}
            tenantId={tenantId}
          />
        </div>
        <p className="text-xs wrap-anywhere text-muted-foreground lg:hidden">
          {tManagement("tenantId", { id: tenantId })}
        </p>
      </div>
      <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2 [&_svg]:size-4">
        <ManagementControls install logout={logout} />
      </div>
    </ManagementBanner>
  );
}
