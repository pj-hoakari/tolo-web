// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { orpc } from "@/lib/orpc";
import { createOrpcHandlers } from "@/mocks/handlers";
import type { MockRouterOverrides } from "@/mocks/router";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import { CreateEventForm } from "./CreateEventForm";

enableMsw();

afterEach(cleanup);

async function create(overrides: MockRouterOverrides = {}) {
  server.use(...createOrpcHandlers({ events: [], ...overrides }));
  const onCreated = vi.fn();
  render(
    <CreateEventForm tenantId="0123456789abcdef" onCreated={onCreated} />,
    {
      wrapper: IntlTestProvider,
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "イベントを作成" }));
  fireEvent.change(screen.getByRole("textbox", { name: "イベント名" }), {
    target: { value: "Event F" },
  });
  fireEvent.click(screen.getByRole("button", { name: "次へ" }));
  fireEvent.click(screen.getByRole("button", { name: /イベント種別/ }));
  fireEvent.click(await screen.findByRole("option", { name: /長期/ }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "履歴期間（日）" }), {
    target: { value: "14" },
  });
  fireEvent.click(screen.getByRole("button", { name: "作成" }));
  await waitFor(() => expect(onCreated).toHaveBeenCalled());
  return onCreated.mock.calls[0];
}

it("作成すると、選んだ観測設定がそのイベントに保存される", async () => {
  const [event, settingsSaved] = await create();
  expect(settingsSaved).toBe(true);
  expect(
    await orpc.observation.getSettings({ eventId: event.eventId }),
  ).toEqual({
    eventType: "longTerm",
    historyWindowDays: 14,
    restrictionProposalsEnabled: false,
  });
});

it("観測設定の保存に失敗しても、作成したイベントを保存失敗として渡す", async () => {
  const [event, settingsSaved] = await create({
    updateObservationSettingsError: "INTERNAL_SERVER_ERROR",
  });
  expect(event.name).toBe("Event F");
  expect(settingsSaved).toBe(false);
});
