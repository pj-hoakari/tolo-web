// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { GuestPageEditor } from "./GuestPageEditor";

const api = vi.hoisted(() => ({
  updateEventPageComponents: vi.fn(),
}));

vi.mock("@/lib/orpc", () => ({
  orpc: {
    guest: {
      getEventPageComponents: () =>
        Promise.resolve({ components: ["guideMap", "queues", "crowd"] }),
      updateEventPageComponents: api.updateEventPageComponents,
    },
  },
}));

const renderEditor = () =>
  render(<GuestPageEditor eventId="e" />, {
    wrapper: IntlTestProvider,
  });

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  api.updateEventPageComponents
    .mockReset()
    .mockImplementation(({ components }) => Promise.resolve({ components }));
});
afterEach(cleanup);

describe("GuestPageEditor", () => {
  it("previews each card with sample values", async () => {
    renderEditor();

    expect(await screen.findByText("4F ラウンジ")).toBeTruthy();
    expect(screen.getByText("1F〜6F エレベーター前")).toBeTruthy();
  });

  it("saves the cards in the order shown and staff messages when the bell is on", async () => {
    renderEditor();

    fireEvent.click(
      await screen.findByRole("button", { name: "案内マップを外す" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "項目を追加" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "案内マップ" }),
    );
    fireEvent.click(
      screen.getByRole("switch", { name: "スタッフからのお知らせ" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(api.updateEventPageComponents).toHaveBeenCalledWith({
        eventId: "e",
        components: ["queues", "crowd", "guideMap", "staffMessages"],
      }),
    );
  });

  it("offers to add only when a card is off the page", async () => {
    renderEditor();

    await screen.findByRole("button", { name: "混雑状況を外す" });
    expect(screen.queryByRole("button", { name: "項目を追加" })).toBeNull();
  });

  it("cannot save when no card is shown and the bell is off", async () => {
    renderEditor();

    for (const name of ["案内マップ", "行列の待ち時間", "混雑状況"]) {
      fireEvent.click(
        await screen.findByRole("button", { name: `${name}を外す` }),
      );
    }

    expect(screen.getByText("表示する項目がありません。")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
