import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { tenantManagementClient } from "@/server/tenantManagement";
import { getTenantName } from "./tenantName";

vi.mock("server-only", () => ({}));
vi.mock("@/server/tenantManagement", () => ({
  tenantManagementClient: { getTenant: vi.fn() },
}));

const tenantId = "0123456789abcdef";

beforeEach(() => {
  vi.stubEnv("AUTH_MOCKING", "disabled");
  vi.mocked(tenantManagementClient.getTenant).mockReset();
});

afterEach(() => vi.unstubAllEnvs());

it("returns the tenant name from tenant-management", async () => {
  vi.mocked(tenantManagementClient.getTenant).mockResolvedValue({
    tenant: { name: "Acme" },
  } as never);
  await expect(getTenantName(tenantId)).resolves.toBe("Acme");
  expect(tenantManagementClient.getTenant).toHaveBeenCalledWith({ tenantId });
});

it.each([
  ["the tenant has no name", () => Promise.resolve({ tenant: { name: "" } })],
  ["the request fails", () => Promise.reject(new Error("permission denied"))],
])("falls back to the tenant ID when %s", async (_, response) => {
  vi.mocked(tenantManagementClient.getTenant).mockImplementation(
    response as never,
  );
  await expect(getTenantName(tenantId)).resolves.toBe(tenantId);
});

it("uses the mock name under full mocking", async () => {
  vi.stubEnv("AUTH_MOCKING", "enabled");
  vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "enabled");
  await expect(getTenantName(tenantId)).resolves.toBe("テストテナント");
  expect(tenantManagementClient.getTenant).not.toHaveBeenCalled();
});
