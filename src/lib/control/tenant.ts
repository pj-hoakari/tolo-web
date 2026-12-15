export const TENANT_CONTEXT_HEADER = "tolo-tenant-context";
export const TENANT_CONTEXT_TENANT = "tenant";
export const TENANT_CONTEXT_ROOT = "root";

export function getRootDomain(): string {
  const rootDomain = process.env.ROOT_DOMAIN?.trim().toLowerCase();
  return rootDomain || "localhost";
}

export function getSingleOriginTenantSubdomain(): string | undefined {
  const subdomain =
    process.env.SINGLE_ORIGIN_TENANT_SUBDOMAIN?.trim().toLowerCase();
  return subdomain || undefined;
}

export function isSingleOrigin(): boolean {
  return getSingleOriginTenantSubdomain() !== undefined;
}

export function isSingleOriginRootHost(hostHeader: string): boolean {
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(hostHeader)) {
    return false;
  }
  const hostname = hostHeader.split(":")[0].toLowerCase();
  return hostname === getRootDomain();
}

export function rootOrigin(rootDomain = getRootDomain()): string {
  const local = rootDomain === "localhost" || rootDomain.endsWith(".localhost");
  return `${local ? "http" : "https"}://${rootDomain}`;
}

export function tenantOrigin(host: string): string | undefined {
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    return undefined;
  }
  if (isSingleOrigin()) {
    const hostname = host.split(":")[0].toLowerCase();
    if (hostname !== getRootDomain() && resolveTenant(host).type !== "tenant") {
      return undefined;
    }
    const port = host.match(/:(\d+)$/)?.[0] ?? "";
    return `${rootOrigin()}${port}`;
  }
  if (resolveTenant(host).type !== "tenant") {
    return undefined;
  }
  return `${new URL(rootOrigin()).protocol}//${host}`;
}

export function isApiPath(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/rpc" ||
    pathname.startsWith("/rpc/")
  );
}

export function isTenantApiPath(pathname: string): boolean {
  return (
    pathname === "/rpc" ||
    pathname.startsWith("/rpc/") ||
    pathname.startsWith("/api/auth/connection/") ||
    pathname.startsWith("/api/auth/machine/")
  );
}

const ROOT_ONLY_PATHS = new Set([
  "/login",
  "/auth/begin",
  "/auth/error",
  "/auth/logged-out",
]);

export function isOnboardingPath(pathname: string): boolean {
  return pathname === "/onboarding" || pathname.startsWith("/onboarding/");
}

export function isRootOnlyPath(pathname: string): boolean {
  return ROOT_ONLY_PATHS.has(pathname) || isOnboardingPath(pathname);
}

export function requestOrigin(request: Request): string {
  return tenantOrigin(request.headers.get("host") ?? "") ?? rootOrigin();
}

const RESERVED_SUBDOMAINS = new Set(["www"]);

export type TenantInvalidReason =
  | "empty-host"
  | "foreign-domain"
  | "malformed-host"
  | "nested-subdomain";

export type TenantResolution =
  | { type: "tenant"; subdomain: string }
  | { type: "root" }
  | { type: "invalid"; reason: TenantInvalidReason };

export function resolveTenant(
  hostHeader: string,
  rootDomain: string = getRootDomain(),
): TenantResolution {
  if (!hostHeader) {
    return { type: "invalid", reason: "empty-host" };
  }

  const host = hostHeader.split(":")[0].toLowerCase();
  if (!host) {
    return { type: "invalid", reason: "empty-host" };
  }

  const normalizedRoot = rootDomain.toLowerCase();

  if (host === normalizedRoot) {
    return { type: "root" };
  }

  const suffix = `.${normalizedRoot}`;
  if (!host.endsWith(suffix)) {
    return { type: "invalid", reason: "foreign-domain" };
  }

  const subdomains = host.slice(0, -suffix.length).split(".").filter(Boolean);

  if (subdomains.length === 0) {
    return { type: "invalid", reason: "malformed-host" };
  }

  if (subdomains.length > 1) {
    return { type: "invalid", reason: "nested-subdomain" };
  }

  const subdomain = subdomains[0];

  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    return { type: "root" };
  }

  return { type: "tenant", subdomain };
}
