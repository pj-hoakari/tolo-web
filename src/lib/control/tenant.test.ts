import { afterEach, describe, expect, test, vi } from "vitest";
import {
  getRootDomain,
  getSingleOriginTenantSubdomain,
  isApiPath,
  isRootOnlyPath,
  isSingleOriginRootHost,
  isTenantApiPath,
  requestOrigin,
  resolveTenant,
  tenantOrigin,
} from "./tenant";

describe("resolveTenant", () => {
  test("extract one label below the root domain as the subdomain name", () => {
    const hostHeader = "tenant1.example.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "tenant", subdomain: "tenant1" });
  });
  test("default root domain should be localhost", () => {
    const hostHeader = "tenant2.localhost";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "tenant", subdomain: "tenant2" });
  });
  test("www prefix should be treated as root", () => {
    const hostHeader = "www.example.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "root" });
  });
  test("root domain should be treated as root", () => {
    const hostHeader = "localhost";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "root" });
  });
  test("port number should be ignored when resolving the root domain", () => {
    const hostHeader = "localhost:8080";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "root" });
  });
  test("no subdomain should be invalid as a malformed host", () => {
    const hostHeader = ".localhost";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "invalid", reason: "malformed-host" });
  });
  test("empty string should be invalid as an empty host", () => {
    const hostHeader = "";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "invalid", reason: "empty-host" });
  });
  test("IP address should be invalid as a foreign domain", () => {
    const hostHeader = "192.168.0.1";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "invalid", reason: "foreign-domain" });
  });
  test("only port number should be invalid as an empty host", () => {
    const hostHeader = ":8080";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "invalid", reason: "empty-host" });
  });
  test("host not under the root domain should be invalid as a foreign domain", () => {
    const hostHeader = "tenant1.subdomain.example.com";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "invalid", reason: "foreign-domain" });
  });
  test("multiple subdomains under the root domain should be invalid as a nested subdomain", () => {
    const hostHeader = "tenant1.subdomain.example.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "invalid", reason: "nested-subdomain" });
  });
  test("look-alike domain sharing the root suffix should be invalid as a foreign domain", () => {
    const hostHeader = "evilexample.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "invalid", reason: "foreign-domain" });
  });
  test("uppercase host should be normalized to a lowercase subdomain name", () => {
    const hostHeader = "Tenant1.Example.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "tenant", subdomain: "tenant1" });
  });
  test("uppercase root domain should still match the host", () => {
    const hostHeader = "tenant1.example.com";
    const result = resolveTenant(hostHeader, "EXAMPLE.COM");
    expect(result).toEqual({ type: "tenant", subdomain: "tenant1" });
  });
  test("reserved subdomain with an extra level should be invalid as a nested subdomain", () => {
    const hostHeader = "www.tenant1.example.com";
    const result = resolveTenant(hostHeader, "example.com");
    expect(result).toEqual({ type: "invalid", reason: "nested-subdomain" });
  });
  test("port number is ignored while extracting a subdomain name", () => {
    const hostHeader = "tenant1.localhost:3000";
    const result = resolveTenant(hostHeader);
    expect(result).toEqual({ type: "tenant", subdomain: "tenant1" });
  });
  test("a public id label is parsed as a subdomain name like any other label", () => {
    const result = resolveTenant("0123456789abcdef.localhost");
    expect(result).toEqual({ type: "tenant", subdomain: "0123456789abcdef" });
  });
});

describe("getRootDomain", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  test("reads the root domain from ROOT_DOMAIN", () => {
    vi.stubEnv("ROOT_DOMAIN", "Runtime.Example");
    expect(getRootDomain()).toBe("runtime.example");
  });
  test("trims whitespace around ROOT_DOMAIN", () => {
    vi.stubEnv("ROOT_DOMAIN", " Runtime.Example ");
    expect(getRootDomain()).toBe("runtime.example");
  });
  test("falls back to localhost when ROOT_DOMAIN is unset", () => {
    vi.stubEnv("ROOT_DOMAIN", "");
    expect(getRootDomain()).toBe("localhost");
  });
  test("falls back to localhost when ROOT_DOMAIN is only whitespace", () => {
    vi.stubEnv("ROOT_DOMAIN", "   ");
    expect(getRootDomain()).toBe("localhost");
  });
});

describe("tenantOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  test("is the origin of a tenant host, with its port, on the root domain's scheme", () => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    expect(tenantOrigin("acme.example.com")).toBe("https://acme.example.com");
    vi.stubEnv("ROOT_DOMAIN", "");
    expect(tenantOrigin("acme.localhost:3000")).toBe(
      "http://acme.localhost:3000",
    );
  });
  test.each([
    "example.com",
    "www.example.com",
    "evil.test",
    "a.acme.example.com",
    "acme.example.com:@evil.test",
    "acme.example.com:1@evil.test",
    "acme.example.com/@evil.test",
    "acme.example.com\\@evil.test",
    "",
  ])("is undefined for %j, which is not a tenant host", (host) => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    expect(tenantOrigin(host)).toBeUndefined();
  });
});

describe("requestOrigin", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  test("follows the Host header rather than the address the server listens on", () => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    const request = new Request("http://0.0.0.0:3000/api/auth/machine/start", {
      headers: { host: "acme.example.com" },
    });
    expect(requestOrigin(request)).toBe("https://acme.example.com");
  });
  test("falls back to the root origin when the Host is not a tenant", () => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    const request = new Request("http://0.0.0.0:3000/", {
      headers: { host: "evil.test" },
    });
    expect(requestOrigin(request)).toBe("https://example.com");
  });
});

describe("single-origin tenant mode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function stubSingleOrigin() {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "test");
  }

  test("reads the fixed tenant subdomain from the environment", () => {
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", " Test ");
    expect(getSingleOriginTenantSubdomain()).toBe("test");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "");
    expect(getSingleOriginTenantSubdomain()).toBeUndefined();
  });

  test("uses the root origin for the root host and tenant hosts", () => {
    stubSingleOrigin();
    expect(tenantOrigin("example.com")).toBe("https://example.com");
    expect(tenantOrigin("test.example.com")).toBe("https://example.com");
  });

  test("preserves the port of the public host", () => {
    vi.stubEnv("ROOT_DOMAIN", "localhost");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "test");
    expect(tenantOrigin("localhost:3000")).toBe("http://localhost:3000");
    expect(tenantOrigin("test.localhost:3000")).toBe("http://localhost:3000");

    vi.stubEnv("ROOT_DOMAIN", "example.com");
    expect(tenantOrigin("example.com:8443")).toBe("https://example.com:8443");
  });

  test("rejects hosts outside the root domain and nested subdomains", () => {
    stubSingleOrigin();
    expect(tenantOrigin("evil.test")).toBeUndefined();
    expect(tenantOrigin("a.test.example.com")).toBeUndefined();
    expect(tenantOrigin("www.example.com")).toBeUndefined();
    expect(tenantOrigin("example.com:@evil.test")).toBeUndefined();
  });

  test("accepts only the public root host as the single-origin root host", () => {
    stubSingleOrigin();
    expect(isSingleOriginRootHost("example.com")).toBe(true);
    expect(isSingleOriginRootHost("EXAMPLE.COM:8443")).toBe(true);
    expect(isSingleOriginRootHost("test.example.com")).toBe(false);
    expect(isSingleOriginRootHost("evil.test")).toBe(false);
    expect(isSingleOriginRootHost("example.com:@evil.test")).toBe(false);
    expect(isSingleOriginRootHost("")).toBe(false);
  });

  test("keeps all generated origins on the public root host", () => {
    stubSingleOrigin();
    const request = new Request("http://0.0.0.0:3000/api/auth/machine/start", {
      headers: { host: "test.example.com" },
    });
    expect(requestOrigin(request)).toBe("https://example.com");
  });

  test("keeps the public host port in generated origins", () => {
    vi.stubEnv("ROOT_DOMAIN", "localhost");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "test");
    const request = new Request("http://0.0.0.0:3000/api/auth/machine/start", {
      headers: { host: "localhost:3000" },
    });
    expect(requestOrigin(request)).toBe("http://localhost:3000");
  });

  test("classifies root-only paths", () => {
    for (const path of [
      "/login",
      "/auth/begin",
      "/auth/error",
      "/auth/logged-out",
      "/onboarding",
      "/onboarding/start",
    ]) {
      expect(isRootOnlyPath(path)).toBe(true);
    }
    for (const path of [
      "/",
      "/management",
      "/event/e1/management",
      "/auth/login",
      "/auth/handoff",
      "/invitation/accept",
    ]) {
      expect(isRootOnlyPath(path)).toBe(false);
    }
  });

  test("classifies API and tenant API paths", () => {
    expect(isApiPath("/api/auth/connection/start")).toBe(true);
    expect(isApiPath("/rpc/observation.listEdgeDevices")).toBe(true);
    expect(isApiPath("/management")).toBe(false);
    expect(isTenantApiPath("/rpc/observation.listEdgeDevices")).toBe(true);
    expect(isTenantApiPath("/api/auth/connection/start")).toBe(true);
    expect(isTenantApiPath("/api/auth/machine/handoff")).toBe(true);
    expect(isTenantApiPath("/api/auth/callback/tolo-idp")).toBe(false);
  });
});
