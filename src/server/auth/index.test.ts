import { headers } from "next/headers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { issueEdgeAccessToken, issueRegistrationToken } from "../idp";
import { runWithTenantContext } from "../tenantContext";
import {
  getAccessToken,
  getRegistrationToken,
  requestTenantId,
  requireStaff,
} from ".";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("../idp", () => ({
  issueEdgeAccessToken: vi.fn(),
  issueRegistrationToken: vi.fn(),
}));

describe("getAccessToken with AUTH_MOCKING", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_MOCKING", "enabled");
    vi.stubEnv("ROOT_DOMAIN", "");
    vi.stubEnv("TENANT_ACCESS_TOKEN", "tenant-token");
    vi.stubEnv("GRAPH_ACCESS_TOKEN", "graph-token");
    vi.stubEnv("OBSERVATION_ACCESS_TOKEN", "observation-token");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns the fixed token for each kind of access", async () => {
    expect(await getAccessToken({ type: "tenant_access" })).toBe(
      "tenant-token",
    );
    expect(
      await getAccessToken({
        type: "event_access",
        eventId: "e1",
        client: "console",
      }),
    ).toBe("graph-token");
    expect(
      await getAccessToken({
        type: "event_access",
        eventId: "e1",
        client: "edge",
      }),
    ).toBe("observation-token");
  });

  it("issues an edge token bound to the page's edge device from the fake IdP", async () => {
    vi.stubEnv("TENANT_SUBDOMAIN_MOCKING", "enabled");
    vi.mocked(headers).mockResolvedValue(
      new Headers({ host: "test.localhost:3000" }),
    );
    vi.mocked(issueEdgeAccessToken).mockResolvedValue("edge-device-token");

    await expect(
      getAccessToken({
        type: "event_access",
        eventId: "e1",
        client: "edge",
        edgeDeviceId: "d1",
      }),
    ).resolves.toBe("edge-device-token");
    expect(issueEdgeAccessToken).toHaveBeenCalledWith({
      tenantId: "0123456789abcdef",
      eventId: "e1",
      edgeDeviceId: "d1",
    });
  });

  it("refuses when the token is not set", async () => {
    vi.stubEnv("TENANT_ACCESS_TOKEN", "");

    await expect(getAccessToken({ type: "tenant_access" })).rejects.toThrow(
      "TENANT_ACCESS_TOKEN",
    );
  });

  it("refuses on a root domain that does not allow mocking", async () => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");

    await expect(getAccessToken({ type: "tenant_access" })).rejects.toThrow();
  });

  it("requires the real authentication settings when AUTH_MOCKING is not enabled", async () => {
    vi.stubEnv("AUTH_MOCKING", "");
    vi.stubEnv("AUTH_DATABASE_URL", "");

    await expect(getAccessToken({ type: "tenant_access" })).rejects.toThrow(
      "AUTH_DATABASE_URL",
    );
  });
});

describe("requireStaff with AUTH_MOCKING", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_MOCKING", "enabled");
    vi.stubEnv("ROOT_DOMAIN", "");
    vi.stubEnv("TENANT_SUBDOMAIN_MOCKING", "enabled");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("lets the mock staff through on a tenant host", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({ host: "test.localhost:3000" }),
    );

    await expect(requireStaff("/management")).resolves.toBeUndefined();
  });
});

describe("requestTenantId in single-origin mode", () => {
  beforeEach(() => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "test");
    vi.stubEnv("TENANT_SUBDOMAIN_MOCKING", "enabled");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("resolves the fixed tenant from the proxy context header on the public host", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "example.com",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(requestTenantId()).resolves.toBe("0123456789abcdef");
  });

  it("returns undefined for a root context on the public host", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "example.com",
        "tolo-tenant-context": "root",
      }),
    );
    await expect(requestTenantId()).resolves.toBeUndefined();
  });

  it("returns undefined for a tenant subdomain host even with a tenant context header", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "other.example.com",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(requestTenantId()).resolves.toBeUndefined();
  });

  it("returns undefined for a foreign host even with a tenant context header", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "evil.test",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(requestTenantId()).resolves.toBeUndefined();
  });

  it("returns undefined on the public host without a tenant context header", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "example.com",
      }),
    );
    await expect(requestTenantId()).resolves.toBeUndefined();
  });

  it("keeps resolving tenants from the host header when single-origin mode is off", async () => {
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "");
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "test.example.com",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(requestTenantId()).resolves.toBe("0123456789abcdef");
  });

  it("resolves tenants from the host header without a context header when single-origin mode is off", async () => {
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "");
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "test.example.com",
      }),
    );
    await expect(requestTenantId()).resolves.toBe("0123456789abcdef");
  });

  it("does not trust a tenant context header on the root host when single-origin mode is off", async () => {
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "");
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "example.com",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(requestTenantId()).resolves.toBeUndefined();
  });

  it("trusts a route-handler tenant context over a spoofed root header", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "example.com",
        "tolo-tenant-context": "root",
      }),
    );
    const tenantId = await runWithTenantContext("tenant", async () => {
      await Promise.resolve();
      return requestTenantId();
    });
    expect(tenantId).toBe("0123456789abcdef");
  });

  it("rejects the tenant context for a non-root host", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({
        host: "other.example.com",
        "tolo-tenant-context": "tenant",
      }),
    );
    await expect(
      runWithTenantContext("tenant", () => requestTenantId()),
    ).resolves.toBeUndefined();
  });
});

describe("getRegistrationToken", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("issues a registration token for the mock user from the fake IdP with AUTH_MOCKING", async () => {
    vi.stubEnv("AUTH_MOCKING", "enabled");
    vi.stubEnv("ROOT_DOMAIN", "");
    vi.stubEnv("AUTH_MOCK_USER_ID", "user-invitee");
    vi.mocked(issueRegistrationToken).mockResolvedValue("registration-token");

    await expect(getRegistrationToken()).resolves.toBe("registration-token");
    expect(issueRegistrationToken).toHaveBeenCalledWith("user-invitee");
  });

  it("refuses without AUTH_MOCKING because the token then comes from the IdP's registration authorization", async () => {
    vi.stubEnv("AUTH_MOCKING", "");

    await expect(getRegistrationToken()).rejects.toThrow(
      "registration authorization",
    );
    expect(issueRegistrationToken).not.toHaveBeenCalled();
  });
});
