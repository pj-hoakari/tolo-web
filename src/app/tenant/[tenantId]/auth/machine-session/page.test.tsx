// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import { IntlTestProvider } from "@/test/IntlTestProvider";

const getViewer = vi.hoisted(() => vi.fn<() => Promise<Viewer>>());
vi.mock("@/server/auth", () => ({ getViewer }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/locale-select", () => ({ LocaleSelect: () => null }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

import MachineSession from "./page";

beforeEach(() => {
  vi.stubEnv("AUTH_MOCKING", "disabled");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it("offers a machine session its observation page and a way to log out", async () => {
  getViewer.mockResolvedValue({
    type: "machine",
    userId: "staff",
    tenantId: "0123456789abcdef",
    eventId: "fedcba9876543210",
    edgeDeviceId: "1111111111111111",
  });

  render(await MachineSession(), { wrapper: IntlTestProvider });

  for (const key of [
    "description",
    "howTo",
    "logoutTitle",
    "logoutDescription",
  ]) {
    expect(screen.getByText(key)).toBeTruthy();
  }
  expect(
    screen.getByRole("link", { name: "toObservation" }).getAttribute("href"),
  ).toBe("/event/fedcba9876543210/observation/1111111111111111");
  expect(
    screen
      .getByRole("button", { name: "ログアウト" })
      .closest("form")
      ?.getAttribute("action"),
  ).toBe("/auth/logout");
});

it.each<Viewer>([
  { type: "anonymous" },
  { type: "staff", userId: "staff", tenantId: "0123456789abcdef" },
])("sends a $type viewer to the management page", async (viewer) => {
  getViewer.mockResolvedValue(viewer);

  await expect(MachineSession()).rejects.toThrow("redirect:/management");
});
