import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { headers } from "next/headers";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import TenantGraphEdit from "./(management)/event/[eventId]/management/graph/edit/page";
import EventGraph from "./(management)/event/[eventId]/management/graph/page";
import TenantGuestPageEdit from "./(management)/event/[eventId]/management/guest-page/edit/page";
import TenantGuideMapEdit from "./(management)/event/[eventId]/management/guide-map/edit/page";
import EventMembers from "./(management)/event/[eventId]/management/members/page";
import EventManagement from "./(management)/event/[eventId]/management/page";
import EventQrLocations from "./(management)/event/[eventId]/management/qr-locations/page";
import EventSettings from "./(management)/event/[eventId]/management/settings/page";
import LegacyEventManagement from "./(management)/event/[eventId]/management/tenant/page";
import TenantObservationDevices from "./(management)/event/[eventId]/observation/page";
import TenantDevices from "./(management)/management/devices/page";
import TenantMemberManagement from "./(management)/management/members/page";
import TenantEventManagement from "./(management)/management/page";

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
vi.mock("@/features/tenant/management/tenantName", () => ({
  getTenantName: async () => "Acme",
}));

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
  ["/management/devices", () => TenantDevices({ params })],
  ["/management/members", () => TenantMemberManagement({ params })],
  ["/event/e1/management", () => EventManagement({ params })],
  ["/event/e1/management/settings", () => EventSettings({ params })],
  ["/event/e1/management/members", () => EventMembers({ params })],
  ["/event/e1/management/graph", () => EventGraph({ params })],
  ["/event/e1/management/qr-locations", () => EventQrLocations({ params })],
  ["/event/e1/management/graph/edit", () => TenantGraphEdit({ params })],
  ["/event/e1/management/guide-map/edit", () => TenantGuideMapEdit({ params })],
  [
    "/event/e1/management/guest-page/edit",
    () => TenantGuestPageEdit({ params }),
  ],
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

it("redirects the former event workspace URL to event management", async () => {
  const interrupt = await LegacyEventManagement({ params }).catch(
    (err: unknown) => err,
  );

  expect(getURLFromRedirectError(interrupt as never)).toBe(
    "/event/e1/management",
  );
});

it.each([EventManagement, EventMembers, EventQrLocations])(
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
  "shows the event list's member entry according to $scopes",
  async ({ scopes, showsMembers }) => {
    signInAsStaff();
    accessToken.mockResolvedValueOnce(scopes);

    const page = await TenantEventManagement({ params });
    expect(page.props.canReadMembers).toBe(showsMembers);
  },
);

it("refuses a direct member-management visit without tenant.read", async () => {
  signInAsStaff();
  accessToken.mockResolvedValueOnce("events.read");

  await expect(TenantMemberManagement({ params })).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
});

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

  await expect(EventSettings({ params: eventParams })).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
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
    "/auth/machine-session",
  );
});

it.each([
  {
    scopes: "events.read",
    href: "/event/0000000000000002/management/graph",
  },
  { scopes: "tenant.read", href: undefined },
])(
  "links the observation devices page back to the route map with $scopes",
  async ({ scopes, href }) => {
    signInAsStaff();
    accessToken.mockResolvedValueOnce(scopes);
    const page = await TenantObservationDevices({
      params: Promise.resolve({ tenantId, eventId: "0000000000000002" }),
      searchParams: Promise.resolve({}),
    });

    expect(page.props.children[0].props.navigation?.props.href).toBe(href);
  },
);
