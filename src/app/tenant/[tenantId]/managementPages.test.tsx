import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { headers } from "next/headers";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import TenantGraphEdit from "./(management)/event/[eventId]/management/graph/edit/page";
import TenantGuideMapEdit from "./(management)/event/[eventId]/management/guide-map/edit/page";
import EventMembers from "./(management)/event/[eventId]/management/members/page";
import EventTenantManagement from "./(management)/event/[eventId]/management/tenant/page";
import TenantObservationDevices from "./(management)/event/[eventId]/observation/page";
import TenantDevices from "./(management)/management/devices/page";
import ManagementHome from "./(management)/management/home/page";
import TenantMemberManagement from "./(management)/management/members/page";
import TenantEventManagement from "./(management)/management/page";
import TenantOverview from "./(management)/management/tenant/page";
import EventManagementLayout from "./event/[eventId]/management/layout";
import TenantManagement from "./event/[eventId]/management/page";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
const viewer = vi.hoisted(() => vi.fn<() => Promise<Viewer>>());
const accessToken = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock("@/server/auth/betterAuth", () => ({ getRealAuth: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  createSessionAuth: () => ({ viewer, accessToken }),
  tokenScopes: (token: string) => new Set(token.split(" ")),
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => vi.fn() }));

beforeEach(() => {
  vi.stubEnv("AUTH_MOCKING", "enabled");
  vi.stubEnv("ROOT_DOMAIN", "");
  vi.stubEnv("TENANT_SUBDOMAIN_MOCKING", "enabled");
  vi.mocked(headers).mockResolvedValue(new Headers({ host: "localhost" }));
});
afterEach(() => vi.unstubAllEnvs());

const tenantId = "0123456789abcdef";
const params = Promise.resolve({ tenantId, eventId: "e1" });

function signInAsStaff() {
  vi.stubEnv("AUTH_MOCKING", "disabled");
  vi.mocked(headers).mockResolvedValue(new Headers({ host: "test.localhost" }));
  viewer.mockResolvedValue({ type: "staff", userId: "staff", tenantId });
}

it.each([
  ["/management", () => TenantEventManagement({ params })],
  ["/management/home", () => ManagementHome()],
  ["/management/devices", () => TenantDevices({ params })],
  ["/management/tenant", () => TenantOverview({ params })],
  ["/management/members", () => TenantMemberManagement({ params })],
  ["/event/e1/management", () => TenantManagement({ params })],
  [
    "/event/e1/management",
    () => EventManagementLayout({ params, children: null }),
  ],
  ["/event/e1/management/tenant", () => EventTenantManagement({ params })],
  ["/event/e1/management/members", () => EventMembers({ params })],
  ["/event/e1/management/graph/edit", () => TenantGraphEdit({ params })],
  ["/event/e1/management/guide-map/edit", () => TenantGuideMapEdit({ params })],
  [
    "/event/e1/observation",
    () =>
      TenantObservationDevices({ params, searchParams: Promise.resolve({}) }),
  ],
])(
  "sends an anonymous viewer of %s to the login start",
  async (path, render) => {
    const interrupt = await render().then(
      () => undefined,
      (err: unknown) => err,
    );

    expect(getURLFromRedirectError(interrupt as never)).toBe(
      `/auth/login?return=${encodeURIComponent(path)}`,
    );
  },
);

it.each([EventTenantManagement, EventMembers])(
  "refuses the event workspace when the tenant's event grant is unavailable",
  async (render) => {
    signInAsStaff();
    const eventId = "0000000000000002";
    accessToken.mockRejectedValue(new Error("no event grant"));
    await expect(
      render({ params: Promise.resolve({ tenantId, eventId }) }),
    ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect(accessToken).toHaveBeenCalledWith(expect.any(Headers), tenantId, {
      type: "event_access",
      client: "console",
      eventId,
    });
  },
);

it.each([
  { scopes: "tenant.read tenant.write", showsMembers: true },
  { scopes: "events.read", showsMembers: false },
])(
  "shows the overview's member entry according to $scopes",
  async ({ scopes, showsMembers }) => {
    signInAsStaff();
    accessToken.mockResolvedValueOnce(scopes);

    const markup = renderToStaticMarkup(await TenantOverview({ params }));
    expect(markup.includes('href="/management/members"')).toBe(showsMembers);
    expect(markup).toContain('href="/management"');
  },
);

it("refuses a direct member-management visit without tenant.read", async () => {
  signInAsStaff();
  accessToken.mockResolvedValueOnce("events.read");

  await expect(TenantMemberManagement({ params })).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
});

it.each([
  { host: "test.localhost", showsSubdomain: true },
  { host: "localhost", showsSubdomain: false },
])(
  "renders the available tenant identifiers for $host",
  async ({ host, showsSubdomain }) => {
    signInAsStaff();
    vi.mocked(headers).mockResolvedValue(new Headers({ host }));
    accessToken.mockResolvedValueOnce("tenant.read");

    const markup = renderToStaticMarkup(await TenantOverview({ params }));
    expect(markup.includes(">test</dd>")).toBe(showsSubdomain);
    expect(markup).toContain(`>${tenantId}</dd>`);
  },
);

it("allows a bookmarked member page with tenant.read while reserving invitation controls for tenant.write", async () => {
  signInAsStaff();
  accessToken.mockResolvedValueOnce("tenant.read");
  const page = await TenantMemberManagement({ params });
  const markup = renderToStaticMarkup(
    <IntlTestProvider>{page}</IntlTestProvider>,
  );

  expect(markup).toContain("メンバー");
  expect(markup).not.toContain("招待 URL を作成");
});

it("refuses an event detail when the tenant's event grant is unavailable", async () => {
  signInAsStaff();
  accessToken.mockRejectedValueOnce(new Error("no event grant"));
  const eventId = "0000000000000001";
  const eventParams = Promise.resolve({ tenantId, eventId });

  await expect(
    EventManagementLayout({ params: eventParams, children: null }),
  ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  expect(accessToken).toHaveBeenLastCalledWith(expect.any(Headers), tenantId, {
    type: "event_access",
    eventId,
    client: "console",
  });
});

it("refuses direct access to guide map editing from a machine session", async () => {
  vi.stubEnv("AUTH_MOCKING", "disabled");
  viewer.mockResolvedValue({
    type: "machine",
    userId: "staff",
    tenantId: "0123456789abcdef",
    eventId: "e1",
    edgeDeviceId: "edge",
  });

  const interrupt = await TenantGuideMapEdit({ params }).catch(
    (err: unknown) => err,
  );

  expect(getURLFromRedirectError(interrupt as never)).toBe(
    "http://localhost/auth/error?error=machine_session_forbidden",
  );
});
