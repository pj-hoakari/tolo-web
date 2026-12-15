import { describe, expect, it, vi } from "vitest";
import { currentTenantContext, runWithTenantContext } from "./tenantContext";

vi.mock("server-only", () => ({}));

describe("tenant context", () => {
  it("is unavailable outside a context", () => {
    expect(currentTenantContext()).toBeUndefined();
  });

  it("propagates through async work and is restored after nested contexts", async () => {
    const order: Array<string | undefined> = [];

    const result = await runWithTenantContext("tenant", async () => {
      order.push(currentTenantContext());
      await Promise.resolve();
      order.push(currentTenantContext());
      order.push(
        runWithTenantContext("root", () => {
          order.push(currentTenantContext());
          return "inner";
        }),
      );
      order.push(currentTenantContext());
      return "outer";
    });

    expect(result).toBe("outer");
    expect(order).toEqual(["tenant", "tenant", "root", "inner", "tenant"]);
    expect(currentTenantContext()).toBeUndefined();
  });
});
