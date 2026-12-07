"use client";

import { ChevronDown } from "lucide-react";
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
  ListBox as AriaListBox,
  type ListBoxItemProps as AriaListBoxItemProps,
  type ListBoxProps as AriaListBoxProps,
  type ListBoxSectionProps as AriaListBoxSectionProps,
  type PopoverProps as AriaPopoverProps,
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  SelectValue as AriaSelectValue,
  type SelectValueProps as AriaSelectValueProps,
  type ValidationResult as AriaValidationResult,
  composeRenderProps,
} from "react-aria-components";

import { cn } from "@/lib/utils";

import { FieldDescription, FieldError } from "./field";
import { Label } from "./label";
import { ListBoxHeader, ListBoxItem, ListBoxSection } from "./list-box";
import { Popover } from "./popover";

function Select<T extends object>(
  props: AriaSelectProps<T> & React.RefAttributes<HTMLDivElement>,
) {
  return <AriaSelect data-slot="select" {...props} />;
}

function SelectItem<T extends object>(props: AriaListBoxItemProps<T>) {
  return <ListBoxItem data-slot="select-item" {...props} />;
}

function SelectLabel(props: React.ComponentProps<typeof ListBoxHeader>) {
  return <ListBoxHeader data-slot="select-label" {...props} />;
}

function SelectGroup<T extends object>(
  props: AriaListBoxSectionProps<T> & React.RefAttributes<HTMLElement>,
) {
  return <ListBoxSection data-slot="select-group" {...props} />;
}

function SelectValue<T extends object>({
  className,
  ...props
}: AriaSelectValueProps<T>) {
  return (
    <AriaSelectValue
      data-slot="select-value"
      className={composeRenderProps(className, (className) =>
        cn(
          "line-clamp-1 placeholder-shown:text-muted-foreground",
          /* Description */
          "*:[[slot=description]]:hidden",
          className,
        ),
      )}
      {...props}
    />
  );
}

function SelectTrigger({ className, children, ...props }: AriaButtonProps) {
  return (
    <AriaButton
      data-slot="select-trigger"
      className={composeRenderProps(className, (className) =>
        cn(
          "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background",
          /* Disabled */
          "disabled:cursor-not-allowed disabled:opacity-50",
          /* Focused */
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
          className,
        ),
      )}
      {...props}
    >
      {composeRenderProps(children, (children) => (
        <>
          {children}
          <ChevronDown aria-hidden="true" className="size-4 opacity-50" />
        </>
      ))}
    </AriaButton>
  );
}

function SelectPopover({ className, ...props }: AriaPopoverProps) {
  return (
    <Popover
      data-slot="select-content"
      className={composeRenderProps(className, (className) =>
        cn("w-(--trigger-width)", className),
      )}
      {...props}
    />
  );
}

function SelectList<T extends object>({
  className,
  ...props
}: AriaListBoxProps<T>) {
  return (
    <AriaListBox
      data-slot="select-list"
      className={composeRenderProps(className, (className) =>
        cn(
          "max-h-[inherit] overflow-auto p-1 outline-none [clip-path:inset(0_0_0_0_round_calc(var(--radius)-2px))]",
          className,
        ),
      )}
      {...props}
    />
  );
}

interface FormSelectProps<T extends object>
  extends Omit<AriaSelectProps<T>, "children"> {
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: AriaValidationResult) => string);
  items?: Iterable<T>;
  children: React.ReactNode | ((item: T) => React.ReactNode);
}

function FormSelect<T extends object>({
  label,
  description,
  errorMessage,
  children,
  className,
  items,
  ...props
}: FormSelectProps<T>) {
  return (
    <Select
      className={composeRenderProps(className, (className) =>
        cn("group flex flex-col gap-2", className),
      )}
      {...props}
    >
      <Label>{label}</Label>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError>{errorMessage}</FieldError>
      <SelectPopover>
        <SelectList items={items}>{children}</SelectList>
      </SelectPopover>
    </Select>
  );
}

export type { FormSelectProps };
export {
  FormSelect,
  Select,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectList,
  SelectPopover,
  SelectTrigger,
  SelectValue,
};
