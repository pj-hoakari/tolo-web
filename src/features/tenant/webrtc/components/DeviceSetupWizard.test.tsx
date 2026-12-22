// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import { DeviceSetupWizard } from "./DeviceSetupWizard";

const offlinePage = "5e6f708192a3b4c5";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () =>
    new URLSearchParams(`type=single&step=open&page=${offlinePage}`),
}));

enableMsw();
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wizard = (
  <IntlTestProvider>
    <DeviceSetupWizard eventId="test" authMocking={false} />
  </IntlTestProvider>
);

it("この端末を選ぶと、観測を始めて観測ページへ戻るログインに進む", () => {
  render(wizard);

  const url = new URL(
    screen.getByRole("link", { name: /^この端末/ }).getAttribute("href") ?? "",
    "http://localhost",
  );
  expect(url.pathname).toBe("/api/auth/machine/start");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    eventId: "test",
    pageEdgeDeviceId: offlinePage,
    return: `/event/test/observation/${offlinePage}`,
  });
});

it("人数を数える手順の URL を直接開いても、サーバーで描画できる", () => {
  vi.stubGlobal("window", undefined);
  expect(renderToString(wizard)).toContain("この端末");
});
