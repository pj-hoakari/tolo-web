import { describe, expect, it } from "vitest";
import {
  canSubmitEventDetails,
  EMPTY_EVENT_DETAILS,
  eventDetailsValues,
  toEventDetailsInput,
} from "./eventDetails";

describe("event details form", () => {
  it.each([
    ["名前だけ", { name: "A" }, true],
    ["名前が空白だけ", { name: " " }, false],
    [
      "開始と終了が同時刻",
      { name: "A", startsAt: "2026-12-20T10:00", endsAt: "2026-12-20T10:00" },
      true,
    ],
    [
      "終了が開始より前",
      { name: "A", startsAt: "2026-12-20T10:00", endsAt: "2026-12-20T09:59" },
      false,
    ],
    ["終了だけ", { name: "A", endsAt: "2026-12-20T09:59" }, true],
  ])("%s の入力を送れるかを判定する", (_, values, expected) => {
    expect(canSubmitEventDetails({ ...EMPTY_EVENT_DETAILS, ...values })).toBe(
      expected,
    );
  });

  it("空の日時は送らず、入力した日時はローカル時刻として送る", () => {
    expect(
      toEventDetailsInput({
        ...EMPTY_EVENT_DETAILS,
        name: "A",
        startsAt: "2026-12-20T10:00",
      }),
    ).toEqual({
      name: "A",
      venueName: "",
      startsAt: new Date("2026-12-20T10:00"),
      endsAt: undefined,
    });
  });

  it("保存済みの日時を、入力欄の形に戻すと同じ時刻になる", () => {
    const startsAt = new Date("2026-12-20T10:00").toISOString();
    const values = eventDetailsValues({
      eventId: "0000000000000001",
      name: "A",
      status: "open",
      startsAt,
    });
    expect(values).toEqual({
      name: "A",
      venueName: "",
      startsAt: "2026-12-20T10:00",
      endsAt: "",
    });
    expect(toEventDetailsInput(values).startsAt?.toISOString()).toBe(startsAt);
  });
});
