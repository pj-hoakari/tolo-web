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
import { ObservationSettingsSection } from "./ObservationSettingsSection";
import type { ObservationSettings } from "./type";

const api = vi.hoisted(() => ({
  settings: null as unknown as ObservationSettings,
  updateSettings: vi.fn(),
}));

vi.mock("@/lib/orpc", () => ({
  orpc: {
    observation: {
      getSettings: () => Promise.resolve(api.settings),
      updateSettings: api.updateSettings,
    },
  },
}));

const renderSection = () =>
  render(<ObservationSettingsSection eventId="e" />, {
    wrapper: IntlTestProvider,
  });

const restrictionCheckbox = () =>
  screen.findByRole("checkbox", { name: "通行制限の提案を出す" });

beforeEach(() => {
  api.settings = {
    historyWindowDays: 30,
    eventType: "shortTerm",
    restrictionProposalsEnabled: true,
  };
  api.updateSettings
    .mockReset()
    .mockImplementation(({ eventId: _, ...settings }) =>
      Promise.resolve(settings),
    );
});
afterEach(cleanup);

describe("ObservationSettingsSection", () => {
  it("keeps restriction proposals on when only the history window changes", async () => {
    renderSection();

    expect((await restrictionCheckbox()).matches(":checked")).toBe(true);
    fireEvent.change(screen.getByRole("spinbutton"), {
      target: { value: "14" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(api.updateSettings).toHaveBeenCalledWith({
        eventId: "e",
        historyWindowDays: 14,
        eventType: "shortTerm",
        restrictionProposalsEnabled: true,
      }),
    );
  });

  it("starts with restriction proposals off and saves them on once checked", async () => {
    api.settings = { ...api.settings, restrictionProposalsEnabled: false };
    renderSection();

    const checkbox = await restrictionCheckbox();
    expect(checkbox.matches(":checked")).toBe(false);
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(api.updateSettings).toHaveBeenCalledWith({
        eventId: "e",
        historyWindowDays: 30,
        eventType: "shortTerm",
        restrictionProposalsEnabled: true,
      }),
    );
    expect(await screen.findByText("観測設定を保存しました。")).toBeTruthy();
  });
});
