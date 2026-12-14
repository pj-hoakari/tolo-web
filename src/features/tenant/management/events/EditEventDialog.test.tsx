// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOrpcHandlers } from "@/mocks/handlers";
import type { MockRouterOverrides } from "@/mocks/router";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { EditEventDialog } from "./EditEventDialog";
import type { TenantEvent } from "./type";

afterEach(cleanup);

const event: TenantEvent = {
  eventId: "0000000000000002",
  name: "Event B",
  status: "open",
  venueName: "Hall A",
  startsAt: new Date("2026-12-20T10:00").toISOString(),
};

function setup(overrides: MockRouterOverrides = {}) {
  server.use(...createOrpcHandlers({ events: [event], ...overrides }));
  const onUpdated = vi.fn();
  render(<EditEventDialog event={event} onUpdated={onUpdated} />, {
    wrapper: IntlTestProvider,
  });
  fireEvent.click(screen.getByRole("button", { name: "「Event B」を編集" }));
  const input = (label: string) =>
    screen.getByLabelText(label) as HTMLInputElement;
  return {
    onUpdated,
    input,
    save: screen.getByRole("button", { name: "保存" }),
  };
}

describe("EditEventDialog", () => {
  it("今の値を入力欄に入れて開き、会場名と終了日時を変えて保存する", async () => {
    const { onUpdated, input, save } = setup();
    expect(input("会場名").value).toBe("Hall A");
    expect(input("開始日時").value).toBe("2026-12-20T10:00");
    fireEvent.change(input("会場名"), { target: { value: "Hall B" } });
    fireEvent.change(input("終了日時"), {
      target: { value: "2026-12-20T18:00" },
    });
    fireEvent.click(save);
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(onUpdated.mock.calls[0][0]).toEqual({
      ...event,
      venueName: "Hall B",
      endsAt: new Date("2026-12-20T18:00").toISOString(),
    });
  });

  it("終了日時が開始日時より前なら、理由を示して保存させない", () => {
    const { input, save } = setup();
    fireEvent.change(input("終了日時"), {
      target: { value: "2026-12-20T09:59" },
    });
    expect(
      screen.getByText("終了日時は開始日時以降にしてください。"),
    ).toBeTruthy();
    expect(save.hasAttribute("disabled")).toBe(true);
  });

  it("サーバーが拒んだら、ダイアログを閉じずに理由を表示する", async () => {
    const { onUpdated, save } = setup({
      updateEventError: "PRECONDITION_FAILED",
    });
    fireEvent.click(save);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "イベントまたはテナントがアーカイブされたため、編集できませんでした。一覧を再読み込みしてください。",
    );
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
