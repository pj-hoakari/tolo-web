"use client";

import {
  ToggleButtonGroup as AriaToggleButtonGroup,
  type ToggleButtonGroupProps as AriaToggleButtonGroupProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function ToggleGroup({
  children,
  className,
  ...props
}: AriaToggleButtonGroupProps) {
  return (
    <AriaToggleButtonGroup
      data-slot="toggle-group"
      className={composeRenderProps(className, (className) =>
        cn(
          "group/togglegroup orientation-vertical:flex-col flex items-center justify-center gap-1",
          className,
        ),
      )}
      {...props}
    >
      {children}
    </AriaToggleButtonGroup>
  );
}

export { ToggleGroup };
