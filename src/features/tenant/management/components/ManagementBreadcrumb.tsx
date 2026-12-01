import { ChevronRight } from "lucide-react";
import { Link } from "@/components/ui/link";
import { managementHomePath, tenantManagementPath } from "../routes";

export function ManagementBreadcrumb({
  label,
  workspace,
  tenantTitle,
  current,
  atWorkspace = false,
}: {
  label: string;
  workspace: string;
  tenantTitle: string;
  current?: string;
  atWorkspace?: boolean;
}) {
  return (
    <nav aria-label={label} className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li aria-current={atWorkspace ? "page" : undefined}>
          {atWorkspace ? (
            workspace
          ) : (
            <Link
              href={managementHomePath}
              variant="link"
              className="h-auto min-h-11 p-0 whitespace-normal"
            >
              {workspace}
            </Link>
          )}
        </li>
        {!atWorkspace && (
          <>
            <li
              className="flex items-center gap-2"
              aria-current={current ? undefined : "page"}
            >
              <ChevronRight aria-hidden className="size-4 shrink-0" />
              {current ? (
                <Link
                  href={tenantManagementPath}
                  variant="link"
                  className="h-auto min-h-11 p-0 whitespace-normal"
                >
                  {tenantTitle}
                </Link>
              ) : (
                tenantTitle
              )}
            </li>
            {current && (
              <li className="flex items-center gap-2" aria-current="page">
                <ChevronRight aria-hidden className="size-4 shrink-0" />
                {current}
              </li>
            )}
          </>
        )}
      </ol>
    </nav>
  );
}
