"use client";

import {
  TextArea as AriaTextArea,
  type TextAreaProps as AriaTextAreaProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: AriaTextAreaProps) {
  return (
    <AriaTextArea
      data-slot="textarea"
      className={composeRenderProps(className, (className) =>
        cn(
          "flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground",
          /* Focused */
          "focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none",
          /* Disabled */
          "disabled:cursor-not-allowed disabled:opacity-50",
          /* Resets */
          "focus-visible:outline-none",
          className,
        ),
      )}
      {...props}
    />
  );
}

export { Textarea };
