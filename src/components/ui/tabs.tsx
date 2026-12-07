"use client";

import {
  Tab as AriaTab,
  TabList as AriaTabList,
  type TabListProps as AriaTabListProps,
  TabPanel as AriaTabPanel,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  Tabs as AriaTabs,
  type TabsProps as AriaTabsProps,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

function Tabs({ className, ...props }: AriaTabsProps) {
  return (
    <AriaTabs
      data-slot="tabs"
      className={composeRenderProps(className, (className) =>
        cn(
          "group flex flex-col gap-2",
          /* Orientation */
          "orientation-vertical:flex-row",
          className,
        ),
      )}
      {...props}
    />
  );
}

function TabsList<T extends object>({
  className,
  ...props
}: AriaTabListProps<T>) {
  return (
    <AriaTabList
      data-slot="tabs-list"
      className={composeRenderProps(className, (className) =>
        cn(
          "inline-flex h-10 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground",
          /* Orientation */
          "orientation-vertical:h-auto orientation-vertical:flex-col",
          className,
        ),
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: AriaTabProps) {
  return (
    <AriaTab
      data-slot="tabs-trigger"
      className={composeRenderProps(className, (className) =>
        cn(
          "inline-flex cursor-pointer justify-center rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap ring-offset-background transition-all outline-none",
          /* Focus Visible */
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          /* Disabled */
          "disabled:pointer-events-none disabled:opacity-50",
          /* Selected */
          "selected:bg-background selected:text-foreground selected:shadow-sm",
          /* Orientation */
          "group-orientation-vertical:w-full",
          className,
        ),
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: AriaTabPanelProps) {
  return (
    <AriaTabPanel
      data-slot="tabs-content"
      className={composeRenderProps(className, (className) =>
        cn(
          "mt-2 ring-offset-background",
          /* Focus Visible */
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
          className,
        ),
      )}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
