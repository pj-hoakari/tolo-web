import "server-only";

import { cache } from "react";
import { tenantManagementClient } from "@/server/tenantManagement";
import { fullMockingEnabled } from "./headerAccess";

const MOCK_TENANT_NAMES = new Map([["0123456789abcdef", "テストテナント"]]);

export const getTenantName = cache(async (tenantId: string) => {
  if (fullMockingEnabled()) return MOCK_TENANT_NAMES.get(tenantId) ?? tenantId;
  try {
    const { tenant } = await tenantManagementClient.getTenant({ tenantId });
    return tenant?.name || tenantId;
  } catch {
    return tenantId;
  }
});
