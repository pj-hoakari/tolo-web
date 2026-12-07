"use client";

import { Check, Minus } from "lucide-react";
import {
  Checkbox as AriaCheckbox,
  CheckboxGroup as AriaCheckboxGroup,
  type CheckboxGroupProps as AriaCheckboxGroupProps,
  type CheckboxProps as AriaCheckboxProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

import { labelVariants } from "./label";

function CheckboxGroup(
  props: AriaCheckboxGroupProps & React.RefAttributes<HTMLDivElement>,
) {
  return <AriaCheckboxGroup data-slot="checkbox-group" {...props} />;
}

function Checkbox({ className, children, ...props }: AriaCheckboxProps) {
  return (
    <AriaCheckbox
      data-slot="checkbox"
      className={composeRenderProps(className, (className) =>
        cn(
          "group/checkbox flex items-center gap-x-2",
          /* Disabled */
          "disabled:cursor-not-allowed disabled:opacity-70",
          labelVariants,
          className,
        ),
      )}
      {...props}
    >
      {composeRenderProps(children, (children, renderProps) => (
        <>
          <div
            data-slot="checkbox-indicator"
            className={cn(
              "flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary text-current ring-offset-background",
              /* Focus Visible */
              "group-focus-visible/checkbox:ring-2 group-focus-visible/checkbox:ring-ring group-focus-visible/checkbox:ring-offset-2 group-focus-visible/checkbox:outline-none",
              /* Selected */
              "group-selected/checkbox:bg-primary group-selected/checkbox:text-primary-foreground group-indeterminate/checkbox:bg-primary group-indeterminate/checkbox:text-primary-foreground",
              /* Disabled */
              "group-disabled/checkbox:cursor-not-allowed group-disabled/checkbox:opacity-50",
              /* Invalid */
              "group-invalid/checkbox:group-selected/checkbox:bg-destructive group-invalid/checkbox:group-selected/checkbox:text-destructive-foreground group-invalid/checkbox:border-destructive",
              /* Resets */
              "focus:outline-none focus-visible:outline-none",
            )}
          >
            {renderProps.isIndeterminate ? (
              <Minus className="size-4" />
            ) : renderProps.isSelected ? (
              <Check className="size-4" />
            ) : null}
          </div>
          {children}
        </>
      ))}
    </AriaCheckbox>
  );
}

export { Checkbox, CheckboxGroup };
