"use client";

import { cn } from "cn";
import {
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
  FieldError,
  Text,
  type ValidationResult,
} from "react-aria-components";

import { Input } from "./input";
import { Label } from "./label";
import { Textarea } from "./textarea";

function TextField(
  props: AriaTextFieldProps & React.RefAttributes<HTMLDivElement>,
) {
  return <AriaTextField data-slot="text-field" {...props} />;
}

interface FormTextFieldProps extends Omit<AriaTextFieldProps, "className"> {
  className?: string;
  label?: string;
  description?: string;
  errorMessage?: string | ((validation: ValidationResult) => string);
  textArea?: boolean;
}

function FormTextField({
  label,
  description,
  errorMessage,
  textArea,
  className,
  ...props
}: FormTextFieldProps) {
  return (
    <TextField
      className={cn("group/field flex w-full flex-col gap-3", className)}
      {...props}
    >
      <Label>{label}</Label>
      {textArea ? <Textarea /> : <Input />}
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
    </TextField>
  );
}

export type { FormTextFieldProps };
export { FormTextField, TextField };
