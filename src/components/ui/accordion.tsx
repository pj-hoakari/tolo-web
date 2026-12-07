"use client";

import { ChevronDownIcon } from "lucide-react";
import type React from "react";
import { useContext } from "react";
import {
  Disclosure as AriaDisclosure,
  DisclosureGroup as AriaDisclosureGroup,
  type DisclosureGroupProps as AriaDisclosureGroupProps,
  DisclosurePanel as AriaDisclosurePanel,
  type DisclosurePanelProps as AriaDisclosurePanelProps,
  type DisclosureProps as AriaDisclosureProps,
  Button,
  type ButtonProps,
  composeRenderProps,
  DisclosureGroupStateContext,
  Heading,
} from "react-aria-components";

import { cn } from "@/lib/utils";

interface AccordionItemProps extends AriaDisclosureProps {
  children: React.ReactNode;
}

function AccordionItem({ children, className, ...props }: AccordionItemProps) {
  const isInGroup = useContext(DisclosureGroupStateContext) !== null;
  return (
    <AriaDisclosure
      data-slot="accordion-item"
      {...props}
      className={composeRenderProps(className, (className, _renderProps) =>
        cn(
          "group min-w-64",
          isInGroup && "border-0 border-b last:border-b-0",
          className,
        ),
      )}
    >
      {children}
    </AriaDisclosure>
  );
}

interface AccordionTriggerProps {
  children: React.ReactNode;
  className?: ButtonProps["className"];
}

function AccordionTrigger({ children, className }: AccordionTriggerProps) {
  return (
    <Heading className="flex">
      <Button
        data-slot="accordion-trigger"
        slot="trigger"
        className={composeRenderProps(className, (className) =>
          cn(
            "group flex flex-1 items-center justify-between rounded-md py-4 font-medium ring-offset-background transition-all hover:underline",
            /* Disabled */
            "disabled:pointer-events-none disabled:opacity-50",
            /* Focus Visible */
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
            "outline-none",
            className,
          ),
        )}
      >
        {children}
        <ChevronDownIcon
          data-slot="accordion-trigger-icon"
          aria-hidden
          className={cn(
            "size-4 shrink-0 transition-transform duration-200",
            "group-expanded:rotate-180",
            "group-disabled:opacity-50",
          )}
        />
      </Button>
    </Heading>
  );
}

interface AccordionContentProps extends AriaDisclosurePanelProps {
  children: React.ReactNode;
}

function AccordionContent({
  children,
  className,
  ...props
}: AccordionContentProps) {
  return (
    <AriaDisclosurePanel
      data-slot="accordion-content"
      {...props}
      className={composeRenderProps(className, (className) =>
        cn("overflow-hidden text-sm transition-all", className),
      )}
    >
      <div className="pt-0 pb-4">{children}</div>
    </AriaDisclosurePanel>
  );
}

interface AccordionProps extends AriaDisclosureGroupProps {
  children: React.ReactNode;
}

function Accordion({ children, className, ...props }: AccordionProps) {
  return (
    <AriaDisclosureGroup
      data-slot="accordion"
      {...props}
      className={composeRenderProps(className, (className, _renderProps) =>
        cn("", className),
      )}
    >
      {children}
    </AriaDisclosureGroup>
  );
}

export type {
  AccordionContentProps,
  AccordionItemProps,
  AccordionProps,
  AccordionTriggerProps,
};
export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
