// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOrpcHandlers } from "@/mocks/handlers";
import type { MockRouterOverrides } from "@/mocks/router";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import { EditEventDialog } from "./EditEventDialog";
import type { TenantEvent } from "./type";

enableMsw();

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
    screen.getByRole("textbox", { name: label }) as HTMLInputElement;
  const dateTime = (label: string) =>
    within(screen.getByRole("group", { name: label })).getAllByRole(
      "spinbutton",
    );
  const beforeInput = (segment: HTMLElement, init: InputEventInit) =>
    fireEvent(
      segment,
      new InputEvent("beforeinput", {
        ...init,
        bubbles: true,
        cancelable: true,
      }),
    );
  const typeDateTime = (label: string, parts: string[]) => {
    dateTime(label).forEach((segment, i) => {
      for (const data of parts[i]) {
        beforeInput(segment, { data, inputType: "insertText" });
      }
    });
  };
  const clearDateTime = (label: string) => {
    for (const segment of dateTime(label)) {
      while (segment.getAttribute("aria-valuenow") !== null) {
        beforeInput(segment, { inputType: "deleteContentBackward" });
      }
    }
  };
  return {
    onUpdated,
    input,
    dateTime,
    typeDateTime,
    clearDateTime,
    save: screen.getByRole("button", { name: "保存" }),
  };
}

describe("EditEventDialog", () => {
  it("今の値を入力欄に入れて開き、会場名と終了日時を変えて保存する", async () => {
    const { onUpdated, input, dateTime, typeDateTime, save } = setup();
    expect(input("会場名").value).toBe("Hall A");
    expect(dateTime("開始日時").map((segment) => segment.textContent)).toEqual([
      "2026",
      "12",
      "20",
      "10",
      "00",
    ]);
    fireEvent.change(input("会場名"), { target: { value: "Hall B" } });
    typeDateTime("終了日時", ["2026", "12", "20", "18", "00"]);
    fireEvent.click(save);
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(onUpdated.mock.calls[0][0]).toEqual({
      ...event,
      venueName: "Hall B",
      endsAt: new Date("2026-12-20T18:00").toISOString(),
    });
  });

  it("開始日時を空にすると、開始日時を外して保存する", async () => {
    const { onUpdated, clearDateTime, save } = setup();
    clearDateTime("開始日時");
    fireEvent.click(save);
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(onUpdated.mock.calls[0][0]).toEqual({
      ...event,
      startsAt: undefined,
    });
  });

  it("開始日時の一部だけを消して離れると、元の日時に戻して保存する", async () => {
    const { onUpdated, dateTime, save } = setup();
    const minute = dateTime("開始日時")[4];
    act(() => minute.focus());
    while (minute.getAttribute("aria-valuenow") !== null) {
      fireEvent(
        minute,
        new InputEvent("beforeinput", {
          inputType: "deleteContentBackward",
          bubbles: true,
          cancelable: true,
        }),
      );
    }
    expect(dateTime("開始日時")[4].getAttribute("aria-valuenow")).toBeNull();
    act(() => save.focus());
    expect(dateTime("開始日時").map((segment) => segment.textContent)).toEqual([
      "2026",
      "12",
      "20",
      "10",
      "00",
    ]);
    fireEvent.click(save);
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
    expect(onUpdated.mock.calls[0][0]).toEqual(event);
  });

  it("終了日時が開始日時より前なら、理由を示して保存させない", () => {
    const { typeDateTime, save } = setup();
    typeDateTime("終了日時", ["2026", "12", "20", "09", "59"]);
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
