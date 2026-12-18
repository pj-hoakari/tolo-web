import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { getViewer, type Viewer } from "@/server/auth";
import ManagementLayout from "./layout";

vi.mock("@/server/auth", () => ({ getViewer: vi.fn() }));
vi.mock("@/features/tenant/management/tenantName", () => ({
  getTenantName: vi.fn(async () => "Acme"),
}));
vi.mock("@/features/tenant/management/components/ManagementPwa", () => ({
  ManagementOnlineBoundary: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/features/tenant/management/components/ManagementHeader", () => ({
  ManagementHeader: ({
    staff,
    logout,
  }: {
    staff: boolean;
    logout: boolean;
  }) => <header data-staff={staff} data-logout={logout} />,
}));
vi.mock("@/features/tenant/management/components/ManagementShell", () => ({
  ManagementShell: ({
    header,
    children,
  }: {
    header: ReactNode;
    children: ReactNode;
  }) => (
    <>
      {header}
      {children}
    </>
  ),
}));

const tenantId = "0123456789abcdef";
const staff: Viewer = { type: "staff", tenantId, userId: "staff" };
const machine: Viewer = {
  type: "machine",
  tenantId,
  userId: "machine",
  eventId: "0000000000000001",
  edgeDeviceId: "8c1f0e2a5d4b3c6e",
};

it.each([
  { viewer: staff, expected: [true, true] },
  { viewer: machine, expected: [false, true] },
  {
    viewer: { type: "anonymous" } satisfies Viewer,
    expected: [false, false],
  },
])(
  "limits shared header links for $viewer.type",
  async ({ viewer, expected: [staffLink, logout] }) => {
    vi.clearAllMocks();
    vi.mocked(getViewer).mockResolvedValue(viewer);
    const markup = renderToStaticMarkup(
      await ManagementLayout({
        params: Promise.resolve({ tenantId }),
        children: <main>Workspace</main>,
      }),
    );

    expect(markup).toContain(
      `<header data-staff="${staffLink}" data-logout="${logout}"></header><main>Workspace</main>`,
    );
  },
);
