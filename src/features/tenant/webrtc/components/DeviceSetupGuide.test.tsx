// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { DeviceSetupGuide } from "./DeviceSetupGuide";

afterEach(cleanup);

const trigger = () =>
  screen.getByRole("button", { name: "はじめてのセットアップ手順" });
const steps = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent);

describe("DeviceSetupGuide", () => {
  it("機材の組み合わせに合う手順だけを表示する", () => {
    const { rerender } = render(<DeviceSetupGuide setup="single" noDevices />, {
      wrapper: IntlTestProvider,
    });

    expect(steps()).toHaveLength(7);
    expect(steps().join()).toContain("「カメラを起動」");
    expect(steps().join()).toContain("最初から表示されているライン");
    expect(steps().at(-1)).toContain("「保存」を押します");
    expect(steps().join()).not.toContain("USB");

    rerender(<DeviceSetupGuide setup="esp" noDevices />);

    expect(steps()).toHaveLength(10);
    expect(steps().join()).toContain("USB");
    expect(steps().join()).toContain("「観測ページの接続を許可」");
    expect(steps().join()).not.toContain("「カメラを起動」");
  });

  it("デバイスがあれば閉じておき、ないときは開き、1 台目を登録しても開いたままにする", () => {
    const { rerender } = render(
      <DeviceSetupGuide setup="single" noDevices={false} />,
      { wrapper: IntlTestProvider },
    );
    expect(trigger().getAttribute("aria-expanded")).toBe("false");

    rerender(<DeviceSetupGuide setup="single" noDevices />);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");

    rerender(<DeviceSetupGuide setup="single" noDevices={false} />);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });
});
