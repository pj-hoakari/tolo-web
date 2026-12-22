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
import { afterEach, describe, expect, it } from "vitest";
import { orpc } from "@/lib/orpc";
import { createOrpcHandlers } from "@/mocks/handlers";
import type { MockRouterOverrides } from "@/mocks/router";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import { EventDetailsSection } from "./EventDetailsSection";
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

const TENANT_ID = "0123456789abcdef";

async function savedEvent() {
  const { events } = await orpc.tenant.listEvents({
    tenantId: TENANT_ID,
    includeArchived: true,
  });
  return events.find((item) => item.eventId === event.eventId);
}

async function setup(overrides: MockRouterOverrides = {}) {
  server.use(...createOrpcHandlers({ events: [event], ...overrides }));
  render(<EventDetailsSection tenantId={TENANT_ID} eventId={event.eventId} />, {
    wrapper: IntlTestProvider,
  });
  const save = await screen.findByRole("button", { name: "保存" });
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
  const saved = () => screen.findByText("イベント情報を保存しました。");
  return {
    saved,
    input,
    dateTime,
    typeDateTime,
    clearDateTime,
    save,
  };
}

describe("EventDetailsSection", () => {
  it("今の値を入力欄に入れて開き、会場名と終了日時を変えて保存する", async () => {
    const { saved, input, dateTime, typeDateTime, save } = await setup();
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
    await saved();
    expect(await savedEvent()).toMatchObject({
      ...event,
      venueName: "Hall B",
      endsAt: new Date("2026-12-20T18:00").toISOString(),
    });
  });

  it("開始日時を空にすると、開始日時を外して保存する", async () => {
    const { saved, clearDateTime, save } = await setup();
    clearDateTime("開始日時");
    fireEvent.click(save);
    await saved();
    const { startsAt: _, ...rest } = event;
    const stored = await savedEvent();
    expect(stored).toMatchObject(rest);
    expect(stored?.startsAt).toBeUndefined();
  });

  it("開始日時の一部だけを消して離れると、元の日時に戻して保存する", async () => {
    const { saved, dateTime, save } = await setup();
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
    await saved();
    expect(await savedEvent()).toMatchObject(event);
  });

  it("終了日時が開始日時より前なら、理由を示して保存させない", async () => {
    const { typeDateTime, save } = await setup();
    typeDateTime("終了日時", ["2026", "12", "20", "09", "59"]);
    expect(
      screen.getByText("終了日時は開始日時以降にしてください。"),
    ).toBeTruthy();
    expect(save.hasAttribute("disabled")).toBe(true);
  });

  it("サーバーが拒んだら、入力を残して理由を表示する", async () => {
    const { input, save } = await setup({
      updateEventError: "PRECONDITION_FAILED",
    });
    fireEvent.click(save);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "イベントまたはテナントがアーカイブされたため、編集できませんでした。一覧を再読み込みしてください。",
    );
    expect(input("会場名").value).toBe("Hall A");
  });

  it("アーカイブ済みのイベントでは、イベント情報の欄を出さない", async () => {
    server.use(
      ...createOrpcHandlers({ events: [{ ...event, status: "archived" }] }),
    );
    render(
      <EventDetailsSection tenantId={TENANT_ID} eventId={event.eventId} />,
      { wrapper: IntlTestProvider },
    );
    await waitFor(() => expect(screen.queryByText("読み込み中…")).toBeNull());
    expect(screen.queryByRole("region")).toBeNull();
  });
});
