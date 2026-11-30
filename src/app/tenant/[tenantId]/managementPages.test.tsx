import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { headers } from "next/headers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import TenantGraphEdit from "./(management)/event/[eventId]/management/graph/edit/page";
import TenantGuideMapEdit from "./(management)/event/[eventId]/management/guide-map/edit/page";
import TenantManagement from "./(management)/event/[eventId]/management/page";
import TenantObservationDevices from "./(management)/event/[eventId]/observation/page";
import TenantMemberManagement from "./(management)/management/members/page";
import TenantEventManagement from "./(management)/management/page";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
const viewer = vi.hoisted(() => vi.fn<() => Promise<Viewer>>());
vi.mock("@/server/auth/betterAuth", () => ({ getRealAuth: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  createSessionAuth: () => ({ viewer }),
}));

beforeEach(() => {
  vi.stubEnv("AUTH_MOCKING", "enabled");
  vi.stubEnv("ROOT_DOMAIN", "");
  vi.mocked(headers).mockResolvedValue(new Headers({ host: "localhost" }));
});
afterEach(() => vi.unstubAllEnvs());

const params = Promise.resolve({ tenantId: "0123456789abcdef", eventId: "e1" });

it.each([
  ["/management", () => TenantEventManagement({ params })],
  ["/management/members", () => TenantMemberManagement({ params })],
  ["/event/e1/management", () => TenantManagement({ params })],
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
