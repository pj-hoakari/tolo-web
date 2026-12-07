"use client";

import { cn } from "cn";
import { Dialog, type DialogProps } from "react-aria-components";

function PopoverDialog({ className, ...props }: DialogProps) {
  return (
    <Dialog
      data-slot="popover-dialog"
      className={cn("outline-none", className)}
      {...props}
    />
  );
}

export { PopoverDialog };
