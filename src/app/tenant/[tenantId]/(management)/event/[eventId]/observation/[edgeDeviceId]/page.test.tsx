// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getViewer } from "@/server/auth";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import TenantObservation from "./page";

vi.mock("server-only", () => ({}));
vi.mock("@/server/auth", () => ({ getViewer: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/locale-select", () => ({ LocaleSelect: () => null }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/features/auth/LogoutButton", () => ({ LogoutButton: () => null }));
vi.mock("@/features/tenant/observation/components/ScreenWakeControl", () => ({
  ScreenWakeControl: () => null,
}));
vi.mock("@/features/tenant/observation/components/ScreenWakeProvider", () => ({
  ScreenWakeProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/features/tenant/observation/components/ObservationSoftLock", () => ({
  ObservationSoftLock: ({ children }: { children: React.ReactNode }) =>
    children,
}));
vi.mock("@/features/tenant/observation/components/CrowdDetection", () => ({
  CrowdDetection: ({ canReport }: { canReport: boolean }) => (
    <output>{String(canReport)}</output>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it.each([
  { type: "staff", userId: "staff", tenantId: "tenant" },
  {
    type: "machine",
    userId: "staff",
    tenantId: "tenant",
    eventId: "event",
    edgeDeviceId: "edge",
  },
  { type: "anonymous" },
] as const)(
  "leaves return navigation to the shared header ($type)",
  async (viewer) => {
    vi.mocked(getViewer).mockResolvedValue(viewer);
    render(
      await TenantObservation({
        params: Promise.resolve({
          tenantId: "tenant",
          eventId: "event",
          edgeDeviceId: "edge",
        }),
        searchParams: Promise.resolve({}),
      }),
    );

    const link = screen.queryByRole("link", {
      name: "observationDevicesBackLink",
    });
    expect(link).toBeNull();
  },
);

it("keeps the device page heading alongside the shared navigation", async () => {
  vi.mocked(getViewer).mockResolvedValue({
    type: "staff",
    userId: "staff",
    tenantId: "tenant",
  });
  render(
    await TenantObservation({
      params: Promise.resolve({
        tenantId: "tenant",
        eventId: "event",
        edgeDeviceId: "edge",
      }),
      searchParams: Promise.resolve({}),
    }),
  );
  expect(screen.getByRole("heading", { name: "title" })).toBeDefined();
});

it.each([
  {
    type: "staff" as const,
    mocking: "disabled",
    auth: "disabled",
    canReport: false,
  },
  {
    type: "anonymous" as const,
    mocking: "disabled",
    auth: "disabled",
    canReport: false,
  },
  {
    type: "machine" as const,
    mocking: "disabled",
    auth: "disabled",
    canReport: true,
  },
  {
    type: "staff" as const,
    mocking: "enabled",
    auth: "disabled",
    canReport: true,
  },
  {
    type: "staff" as const,
    mocking: "disabled",
    auth: "enabled",
    canReport: true,
  },
])(
  "sets reporting permissions for $type with API mocking $mocking and auth mocking $auth",
  async ({ type, mocking, auth, canReport }) => {
    vi.stubEnv("NEXT_PUBLIC_API_MOCKING", mocking);
    vi.stubEnv("AUTH_MOCKING", auth);
    vi.mocked(getViewer).mockResolvedValue({
      type,
      userId: "staff",
      tenantId: "tenant",
      eventId: "event",
      edgeDeviceId: "edge",
    });
    render(
      await TenantObservation({
        params: Promise.resolve({
          tenantId: "tenant",
          eventId: "event",
          edgeDeviceId: "edge",
        }),
        searchParams: Promise.resolve({}),
      }),
      { wrapper: IntlTestProvider },
    );
    expect(screen.getByRole("status").textContent).toBe(String(canReport));
    if (type !== "machine" && auth === "disabled") {
      const link = screen.getByRole("link", {
        name: "controls.observeOnThisDevice",
      });
      const url = new URL(
        link.getAttribute("href") ?? "",
        "http://acme.localhost",
      );
      expect(url.pathname).toBe("/api/auth/machine/start");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        eventId: "event",
        pageEdgeDeviceId: "edge",
        return: "/event/event/observation/edge",
      });
    } else {
      expect(
        screen.queryByRole("link", { name: "controls.observeOnThisDevice" }),
      ).toBeNull();
    }
  },
);

it("offers a retry without the regular authorization action after a machine authorization failure", async () => {
  vi.mocked(getViewer).mockResolvedValue({
    type: "staff",
    userId: "staff",
    tenantId: "tenant",
  });
  render(
    await TenantObservation({
      params: Promise.resolve({
        tenantId: "tenant",
        eventId: "event",
        edgeDeviceId: "edge",
      }),
      searchParams: Promise.resolve({ machineSession: "failed" }),
    }),
    { wrapper: IntlTestProvider },
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "machineSessionFailed",
  );
  expect(
    screen.getByRole("link", { name: "machineSessionRetry" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: "controls.observeOnThisDevice" }),
  ).toBeNull();
});
