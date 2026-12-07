"use client";

import { cva } from "class-variance-authority";
import {
  Label as AriaLabel,
  type LabelProps as AriaLabelProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

const labelVariants = cva([
  "text-sm leading-none font-medium",
  /* Disabled */
  "disabled:cursor-not-allowed disabled:opacity-70",
  /* Invalid */
  "group-invalid:text-destructive",
]);

function Label({ className, ...props }: AriaLabelProps) {
  return (
    <AriaLabel
      data-slot="label"
      className={cn(labelVariants(), className)}
      {...props}
    />
  );
}

export { Label, labelVariants };
