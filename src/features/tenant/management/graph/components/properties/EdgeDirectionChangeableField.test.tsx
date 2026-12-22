// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { EdgeDirectionChangeableField } from "./EdgeDirectionChangeableField";

describe("EdgeDirectionChangeableField", () => {
  afterEach(cleanup);

  it("切り替えても容量の目安には触れない", () => {
    const onChange = vi.fn();
    render(
      <EdgeDirectionChangeableField
        directionChangeable={false}
        onChange={onChange}
      />,
      { wrapper: IntlTestProvider },
    );

    fireEvent.click(screen.getByRole("checkbox"));

    expect(onChange).toHaveBeenLastCalledWith({ directionChangeable: true });
  });
});
