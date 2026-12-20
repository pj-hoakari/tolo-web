// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { GuestPageSettingsSection } from "./GuestPageSettingsSection";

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

const renderSection = () =>
  render(<GuestPageSettingsSection eventId="e" />, {
    wrapper: IntlTestProvider,
  });

beforeEach(() => {
  api.updateEventPageComponents
    .mockReset()
    .mockImplementation(({ components }) => Promise.resolve({ components }));
});
afterEach(cleanup);

describe("GuestPageSettingsSection", () => {
  it("saves only the shown components in the order the list shows", async () => {
    renderSection();

    fireEvent.click(
      await screen.findByRole("button", { name: "混雑状況を上へ移動" }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "案内マップ" }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: "スタッフからのお知らせ" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(api.updateEventPageComponents).toHaveBeenCalledWith({
        eventId: "e",
        components: ["crowd", "queues", "staffMessages"],
      }),
    );
  });

  it("cannot save when every component is hidden", async () => {
    renderSection();

    for (const name of ["案内マップ", "行列の待ち時間", "混雑状況"]) {
      fireEvent.click(await screen.findByRole("checkbox", { name }));
    }

    expect(
      screen.getByRole("button", { name: "保存" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
