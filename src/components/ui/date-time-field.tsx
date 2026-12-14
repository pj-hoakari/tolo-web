"use client";

import type { CalendarDateTime } from "@internationalized/date";
import { cn } from "cn";
import { CalendarIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useState } from "react";
import {
  DateInput,
  DatePicker,
  type DatePickerProps,
  DateSegment,
  FieldError,
  Group,
  I18nProvider,
  Text,
  type ValidationResult,
} from "react-aria-components";

import { Button } from "./button";
import { Calendar } from "./calendar";
import { Label } from "./label";
import { Popover } from "./popover";
import { PopoverDialog } from "./popover-dialog";

interface FormDateTimeFieldProps
  extends Omit<DatePickerProps<CalendarDateTime>, "className" | "granularity"> {
  className?: string;
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: ValidationResult) => string);
}

function FormDateTimeField({
  label,
  description,
  errorMessage,
  className,
  onBlur,
  ...props
}: FormDateTimeFieldProps) {
  const [inputKey, setInputKey] = useState(0);
  return (
    <I18nProvider locale={useLocale()}>
      <DatePicker
        data-slot="date-time-field"
        granularity="minute"
        className={cn("group/field flex w-full flex-col gap-3", className)}
        onBlur={(e) => {
          setInputKey((key) => key + 1);
          onBlur?.(e);
        }}
        {...props}
      >
        <Label>{label}</Label>
        <Group className="flex h-9 w-full min-w-0 items-center rounded-md border border-input bg-transparent pr-0.5 pl-2.5 text-base shadow-xs transition-[color,box-shadow] outline-none invalid:border-destructive invalid:ring-3 invalid:ring-destructive/20 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 dark:invalid:border-destructive/50 dark:invalid:ring-destructive/40">
          <DateInput
            key={inputKey}
            className="flex min-w-0 flex-1 items-center overflow-x-auto"
          >
            {(segment) => (
              <DateSegment
                segment={segment}
                className="rounded-sm whitespace-pre tabular-nums outline-none placeholder-shown:text-muted-foreground focus:bg-accent focus:text-accent-foreground"
              />
            )}
          </DateInput>
          <Button variant="ghost" size="icon-sm">
            <CalendarIcon />
          </Button>
        </Group>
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
        <Popover className="w-auto p-0">
          <PopoverDialog>
            <Calendar />
          </PopoverDialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  );
}

export type { FormDateTimeFieldProps };
export { FormDateTimeField };
