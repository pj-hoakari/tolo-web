"use client";

import { GripVerticalIcon } from "lucide-react";
import {
  GridList as AriaGridList,
  GridListItem as AriaGridListItem,
  type GridListItemProps as AriaGridListItemProps,
  type GridListProps as AriaGridListProps,
  Button,
  type ButtonProps,
  composeRenderProps,
  DropIndicator,
  type DropIndicatorProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function GridList<T extends object>({
  className,
  ...props
}: AriaGridListProps<T>) {
  return (
    <AriaGridList
      className={composeRenderProps(className, (className) =>
        cn("flex flex-col gap-2 outline-none", className),
      )}
      {...props}
    />
  );
}

function GridListItem<T extends object>({
  className,
  ...props
}: AriaGridListItemProps<T>) {
  return (
    <AriaGridListItem
      className={composeRenderProps(className, (className) =>
        cn(
          "relative rounded-lg border bg-card text-card-foreground ring-offset-background outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "dragging:opacity-50",
          "disabled:opacity-50",
          className,
        ),
      )}
      {...props}
    />
  );
}

function GridListDragHandle({ className, children, ...props }: ButtonProps) {
  return (
    <Button
      slot="drag"
      className={composeRenderProps(className, (className) =>
        cn(
          "flex size-8 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground ring-offset-background outline-none",
          "hover:bg-accent hover:text-accent-foreground",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "disabled:pointer-events-none disabled:opacity-50",
          className,
        ),
      )}
      {...props}
    >
      {composeRenderProps(children, (children) => (
        <>
          <GripVerticalIcon aria-hidden className="size-4" />
          {children}
        </>
      ))}
    </Button>
  );
}

function GridListDropIndicator({ className, ...props }: DropIndicatorProps) {
  return (
    <DropIndicator
      className={composeRenderProps(className, (className) =>
        cn("drop-target:bg-primary h-0.5 rounded-full outline-none", className),
      )}
      {...props}
    />
  );
}

export { GridList, GridListDragHandle, GridListDropIndicator, GridListItem };
