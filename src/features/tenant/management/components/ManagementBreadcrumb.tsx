import { ChevronRight } from "lucide-react";
import { Link } from "@/components/ui/link";
import { tenantManagementPath } from "../routes";

export function ManagementBreadcrumb({
  label,
  workspace,
  tenantTitle,
  current,
}: {
  label: string;
  workspace: string;
  tenantTitle: string;
  current?: string;
}) {
  return (
    <nav aria-label={label} className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li className="text-muted-foreground">{workspace}</li>
        {current ? (
          <>
            <li className="flex items-center gap-2">
              <ChevronRight aria-hidden className="size-4 shrink-0" />
              <Link
                href={tenantManagementPath}
                variant="link"
                className="h-auto min-h-11 p-0 whitespace-normal"
              >
                {tenantTitle}
              </Link>
            </li>
            <li className="flex items-center gap-2" aria-current="page">
              <ChevronRight aria-hidden className="size-4 shrink-0" />
              {current}
            </li>
          </>
        ) : (
          <li aria-current="page" className="flex items-center gap-2">
            <ChevronRight aria-hidden className="size-4 shrink-0" />
            {tenantTitle}
          </li>
        )}
      </ol>
    </nav>
  );
}
