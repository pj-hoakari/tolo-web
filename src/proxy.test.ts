import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { __test__, config, tenantProxy } from "./proxy";
import { resolveTenantSubdomain } from "./server/tenantSubdomain";

vi.mock("./server/tenantSubdomain", () => ({
  resolveTenantSubdomain: vi.fn(),
}));

const tenantIds: Record<string, string> = { tenant1: "0123456789abcdef" };

describe("proxy matcher", () => {
  test("PWA manifest and icons bypass tenant routing on every host", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const asset of [
      "/manifest.webmanifest",
      "/icon-192x192.png",
      "/icon-512x512.png",
      "/apple-touch-icon.png",
    ]) {
      expect(matcher.test(asset)).toBe(false);
    }
    expect(matcher.test("/event/test/guest")).toBe(true);
    expect(matcher.test("/manifest.webmanifest/page")).toBe(true);
  });

  test("detection runtime assets should bypass tenant routing", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);

    expect(matcher.test("/models/yolo26n.onnx")).toBe(false);
    expect(matcher.test("/onnxruntime/runtime.wasm")).toBe(false);
    expect(matcher.test("/onnxruntime/runtime.mjs")).toBe(false);
    // MSW の Service Worker はテナント Host でもリライトせず静的配信する
    expect(matcher.test("/mockServiceWorker.js")).toBe(false);
    expect(matcher.test("/event/test/observation")).toBe(true);
  });

  test("internal tenant paths with asset extensions still go through the proxy", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);

    expect(
      matcher.test(
        "/tenant/0123456789abcdef/event/test/observation/device.png",
      ),
    ).toBe(true);
    expect(
      matcher.test(
        "/tenant/0123456789abcdef/event/test/observation/device.onnx",
      ),
    ).toBe(true);
  });
});

describe("internal tenant path routing detection", () => {
  const isInternalTenantPath = __test__.isInternalTenantPath;

  test("tenant path root should be detected correctly", () => {
    const tenantPath = "/tenant";
    const detected = isInternalTenantPath(tenantPath);
    expect(detected).toBe(true);
  });
  test("tenant path with subpath should be detected correctly", () => {
    const tenantPath = "/tenant/subpath";
    const detected = isInternalTenantPath(tenantPath);
    expect(detected).toBe(true);
  });
  test("path sharing the tenant prefix should not be detected", () => {
    const detected = isInternalTenantPath("/tenants");
    expect(detected).toBe(false);
  });
  test("unrelated path should not be detected", () => {
    const detected = isInternalTenantPath("/about");
    expect(detected).toBe(false);
  });
});

describe("tenant routing proxy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });
  beforeEach(() => {
    vi.mocked(resolveTenantSubdomain).mockReset();
    vi.mocked(resolveTenantSubdomain).mockImplementation(
      async (subdomain) => tenantIds[subdomain],
    );
  });

  test("request has tolo-tenant-rewritten header should be skipped", async () => {
    const rewriteToken = "test-token";
    const request = new NextRequest("http://localhost/tenant/example", {
      headers: {
        "tolo-tenant-rewritten": rewriteToken,
      },
    });
    const response = await tenantProxy(request, rewriteToken);
    expect(response).toEqual(NextResponse.next());
  });
  test("request with tenant subdomain should be rewritten to the internal path of the tenant it resolves to", async () => {
    const host = "tenant1.localhost";
    const rewriteToken = "test-token";
    const request = new NextRequest(`http://${host}`, {
      headers: {
        host: host,
      },
    });
    const response = await tenantProxy(request, rewriteToken);
    const url = request.nextUrl.clone();
    url.pathname = "/tenant/0123456789abcdef";
    expect(response.headers.get("x-middleware-rewrite")).toBe(url.toString());
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-rewritten"),
    ).toBe(rewriteToken);
    expect(response.status).toBe(200);
  });
  test("subpath should be preserved when rewriting to the internal tenant path", async () => {
    const host = "tenant1.localhost";
    const request = new NextRequest(`http://${host}/about`, {
      headers: {
        host: host,
      },
    });
    const response = await tenantProxy(request);
    const url = request.nextUrl.clone();
    url.pathname = "/tenant/0123456789abcdef/about";
    expect(response.headers.get("x-middleware-rewrite")).toBe(url.toString());
  });
  test("percent-encoded QR location in the guest path should be preserved when rewriting", async () => {
    const host = "tenant1.localhost";
    const request = new NextRequest(
      `http://${host}/event/e1/guest/%E6%9D%B1%20gate%2F1`,
      { headers: { host } },
    );
    const response = await tenantProxy(request);
    expect(
      new URL(response.headers.get("x-middleware-rewrite") ?? "").pathname,
    ).toBe("/tenant/0123456789abcdef/event/e1/guest/%E6%9D%B1%20gate%2F1");
  });
  test("subdomain that resolves to no tenant should be denied with 404", async () => {
    const host = "unknown.localhost";
    const request = new NextRequest(`http://${host}`, { headers: { host } });
    const response = await tenantProxy(request);
    expect(response).toEqual(
      NextResponse.rewrite(new URL("/not-found", request.url)),
    );
  });
  test("subdomain lookup failure should answer 503", async () => {
    vi.mocked(resolveTenantSubdomain).mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const host = "tenant1.localhost";
    const request = new NextRequest(`http://${host}`, { headers: { host } });
    const response = await tenantProxy(request);
    expect(response.status).toBe(503);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });
  test("invalid host should be denied with 404", async () => {
    const host = "tenant1.example.com";
    const request = new NextRequest(`http://${host}`, {
      headers: {
        host: host,
      },
    });
    const response = await tenantProxy(request);
    expect(response).toEqual(
      NextResponse.rewrite(new URL("/not-found", request.url)),
    );
  });
  test("direct internal tenant path request should be denied with 404", async () => {
    const urlString = "http://localhost/tenant/example";
    const request = new NextRequest(urlString);
    const response = await tenantProxy(request);
    expect(response).toEqual(
      NextResponse.rewrite(new URL("/not-found", request.url)),
    );
  });
  test("multiple subdomains should be denied with 404", async () => {
    const urlString = "http://tenant1.tenant2.tenant3.localhost/tenant/example";
    const request = new NextRequest(urlString);
    const response = await tenantProxy(request);
    expect(response).toEqual(
      NextResponse.rewrite(new URL("/not-found", request.url)),
    );
  });
  test("non-tenant path should be allowed to proceed", async () => {
    const host = "localhost";
    const request = new NextRequest(`http://${host}`, {
      headers: {
        host: host,
      },
    });
    const response = await tenantProxy(request);
    expect(response).toEqual(NextResponse.next());
  });
  test("www prefix non-tenant path should be allowed to proceed", async () => {
    const host = "www.localhost";
    const request = new NextRequest(`http://${host}`, {
      headers: {
        host: host,
      },
    });
    const response = await tenantProxy(request);
    expect(response).toEqual(NextResponse.next());
  });
  test("API paths on a tenant host are not rewritten to the tenant page prefix", async () => {
    const host = "tenant1.localhost";
    const request = new NextRequest(`http://${host}/rpc/tenant.listEvents`, {
      headers: { host },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  test("strips a client-supplied tenant context header on root requests", async () => {
    const request = new NextRequest("http://localhost/", {
      headers: { host: "localhost", "tolo-tenant-context": "tenant" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBeNull();
    expect(response.headers.get("x-middleware-override-headers")).not.toContain(
      "tolo-tenant-context",
    );
  });

  test("strips a client-supplied tenant context header when rewriting a tenant host", async () => {
    const host = "tenant1.localhost";
    const request = new NextRequest(`http://${host}/management`, {
      headers: { host, "tolo-tenant-context": "root" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      `http://${host}/tenant/0123456789abcdef/management`,
    );
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBeNull();
  });

  test("strips a client-supplied tenant context header on API paths", async () => {
    const host = "tenant1.localhost";
    const request = new NextRequest(`http://${host}/rpc/tenant.listEvents`, {
      headers: { host, "tolo-tenant-context": "root" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBeNull();
    expect(response.headers.get("x-middleware-override-headers")).not.toContain(
      "tolo-tenant-context",
    );
  });
});

describe("single-origin tenant routing", () => {
  beforeEach(() => {
    vi.mocked(resolveTenantSubdomain).mockReset();
    vi.mocked(resolveTenantSubdomain).mockImplementation(
      async (subdomain) => tenantIds[subdomain],
    );
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "tenant1");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  test("the matcher excludes API and RPC paths so the proxy does not buffer request bodies", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(matcher.test("/rpc/tenant.listEvents")).toBe(false);
    expect(matcher.test("/api/auth/connection/start")).toBe(false);
    expect(matcher.test("/api/auth/callback/tolo-idp")).toBe(false);
  });

  test("rewrites tenant pages to the internal path of the fixed tenant on the public host", async () => {
    const request = new NextRequest("https://example.com/management", {
      headers: { host: "example.com" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://example.com/tenant/0123456789abcdef/management",
    );
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBe("tenant");
  });

  test("overwrites a client-supplied root context when rewriting a tenant page", async () => {
    const request = new NextRequest("https://example.com/management", {
      headers: { host: "example.com", "tolo-tenant-context": "root" },
    });
    const response = await tenantProxy(request);
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBe("tenant");
  });

  test("rewrites the tenant root to the fixed tenant", async () => {
    const request = new NextRequest("https://example.com/", {
      headers: { host: "example.com" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://example.com/tenant/0123456789abcdef",
    );
  });

  test.each([
    ["/login", "root"],
    ["/auth/error", "root"],
    ["/auth/logged-out", "root"],
    ["/api/auth/callback/tolo-idp", "root"],
  ])("does not rewrite %s and marks it as root", async (path, context) => {
    const request = new NextRequest(`https://example.com${path}`, {
      headers: { host: "example.com", "tolo-tenant-context": "tenant" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBe(context);
  });

  test.each([
    "/rpc/observation.listEdgeDevices",
    "/api/auth/connection/start",
    "/api/auth/machine/start",
    "/api/auth/machine/handoff",
  ])("leaves %s unrewritten with a tenant context", async (path) => {
    const request = new NextRequest(`https://example.com${path}`, {
      headers: { host: "example.com" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-tolo-tenant-context"),
    ).toBe("tenant");
  });

  test("denies access when the fixed tenant cannot be resolved", async () => {
    vi.mocked(resolveTenantSubdomain).mockResolvedValue(undefined);
    const request = new NextRequest("https://example.com/management", {
      headers: { host: "example.com" },
    });
    const response = await tenantProxy(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://example.com/not-found",
    );
  });

  test("answers 503 when the fixed tenant lookup fails", async () => {
    vi.mocked(resolveTenantSubdomain).mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const request = new NextRequest("https://example.com/management", {
      headers: { host: "example.com" },
    });
    const response = await tenantProxy(request);
    expect(response.status).toBe(503);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  test.each(["test.example.com", "evil.test"])(
    "denies requests whose host is not the public root host: %s",
    async (host) => {
      const request = new NextRequest(`https://${host}/management`, {
        headers: { host },
      });
      const response = await tenantProxy(request);
      expect(response.status).toBe(404);
      expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    },
  );

  test.each(["/onboarding", "/onboarding/start", "/onboarding/claim"])(
    "denies onboarding path %s in single-origin mode",
    async (path) => {
      const request = new NextRequest(`https://example.com${path}`, {
        headers: { host: "example.com" },
      });
      const response = await tenantProxy(request);
      expect(response.headers.get("x-middleware-rewrite")).toBe(
        "https://example.com/not-found",
      );
      expect(
        response.headers.get("x-middleware-request-tolo-tenant-context"),
      ).toBeNull();
    },
  );
});
