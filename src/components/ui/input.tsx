"use client";

import {
  Input as AriaInput,
  type InputProps as AriaInputProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function Input({ className, ...props }: AriaInputProps) {
  return (
    <AriaInput
      data-slot="input"
      className={composeRenderProps(className, (className) =>
        cn(
          "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground",
          /* Disabled */
          "disabled:cursor-not-allowed disabled:opacity-50",
          /* Focused */
          "focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none",
          /* Resets */
          "focus-visible:outline-none",
          className,
        ),
      )}
      {...props}
    />
  );
}

export { Input };
