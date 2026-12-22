// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { DeviceSetupGuide } from "./DeviceSetupGuide";

afterEach(cleanup);

const trigger = () =>
  screen.getByRole("button", { name: "はじめてのセットアップ手順" });
const steps = () =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

describe("DeviceSetupGuide", () => {
  it("機材の組み合わせを選ぶと、その組み合わせの手順だけを表示する", () => {
    render(<DeviceSetupGuide noDevices />, { wrapper: IntlTestProvider });

    expect(steps()).toHaveLength(6);
    expect(steps().join()).toContain("「カメラを起動」");
    expect(steps().join()).toContain("最初から表示されているライン");
    expect(steps().join()).not.toContain("USB");

    fireEvent.click(
      screen.getByRole("tab", { name: "ESP カメラとスマホ・PC" }),
    );

    expect(steps()).toHaveLength(8);
    expect(steps().join()).toContain("USB");
    expect(steps().join()).not.toContain("「カメラを起動」");
  });

  it("デバイスがあれば閉じておき、ないときは開き、1 台目を登録しても開いたままにする", () => {
    const { rerender } = render(<DeviceSetupGuide noDevices={false} />, {
      wrapper: IntlTestProvider,
    });
    expect(trigger().getAttribute("aria-expanded")).toBe("false");

    rerender(<DeviceSetupGuide noDevices />);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");

    rerender(<DeviceSetupGuide noDevices={false} />);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });
});
