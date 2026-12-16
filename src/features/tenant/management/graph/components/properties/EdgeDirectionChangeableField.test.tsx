// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { EdgeDirectionChangeableField } from "./EdgeDirectionChangeableField";

describe("EdgeDirectionChangeableField", () => {
  afterEach(cleanup);

  it.each(["0", "-5"])(
    "不正な容量 %s を入れると、前の値を残さず未設定にする",
    (input) => {
      const onChange = vi.fn();
      render(
        <EdgeDirectionChangeableField
          directionChangeable
          capacityHint={30}
          onChange={onChange}
        />,
        { wrapper: IntlTestProvider },
      );

      fireEvent.change(screen.getByRole("spinbutton"), {
        target: { value: input },
      });

      expect(onChange).toHaveBeenLastCalledWith({ capacityHint: undefined });
    },
  );

  it("正の容量はそのまま渡す", () => {
    const onChange = vi.fn();
    render(
      <EdgeDirectionChangeableField
        directionChangeable
        capacityHint={undefined}
        onChange={onChange}
      />,
      { wrapper: IntlTestProvider },
    );

    fireEvent.change(screen.getByRole("spinbutton"), {
      target: { value: "12.5" },
    });

    expect(onChange).toHaveBeenLastCalledWith({ capacityHint: 12.5 });
  });
});
