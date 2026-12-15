import { randomUUID } from "node:crypto";
import {
  type NextFetchEvent,
  type NextProxy,
  type NextRequest,
  NextResponse,
} from "next/server";
import {
  getSingleOriginTenantSubdomain,
  isApiPath,
  isOnboardingPath,
  isRootOnlyPath,
  isSingleOrigin,
  isSingleOriginRootHost,
  isTenantApiPath,
  resolveTenant,
  TENANT_CONTEXT_HEADER,
  TENANT_CONTEXT_ROOT,
  TENANT_CONTEXT_TENANT,
} from "./lib/control/tenant";
import { resolveTenantSubdomain } from "./server/tenantSubdomain";

const REWRITE_MARKER_HEADER = "tolo-tenant-rewritten";
const REWRITE_TOKEN = randomUUID();

const TENANT_PATH_BASE = "/tenant";

function isInternalTenantPath(pathname: string): boolean {
  return (
    pathname === TENANT_PATH_BASE || pathname.startsWith(`${TENANT_PATH_BASE}/`)
  );
}

async function singleOriginProxy(
  request: NextRequest,
  pathname: string,
  rewriteToken: string,
): Promise<NextResponse> {
  if (!isSingleOriginRootHost(request.headers.get("host") ?? "")) {
    return new NextResponse(null, { status: 404 });
  }

  if (isOnboardingPath(pathname)) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  const headers = new Headers(request.headers);
  headers.delete(TENANT_CONTEXT_HEADER);

  if (isApiPath(pathname)) {
    headers.set(
      TENANT_CONTEXT_HEADER,
      isTenantApiPath(pathname) ? TENANT_CONTEXT_TENANT : TENANT_CONTEXT_ROOT,
    );
    return NextResponse.next({ request: { headers } });
  }

  if (isRootOnlyPath(pathname)) {
    headers.set(TENANT_CONTEXT_HEADER, TENANT_CONTEXT_ROOT);
    return NextResponse.next({ request: { headers } });
  }

  const subdomain = getSingleOriginTenantSubdomain();
  if (!subdomain) return NextResponse.next();

  let tenantId: string | undefined;
  try {
    tenantId = await resolveTenantSubdomain(subdomain);
  } catch (err) {
    console.error("failed to resolve the tenant subdomain", err);
    return new NextResponse(null, { status: 503 });
  }
  if (!tenantId) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  const url = request.nextUrl.clone();
  url.pathname = `${TENANT_PATH_BASE}/${tenantId}${pathname === "/" ? "" : pathname}`;
  headers.set(REWRITE_MARKER_HEADER, rewriteToken);
  headers.set(TENANT_CONTEXT_HEADER, TENANT_CONTEXT_TENANT);
  return NextResponse.rewrite(url, { request: { headers } });
}

export async function tenantProxy(
  request: NextRequest,
  rewriteToken: string = REWRITE_TOKEN,
) {
  if (request.headers.get(REWRITE_MARKER_HEADER) === rewriteToken) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  if (isInternalTenantPath(pathname)) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  if (isSingleOrigin()) {
    return singleOriginProxy(request, pathname, rewriteToken);
  }

  const hasClientTenantContext = request.headers.has(TENANT_CONTEXT_HEADER);
  const headersWithoutTenantContext = new Headers(request.headers);
  headersWithoutTenantContext.delete(TENANT_CONTEXT_HEADER);
  const proceed = () =>
    hasClientTenantContext
      ? NextResponse.next({ request: { headers: headersWithoutTenantContext } })
      : NextResponse.next();

  if (isApiPath(pathname)) {
    return proceed();
  }

  const resolution = resolveTenant(request.headers.get("host") ?? "");

  switch (resolution.type) {
    case "invalid":
      return NextResponse.rewrite(new URL("/not-found", request.url));
    case "root":
      return proceed();
    case "tenant": {
      let tenantId: string | undefined;
      try {
        tenantId = await resolveTenantSubdomain(resolution.subdomain);
      } catch (err) {
        console.error("failed to resolve the tenant subdomain", err);
        return new NextResponse(null, { status: 503 });
      }
      if (!tenantId) {
        return NextResponse.rewrite(new URL("/not-found", request.url));
      }
      const url = request.nextUrl.clone();
      url.pathname = `${TENANT_PATH_BASE}/${tenantId}${pathname === "/" ? "" : pathname}`;
      const headers = headersWithoutTenantContext;
      headers.set(REWRITE_MARKER_HEADER, rewriteToken);
      return NextResponse.rewrite(url, { request: { headers } });
    }
  }
}

export function createTenantProxy() {
  return (request: NextRequest, _: NextFetchEvent) => {
    return tenantProxy(request);
  };
}

export const proxy: NextProxy = createTenantProxy();

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|mockServiceWorker.js|api(?:/|$)|rpc(?:/|$)|(?!tenant(?:/|$)).*\\.(?:svg|png|ico|onnx|wasm|mjs)$).*)",
  ],
};

export const __test__ = {
  isInternalTenantPath,
};
