"use client";

import { cn } from "cn";
import {
  Menu as AriaMenu,
  type MenuProps as AriaMenuProps,
  Popover,
  type PopoverProps,
} from "react-aria-components";

function MenuPopover({
  className,
  ...props
}: Omit<PopoverProps, "className"> & { className?: string }) {
  return (
    <Popover
      data-slot="menu-popover"
      className={cn(
        "z-50 w-auto min-w-32 origin-(--trigger-anchor-point) overflow-x-hidden overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-entering:animate-in data-entering:fade-in-0 data-entering:zoom-in-95 data-exiting:animate-out data-exiting:overflow-hidden data-exiting:fade-out-0 data-exiting:zoom-out-95 data-[placement=bottom]:slide-in-from-top-2 data-[placement=left]:slide-in-from-right-2 data-[placement=right]:slide-in-from-left-2 data-[placement=top]:slide-in-from-bottom-2 **:data-[slot$=-item]:data-focused:bg-foreground/10",
        className,
      )}
      {...props}
    />
  );
}

function Menu<T extends object>({
  className,
  ...props
}: Omit<AriaMenuProps<T>, "className"> & { className?: string }) {
  return (
    <AriaMenu
      data-slot="menu"
      className={cn(
        "max-h-[inherit] overflow-x-hidden overflow-y-auto outline-hidden",
        className,
      )}
      {...props}
    />
  );
}

export { Menu, MenuPopover };
