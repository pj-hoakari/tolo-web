"use client";

import { cn } from "cn";
import {
  FieldError,
  type SelectProps,
  Text,
  type ValidationResult,
} from "react-aria-components";

import { Label } from "./label";
import {
  Select,
  SelectList,
  SelectPopover,
  SelectTrigger,
  SelectValue,
} from "./select";

interface FormSelectProps<T extends object>
  extends Omit<SelectProps<T>, "children" | "className"> {
  className?: string;
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: ValidationResult) => string);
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
      className={cn("group/field flex w-full flex-col gap-3", className)}
      {...props}
    >
      <Label>{label}</Label>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      {description && (
        <Text
          slot="description"
          className="text-left text-sm leading-normal font-normal text-muted-foreground"
        >
          {description}
        </Text>
      )}
      <FieldError className="text-sm font-normal text-destructive">
        {errorMessage}
      </FieldError>
      <SelectPopover>
        <SelectList items={items}>{children}</SelectList>
      </SelectPopover>
    </Select>
  );
}

export type { FormSelectProps };
export { FormSelect };
